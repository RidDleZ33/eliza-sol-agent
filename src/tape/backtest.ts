// Recipe-driven backtest.
// Scores a single compiled recipe against the tape grid: for each mint,
// apply entry delay, gates, then exit rules. Returns aggregate stats.

import { getTicksForMint } from "./migrationGrid.ts";
import type { CompiledRecipe } from "../recipes/compile.ts";
import {
  buildBacktestGateFacts,
  evalGatePredicates,
  LEGACY_HANDLED,
} from "../recipes/predicates.ts";


import { existsSync, readdirSync, writeSync } from "fs";
import Database from "better-sqlite3";

const TAPE_DIR = "data/tape";

interface MigrationClockInfo {
  clockMs: number;
  pairAddress: string | null;
  rawJson: string | null;
  // 37A-2 replay parity: nuke_ratio lives on the migrations row (deferred
  // RPC UPDATE per 37a-1 census); join it here — measured ~13ms free.
  nukeRatio: number | null;
}

function openReadOnly(path: string) {
  return new Database(path, { readonly: true });
}

function dateFromFilename(name: string): string | null {
  if (!name.startsWith("tape-") || !name.endsWith(".sqlite") || name.length !== 22) {
    return null;
  }
  const datePart = name.slice(5, 15);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return datePart;
  }
  return null;
}

function collectRecentClocks(cutoffMs: number): Map<string, MigrationClockInfo> {
  const clocks = new Map<string, MigrationClockInfo>();
  const cutoffDate = new Date(cutoffMs).toISOString().slice(0, 10);

  if (!existsSync(TAPE_DIR)) {
    return clocks;
  }

  const files = readdirSync(TAPE_DIR);

  for (const f of files) {
    if (f === "tape.sqlite") continue;
    const datePart = dateFromFilename(f);
    if (!datePart) continue;
    if (datePart < cutoffDate) continue;

    const path = `${TAPE_DIR}/${f}`;
    let db: Database;
    try {
      db = openReadOnly(path);
    } catch {
      continue;
    }

    try {
      // Day files predating Phase 19A lack the nuke_ratio column; fall back
      // so their clocks are not silently dropped.
      let rows: any[];
      try {
        rows = db.prepare(
          "SELECT mint, pair_address, pair_created_at_ms, nuke_ratio, raw_json FROM migrations WHERE pair_created_at_ms >= ? AND pair_created_at_ms IS NOT NULL ORDER BY pair_created_at_ms ASC"
        ).all(cutoffMs);
      } catch {
        rows = db.prepare(
          "SELECT mint, pair_address, pair_created_at_ms, raw_json FROM migrations WHERE pair_created_at_ms >= ? AND pair_created_at_ms IS NOT NULL ORDER BY pair_created_at_ms ASC"
        ).all(cutoffMs);
      }

      for (const row of rows) {
        const existing = clocks.get(row.mint);
        if (existing === undefined || row.pair_created_at_ms < existing.clockMs) {
          clocks.set(row.mint, {
            clockMs: row.pair_created_at_ms,
            pairAddress: row.pair_address || null,
            rawJson: row.raw_json,
            nukeRatio: row.nuke_ratio ?? null,
          });
        }
      }
    } catch {
      // query failed on this file
    }

    db.close();
  }

  return clocks;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return (sorted[mid - 1] + sorted[mid]) / 2;
  }
  return sorted[mid];
}

function findClosestPumpswapPair(mint: string, clockMs: number): string | null {
  if (!existsSync(TAPE_DIR)) return null;
  const TEN_MINUTES_MS = 10 * 60 * 1000;
  let bestPair: string | null = null;
  let bestDiff = Infinity;
  const files = readdirSync(TAPE_DIR);
  for (const f of files) {
    if (f === "tape.sqlite") continue;
    const datePart = dateFromFilename(f);
    if (!datePart) continue;
    const path = `${TAPE_DIR}/${f}`;
    let db: Database;
    try {
      db = openReadOnly(path);
    } catch {
      continue;
    }
    try {
      const ticks: any[] = db.prepare(
        "SELECT pair_address, pair_created_at_ms FROM market_ticks WHERE mint = ? AND dex_id = 'pumpswap' AND pair_created_at_ms IS NOT NULL ORDER BY pair_created_at_ms ASC"
      ).all(mint);
      for (const tick of ticks) {
        const diff = Math.abs(tick.pair_created_at_ms - clockMs);
        if (diff < TEN_MINUTES_MS && diff < bestDiff) {
          bestDiff = diff;
          bestPair = tick.pair_address;
        }
      }
    } catch {
      // query failed
    }
    db.close();
  }
  return bestPair;
}

function progress(line: string) {
  writeSync(1, line + "\n");
}

function scoreRecipeExit(recipe: CompiledRecipe, entryPrice: number, ticks: any[]): number {
  const { exits } = recipe;
  let peak = entryPrice;
  let lastHighMs = ticks.length > 0 ? ticks[0].observed_at_ms : 0;
  let trailArmed = false;

  for (const tick of ticks) {
    const price = tick.price_usd;
    const now = tick.observed_at_ms;

    // 1. Pool drop
    if (exits.pool_drop_pct !== undefined) {
      const drop = 1 - tick.liq_quote / ticks[0].liq_quote;
      if (drop >= exits.pool_drop_pct / 100) {
        return price / entryPrice - 1;
      }
    }

    // 2. Take profit
    if (exits.tp_pct !== undefined) {
      if (price >= entryPrice * (1 + exits.tp_pct / 100)) {
        return price / entryPrice - 1;
      }
    }

    // Track peak for trail and stall
    if (price > peak) {
      peak = price;
      lastHighMs = now;
    }

    // 3. Stall
    if (exits.stall_sec !== undefined) {
      const gap = (now - lastHighMs) / 1000;
      if (gap >= exits.stall_sec) {
        return price / entryPrice - 1;
      }
    }

    // 4. Stop
    if (exits.stop_pct !== undefined) {
      if (price <= entryPrice * (1 - exits.stop_pct / 100)) {
        return price / entryPrice - 1;
      }
    }

    // 5. Trail (arm at tp level)
    if (exits.trail_pct !== undefined) {
      const tpLevel = exits.tp_pct !== undefined
        ? entryPrice * (1 + exits.tp_pct / 100)
        : entryPrice * 1.15;
      if (!trailArmed && price >= tpLevel) {
        trailArmed = true;
      }
      if (trailArmed) {
        if (price > peak) peak = price;
        if (price <= peak * (1 - exits.trail_pct / 100)) {
          return price / entryPrice - 1;
        }
      }
    }

    // 6. Clock
    if (exits.clock_sec !== undefined) {
      const clockMs = ticks[0].observed_at_ms + exits.clock_sec * 1000;
      if (now >= clockMs) {
        return price / entryPrice - 1;
      }
    }
  }

  // 7. Window end — exit at last tick
  if (ticks.length > 0) {
    return ticks[ticks.length - 1].price_usd / entryPrice - 1;
  }
  return 0;
}

export async function runBacktest(recipe: CompiledRecipe, windowHours?: number, verbose?: boolean, overrides?: object) {
  // Apply overrides to a deep copy of the compiled recipe
  const runRecipe = structuredClone(recipe);
  if (overrides) {
    if (overrides.entry_delay_sec !== undefined) runRecipe.entry_delay_sec = overrides.entry_delay_sec;
    if (overrides.exits_clock_sec !== undefined) runRecipe.exits.clock_sec = overrides.exits_clock_sec;
    if (overrides.exits_stall_sec !== undefined) runRecipe.exits.stall_sec = overrides.exits_stall_sec;
    if (overrides.filter_liq_min_usd !== undefined) runRecipe.filter.liq_min_usd = overrides.filter_liq_min_usd;
    if (overrides.filter_liq_max_usd !== undefined) runRecipe.filter.liq_max_usd = overrides.filter_liq_max_usd;
  }

  const cutoffMs = Date.now() - (windowHours ?? 6) * 60 * 60 * 1000;
  const clocks = collectRecentClocks(cutoffMs);

  if (verbose) {
    progress(`[backtest] clocks=${clocks.size}`);
  }
  if (clocks.size === 0) {
    // 38A: attribution survives empty runs — every shape carries the strategy.
    return { strategy_id: runRecipe.id, n: 0, median: 0, green: 0, rugs: 0, rugRate: 0 };
  }

  const returns: number[] = [];
  let rugs = 0;
  let scored = 0;
  let processed = 0;
  let noPair = 0;
  let failGate = 0;
  let noTicks = 0;
  const totalMints = clocks.size;
  const gateSkips = new Map<string, number>();

  if (verbose) {
    progress(`[backtest] recipe=${runRecipe.name} delay=${runRecipe.entry_delay_sec ?? 300}`);
    progress(`[backtest] gates=${JSON.stringify(runRecipe.filter)}`);
    progress(`[backtest] predicates=${JSON.stringify(runRecipe.predicates ?? [])}`);
  }
  progress(`[backtest] starting ${totalMints} mints clocks=${totalMints}`);

  for (const [mint, clockInfo] of clocks.entries()) {
    processed++;

    if (clockInfo.pairAddress === null) {
      clockInfo.pairAddress = findClosestPumpswapPair(mint, clockInfo.clockMs);
    }
    if (clockInfo.pairAddress === null) {
      noPair++;
      continue;
    }

    if (verbose && processed === 1) {
      let keys = "none";
      try {
        const parsed = clockInfo.rawJson ? JSON.parse(clockInfo.rawJson) : null;
        keys = parsed ? Object.keys(parsed).join(",") : "null";
        progress(`[backtest] first mint=${mint} liq=${parsed?.liquidity ?? parsed?.liq_usd} holders=${parsed?.holder_count} top10=${parsed?.top_10_holder_rate} creator=${parsed?.creator_token_status} keys=${keys}`);
      } catch {
        progress(`[backtest] first mint=${mint} raw unparsable`);
      }
    }

    // Entry with recipe delay
    const delayMs = (runRecipe.entry_delay_sec ?? 300) * 1000;
    const { entry, ticks } = getTicksForMint(
      mint,
      clockInfo.clockMs,
      clockInfo.pairAddress,
      delayMs
    );

    if (entry === null || ticks.length === 0) {
      noTicks++;
      continue;
    }

    const entryLiq = entry.liq_usd ?? 0;
    if (runRecipe.filter.liq_min_usd !== undefined && entryLiq < runRecipe.filter.liq_min_usd) {
      failGate++;
      continue;
    }
    if (runRecipe.filter.liq_max_usd !== undefined && entryLiq > runRecipe.filter.liq_max_usd) {
      failGate++;
      continue;
    }

    // PHASE 37A-2 replay parity: run the SAME predicate engine as the live
    // evaluator, over tape-derived facts measured at the same gate moment
    // (clock + delay = entry tick). pool_age = entry.observed_at_ms -
    // pair_created_at_ms; vol_1h from the entry tick column; nuke from the
    // migrations row. Same v==null semantics both sides (TAPE_ONLY fields
    // absent -> skip; others absent -> fail closed).
    // LEGACY_HANDLED skip matches the live path exactly, so holders/top10/
    // creator keep their current filter-owned behavior on both sides.
    const gateFacts = buildBacktestGateFacts({
      entryObservedAtMs: entry.observed_at_ms,
      clockMs: clockInfo.clockMs,
      tickPairCreatedAtMs: entry.pair_created_at_ms,
      liqUsd: entry.liq_usd,
      vol1hUsd: entry.vol_1h_usd,
      nukeRatio: clockInfo.nukeRatio,
    });
    // Holders/top10 live in the migration payload (raw_json, 100%/100%
    // present per 37a-1 census) — without them generic predicates on those
    // fields would fail closed in replay while passing live.
    if (clockInfo.rawJson) {
      try {
        const payload = JSON.parse(clockInfo.rawJson);
        if (typeof payload?.holder_count === "number") gateFacts.holders = payload.holder_count;
        if (typeof payload?.top_10_holder_rate === "number") gateFacts.top10_rate = payload.top_10_holder_rate;
      } catch {
        // unparsable payload: fields stay absent -> engine semantics apply
      }
    }
    const gateOutcome = evalGatePredicates(gateFacts, runRecipe.predicates ?? [], {
      skip: LEGACY_HANDLED,
      log: (msg, meta) => {
        const f = String(meta?.field ?? "?");
        gateSkips.set(f, (gateSkips.get(f) ?? 0) + 1);
      },
    });
    if (!gateOutcome.pass) {
      failGate++;
      if (verbose) progress(`[backtest] ${mint} gate fail ${gateOutcome.reasons.join(";")}`);
      continue;
    }

    scored++;
    const ret = scoreRecipeExit(runRecipe, entry.price_usd, ticks);
    if (verbose) {
      progress(`[backtest] ${mint} score return=${ret.toFixed(3)}`);
    }
    returns.push(ret);

    if (ret <= -0.5) {
      rugs++;
    }

    if (processed === 1 || processed % 10 === 0) {
      progress(`[backtest] ${processed}/${totalMints} scored=${scored}`);
    }
  }

  if (verbose) {
    progress(`[backtest] done scored=${returns.length} of ${totalMints} noPair=${noPair} failGate=${failGate} noTicks=${noTicks}`);
    for (const [f, n] of gateSkips.entries()) {
      progress(`[backtest] gate_unavailable ${f} skipped=${n}`);
    }
  }
  if (returns.length === 0) {
    return { strategy_id: runRecipe.id, n: 0, median: 0, green: 0, rugs: 0, rugRate: 0 };
  }

  const med = median(returns);
  const green = returns.filter(r => r > 0).length;
  const rugRate = rugs / returns.length;

  return {
    // 38A: the evidence layer attributes backtest stats per strategy; id is
    // the same `recipe:<name>` string positions.strategy_id carries (compile
    // sets it, web/app upserts rows under it) -> backtest<->tape join by id.
    strategy_id: runRecipe.id,
    n: returns.length,
    median: med,
    green,
    rugs,
    rugRate,
  };
}

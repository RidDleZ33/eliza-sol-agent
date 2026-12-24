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
// 40B (locked "no second scorer forked"): the replay arbiter IMPORTS the
// desk's own conviction formula — same module gamma runs on (extracted to
// src/gamma/policy.ts at 40b). PA_THRESHOLDS replaces the five env getters
// so the tape process never pulls the desk config stack (dotenv snapshot);
// its identity with the declared env defaults is pinned in
// tests/plan-sweep-40b.test.ts.
import {
  synthesizeCommitteeSignals,
  PA_THRESHOLDS,
  isBarsSource,
} from "../gamma/policy.ts";
// 40C tape-facts backfill: mints the desk never evaluated get their facts
// RE-SCORED offline from the tape's own migration payload + entry tick,
// through the shipped ingredient functions (see src/tape/replayFacts.ts).
// Desk facts remain authoritative when present — provenance order: desk >
// derived > no_facts.
import { deriveReplayFacts } from "./replayFacts.ts";
import { join } from "path";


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

// 40B: component facts replay needs per mint — the SAME columns gamma reads
// from a live candidate row (score×confidence pairs + authority bits + the
// frozen PA snapshot). Reader is readonly (operator-db discipline); the path
// follows the 40a WATCHLIST_DB_PATH seam so fixtures bind temp dbs.
// gamma_last_pa_json is the exact PAMetrics subset saveGammaSnapshot wrote
// (vwapRatio / buySellRatio5m / distanceFromPeakPct / emaTrend /
// isOverextended / source / interval / features) — parity with live input.
export interface ReplayFacts {
  beta_mint_disabled: number | null;
  beta_freeze_disabled: number | null;
  beta_security_score: number | null;
  beta_confidence: number | null;
  alpha_narrative_score: number | null;
  alpha_confidence: number | null;
  alpha_organicity_score: number | null;
  eval_count: number;
  pa: any | null;
}

// 40D: PA input-strength classes for the replay audit trail (option (b) of
// the bar-assembly decision — see src/tape/replayFacts.ts header for the
// measurement that killed option (a)). A replayed verdict's strength depends
// on which PA gates could fire, and that is KNOWABLE from the facts row:
//   bars    — a real OHLCV snapshot (the desk-facts frozen gamma_last_pa_json
//             from birdeye/gmgn): every candle gate (min-bars, EMA, peak-drop,
//             overextension, dip-boost) was in play, same as live.
//   snapshot — a dex-snapshot PA (source=dex): B/S veto + m5-crash veto fire;
//             candle gates do not (no bar count on the dex shape).
//   none    — PA unavailable: zero PA gates ran; conviction came from beta/
//             alpha alone. Every DERIVED row is here by 40c deviation (d).
// Classification lives in the ARBITER (this module), never in the facts
// producer — provenance must not be self-reported by the thing it audits.
export type PaMode = "bars" | "snapshot" | "none";

// Pure; exported for fixtures. Null/unknown-source PA counts as "none": the
// candle gates are gated on isBarsSource in policy.ts, and the dex-specific
// gates require source === "dex" — anything else skips every PA gate exactly
// like the PA-unavailable branch for gating purposes.
export function classifyPaMode(pa: any): PaMode {
  if (!pa) return "none";
  if (isBarsSource(pa.source ?? null)) return "bars";
  if (pa.source === "dex") return "snapshot";
  return "none";
}

export function loadReplayFacts(mints: string[]): Map<string, ReplayFacts> {
  const out = new Map<string, ReplayFacts>();
  if (mints.length === 0) return out;
  const dbPath =
    process.env.WATCHLIST_DB_PATH || join(process.cwd(), ".eliza", "watchlist.db");
  if (!existsSync(dbPath)) return out;
  let db: Database;
  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });
  } catch {
    return out;
  }
  try {
    const CHUNK = 400;
    for (let i = 0; i < mints.length; i += CHUNK) {
      const slice = mints.slice(i, i + CHUNK);
      const marks = slice.map(() => "?").join(",");
      const rows = db
        .prepare(
          `SELECT mint_address, beta_mint_disabled, beta_freeze_disabled,
                  beta_security_score, beta_confidence,
                  alpha_narrative_score, alpha_confidence, alpha_organicity_score,
                  eval_count, gamma_last_pa_json
           FROM watched_tokens WHERE mint_address IN (${marks})`
        )
        .all(...slice) as any[];
      for (const r of rows) {
        let pa: any = null;
        if (r.gamma_last_pa_json) {
          try {
            pa = JSON.parse(r.gamma_last_pa_json);
          } catch {
            pa = null;
          }
        }
        out.set(r.mint_address, {
          beta_mint_disabled: r.beta_mint_disabled,
          beta_freeze_disabled: r.beta_freeze_disabled,
          beta_security_score: r.beta_security_score,
          beta_confidence: r.beta_confidence,
          alpha_narrative_score: r.alpha_narrative_score,
          alpha_confidence: r.alpha_confidence,
          alpha_organicity_score: r.alpha_organicity_score,
          eval_count: r.eval_count ?? 0,
          pa,
        });
      }
    }
  } catch {
    // unreadable watchlist store -> empty map (every mint counts no_facts)
  }
  db.close();
  return out;
}

// 40B sweep plan overrides: FLAT keys so the existing 25R/25S Cartesian
// machinery (worker array-of-overrides + UI crossProduct) sweeps them like
// every other param. Unknown keys untouched — a point that sets no plan key
// replays the recipe's compiled plan unchanged (boot identity).
export const PLAN_OVERRIDE_KEYS = [
  "plan_alpha",
  "plan_beta",
  "plan_w_alpha",
  "plan_w_beta",
  "plan_buy_threshold",
] as const;

// Pure + exported for fixtures: returns the plan this override point runs.
export function planWithOverrides(
  plan: CompiledRecipe["plan"],
  overrides?: any
): CompiledRecipe["plan"] {
  if (!overrides) return plan;
  // A plan-less recipe (ai.ts probe shape) has NO authored policy to
  // override — return it unchanged so the arbiter stays skipped rather than
  // materializing a junk {} (which would flip `arbitrate` on).
  if (plan == null) return plan;
  const p = { ...plan, weights: { ...plan.weights } };
  // Boolean-ish: JSON sweeps may carry 1/0 (the UI parseField path) or real
  // booleans (API callers). Anything else (garbage) leaves the field alone.
  const asBool = (v: any): boolean | undefined =>
    v === true || v === 1 || v === "1" || v === "true"
      ? true
      : v === false || v === 0 || v === "0" || v === "false"
        ? false
        : undefined;
  const a = asBool(overrides.plan_alpha);
  if (a !== undefined) p.alpha = a;
  const b = asBool(overrides.plan_beta);
  if (b !== undefined) p.beta = b;
  if (typeof overrides.plan_w_alpha === "number" && Number.isFinite(overrides.plan_w_alpha))
    p.weights.alpha = overrides.plan_w_alpha;
  if (typeof overrides.plan_w_beta === "number" && Number.isFinite(overrides.plan_w_beta))
    p.weights.beta = overrides.plan_w_beta;
  if (typeof overrides.plan_buy_threshold === "number" && Number.isFinite(overrides.plan_buy_threshold))
    p.buy_threshold = overrides.plan_buy_threshold;
  return p;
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
    // 40B: EvaluationPlan sweep point — the whole point of the phase: the
    // replay arbiter consumes plan weights/threshold/toggles per run.
    runRecipe.plan = planWithOverrides(runRecipe.plan, overrides);
  }

  const cutoffMs = Date.now() - (windowHours ?? 6) * 60 * 60 * 1000;
  const clocks = collectRecentClocks(cutoffMs);

  if (verbose) {
    progress(`[backtest] clocks=${clocks.size}`);
  }
  if (clocks.size === 0) {
    // 38A: attribution survives empty runs — every shape carries the strategy.
    return { strategy_id: runRecipe.id, n: 0, median: 0, green: 0, rugs: 0, rugRate: 0, arbiter: { buy: 0, defer: 0, prune: 0, no_facts: 0, derived: 0, pa_modes: { bars: 0, snapshot: 0, none: 0 } } };
  }

  const returns: number[] = [];
  let rugs = 0;
  let scored = 0;
  let processed = 0;
  let noPair = 0;
  let failGate = 0;
  let noTicks = 0;
  // 40B arbiter counters: replay mirrors live entry — gates THEN the plan
  // arbiter (gamma's own verdicts). DEFER/PRUNE never enter a position
  // live, so replay must never score them; no_facts = the desk never
  // evaluated this mint, so there are no conviction inputs to replay.
  // 40D: PA coverage audit (option (b) shipped; the bar-assembly decision
  // record lives in replayFacts.ts). Partition of the SAME arbiter verdicts
  // by the PA input class that was in play — coverage, not a new verdict.
  let paBars = 0;
  let paSnapshot = 0;
  let paNone = 0;
  let arbBuy = 0;
  let arbDefer = 0;
  let arbPrune = 0;
  let arbNoFacts = 0;
  // 40C: clocks whose verdict ran on DERIVED facts (desk never evaluated
  // the mint; the payload re-score filled in). Additive audit counter —
  // buy/defer/prune stay split from the SAME arbiter either way; derived
  // says how much of the coverage the backfill produced.
  let arbDerived = 0;
  // 40B: facts for the replay arbiter, loaded once per run (readonly read,
  // 400-mint chunks). Missing store -> all no_facts (documented, not fatal).
  // 40B: the arbiter runs ONLY when the recipe carries a compiled plan
  // (compileRecipe/hydrateCompiled always set one; the type guarantees it).
  // A plan-less input — the ai.ts sample_tape probe shape — keeps pre-40b
  // legacy scoring: there is no authored policy to replay, and requiring
  // desk facts for an ad-hoc probe would silently zero every run.
  const arbitrate = runRecipe.plan != null;
  const factsMap = arbitrate ? loadReplayFacts([...clocks.keys()]) : new Map<string, ReplayFacts>();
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

    // 40B replay arbiter — the SAME function the live gamma tick runs
    // (import, not re-implementation; locked "no second scorer forked").
    // Order mirrors live: candidate facts + frozen PA snapshot + this run's
    // plan -> verdict. Only BUY trades; DEFER/PRUNE/no-facts never score.
    const facts = arbitrate ? factsMap.get(mint) : undefined;
    // 40C: no desk facts for this mint -> re-score from the migration
    // payload + the entry tick (already in hand; zero extra IO). Unparsable
    // payload or missing price -> stays no_facts (honest, not fatal).
    let arbFacts = facts;
    if (arbFacts === undefined && arbitrate && clockInfo.rawJson) {
      try {
        const payload = JSON.parse(clockInfo.rawJson);
        if (payload && typeof payload === "object") {
          arbFacts = deriveReplayFacts(payload, entry);
          arbDerived++;
        }
      } catch {
        // unparsable payload -> no_facts below
      }
    }
    if (arbFacts === undefined) {
      arbNoFacts++;
      if (verbose) progress(`[backtest] ${mint} arbiter=no_facts`);
      continue;
    }
    // 40D: audit partition rides every arbiter verdict (desk or derived —
    // the classification is on the PA INPUT, not on the provenance).
    const paMode = classifyPaMode(arbFacts.pa);
    if (paMode === "bars") paBars++;
    else if (paMode === "snapshot") paSnapshot++;
    else paNone++;
    const synth = arbFacts
      ? synthesizeCommitteeSignals(
      {
        beta_mint_disabled: arbFacts.beta_mint_disabled,
        beta_freeze_disabled: arbFacts.beta_freeze_disabled,
        beta_security_score: arbFacts.beta_security_score,
        beta_confidence: arbFacts.beta_confidence,
        alpha_narrative_score: arbFacts.alpha_narrative_score,
        alpha_confidence: arbFacts.alpha_confidence,
        alpha_organicity_score: arbFacts.alpha_organicity_score,
        eval_count: arbFacts.eval_count,
      },
      arbFacts.pa,
      runRecipe.plan,
      PA_THRESHOLDS
    )
      : { decision: "BUY", convictionScore: 0, reasons: ["legacy: no plan — arbiter skipped"] };
    if (synth.decision === "DEFER") {
      arbDefer++;
      if (verbose) progress(`[backtest] ${mint} arbiter=defer`);
      continue;
    }
    if (synth.decision !== "BUY") {
      arbPrune++;
      if (verbose) progress(`[backtest] ${mint} arbiter=prune ${synth.reasons[0] ?? ""}`);
      continue;
    }
    arbBuy++;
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
    progress(`[backtest] done scored=${returns.length} of ${totalMints} noPair=${noPair} failGate=${failGate} noTicks=${noTicks} arbiter buy=${arbBuy} defer=${arbDefer} prune=${arbPrune} no_facts=${arbNoFacts} derived=${arbDerived}`);
    // 40D coverage line: how strong were the PA inputs behind those verdicts?
    // Derived rows are PA-blind (recompute-on-read ships pa=null); desk rows
    // carry the frozen bars/snapshot snapshot. Conservation: bars+snapshot+
    // none == buy+defer+prune (every classified clock got a verdict).
    progress(`[backtest] pa_coverage bars=${paBars} snapshot=${paSnapshot} none=${paNone} (verdicts=${arbBuy + arbDefer + arbPrune})`);
    progress(`[backtest] plan ${runRecipe.plan ? `beta=${runRecipe.plan.beta} alpha=${runRecipe.plan.alpha} weights=${runRecipe.plan.weights.alpha}/${runRecipe.plan.weights.beta} buy_threshold=${runRecipe.plan.buy_threshold}` : "absent (arbiter skipped)"}`);
    for (const [f, n] of gateSkips.entries()) {
      progress(`[backtest] gate_unavailable ${f} skipped=${n}`);
    }
  }
  if (returns.length === 0) {
    return { strategy_id: runRecipe.id, n: 0, median: 0, green: 0, rugs: 0, rugRate: 0, arbiter: { buy: arbBuy, defer: arbDefer, prune: arbPrune, no_facts: arbNoFacts, derived: arbDerived, pa_modes: { bars: paBars, snapshot: paSnapshot, none: paNone } } };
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
    // 40B additive: the arbiter verdict split that produced these returns —
    // the replay audit trail for a plan point (buy/defer/prune/no_facts).
    // 40C additive: derived = how many scored clocks ran on re-scored
    // payload facts instead of desk facts (coverage audit, not a verdict).
    // 40D additive: pa_modes partitions the SAME buy+defer+prune verdicts by
    // the PA input class in play (bars = full candle gates, snapshot = dex
    // vetoes only, none = PA-blind conviction). Derived rows are always
    // `none` (40c deviation (d)); a sweep point run over a thin desk store
    // reports its PA coverage honestly instead of hiding it.
    arbiter: { buy: arbBuy, defer: arbDefer, prune: arbPrune, no_facts: arbNoFacts, derived: arbDerived, pa_modes: { bars: paBars, snapshot: paSnapshot, none: paNone } },
  };
}

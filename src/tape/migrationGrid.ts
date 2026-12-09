// Migration exit policy grid.
// Scores 15 exit policies on each scored mint, plus bucketed breakdowns.
// Same clock, entry, and window rules as migrations.ts.
// Clock: earliest pair_created_at_ms across day files.
// Entry: first market_ticks row at or after clock + 5 minutes with price_usd > 0.
// Window: 60 minutes from the entry tick's observed_at_ms.

import { existsSync, readdirSync } from "fs";
import Database from "better-sqlite3";

const TAPE_DIR = "data/tape";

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

function openReadOnly(path: string) {
  return new Database(path, { readonly: true });
}

interface MigrationClockInfo {
  clockMs: number;
  pairAddress: string | null;
  rawJson: string | null;
  nukeRatio: number | null;
  top5Ratio: number | null;
  sameSlotBuyers: number | null;
}

export function collectMigrationClocks(): Map<string, MigrationClockInfo> {
  const clocks = new Map<string, MigrationClockInfo>();

  if (!existsSync(TAPE_DIR)) {
    console.log("data/tape not found");
    return clocks;
  }

  const files = readdirSync(TAPE_DIR);

  for (const f of files) {
    if (f === "tape.sqlite") continue;
    const datePart = dateFromFilename(f);
    if (!datePart) continue;

    const path = `${TAPE_DIR}/${f}`;
    let db: Database;
    let needsColumns = false;
    try {
      db = openReadOnly(path);
    } catch (e: any) {
      console.log(`[migration-grid] cannot open ${f}: ${e.message}`);
      continue;
    }

    try {
      let query = "SELECT mint, pair_address, pair_created_at_ms, raw_json";
      // Check if nuke_ratio column exists on this day file
      try {
        db.prepare("SELECT nuke_ratio FROM migrations LIMIT 0").get();
        query += ", nuke_ratio";
      } catch {
        // column doesn't exist on this day file
      }
      // Check if top5_ratio column exists on this day file
      try {
        db.prepare("SELECT top5_ratio FROM migrations LIMIT 0").get();
        query += ", top5_ratio";
      } catch {
        // column doesn't exist on this day file
      }
      // Check if same_slot_buyers column exists on this day file
      try {
        db.prepare("SELECT same_slot_buyers FROM migrations LIMIT 0").get();
        query += ", same_slot_buyers";
      } catch {
        // column doesn't exist on this day file
      }
      query += " FROM migrations ORDER BY observed_at_ms ASC";

      const rows: any[] = db.prepare(query).all();
      for (const row of rows) {
        if (row.pair_created_at_ms == null) continue;
        const existing = clocks.get(row.mint);
        if (
          existing === undefined ||
          row.pair_created_at_ms < existing.clockMs
        ) {
          clocks.set(row.mint, {
            clockMs: row.pair_created_at_ms,
            pairAddress: row.pair_address || null,
            rawJson: row.raw_json,
            nukeRatio: row.nuke_ratio,
            top5Ratio: row.top5_ratio,
            sameSlotBuyers: row.same_slot_buyers,
          });
        }
      }
    } catch (e: any) {
      console.log(`[migration-grid] query failed on ${f}: ${e.message}`);
    }

    db.close();
  }

  return clocks;
}

interface Tick {
  mint: string;
  price_usd: number;
  observed_at_ms: number;
  liq_usd: number;
  liq_quote: number;
  tx_5m_buys: number;
  tx_5m_sells: number;
}

function findClosestPumpswapPair(mint: string, clockMs: number): string | null {
  if (!existsSync(TAPE_DIR)) {
    return null;
  }

  const files = readdirSync(TAPE_DIR);
  let bestPairAddress = null;
  let bestDiff = Infinity;
  const TEN_MINUTES_MS = 10 * 60 * 1000;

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

    const ticks: any[] = db.prepare(`
      SELECT pair_address, pair_created_at_ms FROM market_ticks
      WHERE mint = ? AND dex_id = 'pumpswap'
      AND pair_created_at_ms IS NOT NULL
      ORDER BY pair_created_at_ms ASC
    `).all(mint);

    for (const tick of ticks) {
      const diff = Math.abs(tick.pair_created_at_ms - clockMs);
      if (diff < TEN_MINUTES_MS && diff < bestDiff) {
        bestDiff = diff;
        bestPairAddress = tick.pair_address;
      }
    }

    db.close();
  }

  return bestPairAddress;
}

function getSixHourTicks(mint: string, clockMs: number, pairAddress: string) {
  if (!existsSync(TAPE_DIR)) {
    return { entry: null as Tick | null, ticks: [] as Tick[], peak: 0, peakMs: 0 };
  }

  const files = readdirSync(TAPE_DIR);
  let entryTick: Tick | null = null;
  let entryObserved = Infinity;

  // First pass: find earliest entry tick across all day files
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

    const entryAfterMs = clockMs + 5 * 60 * 1000;
    const potentialEntries: Tick[] = db
      .prepare(
        "SELECT mint, price_usd, observed_at_ms, liq_usd, liq_quote, tx_5m_buys, tx_5m_sells FROM market_ticks WHERE mint=? AND pair_address=? AND observed_at_ms >= ? ORDER BY observed_at_ms ASC LIMIT 1"
      )
      .all(mint, pairAddress, entryAfterMs);

    if (potentialEntries.length > 0) {
      const candidate = potentialEntries[0];
      if (candidate.price_usd > 0 && candidate.observed_at_ms < entryObserved) {
        entryObserved = candidate.observed_at_ms;
        entryTick = candidate;
      }
    }

    db.close();
  }

  if (entryTick === null) {
    return { entry: null, ticks: [], peak: 0, peakMs: 0 };
  }

  // Second pass: query all day files for ticks from entry to entry + 6 hours
  const sixHourEnd = entryTick.observed_at_ms + 6 * 60 * 60 * 1000;
  let allTicks: Tick[] = [entryTick]; // include entry tick itself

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

    const ticks: Tick[] = db
      .prepare(
        "SELECT mint, price_usd, observed_at_ms, liq_usd, liq_quote, tx_5m_buys, tx_5m_sells FROM market_ticks WHERE mint=? AND pair_address=? AND observed_at_ms >= ? AND observed_at_ms <= ? ORDER BY observed_at_ms ASC"
      )
      .all(mint, pairAddress, entryTick.observed_at_ms, sixHourEnd);

    allTicks = allTicks.concat(ticks);
    db.close();
  }

  allTicks.sort((a, b) => a.observed_at_ms - b.observed_at_ms);

  // Find peak
  let peak = entryTick.price_usd;
  let peakMs = entryTick.observed_at_ms;
  for (const t of allTicks) {
    if (t.price_usd > peak) {
      peak = t.price_usd;
      peakMs = t.observed_at_ms;
    }
  }

  return { entry: entryTick, ticks: allTicks, peak, peakMs };
}

export function getTicksForMint(mint: string, clockMs: number, pairAddress: string, entryDelayMs?: number) {
  if (!existsSync(TAPE_DIR)) {
    return { entry: null as Tick | null, ticks: [] as Tick[] };
  }

  const files = readdirSync(TAPE_DIR);
  let entryTick: Tick | null = null;
  let entryObserved = Infinity;
  let allTicks: Tick[] = [];

  const delay = entryDelayMs ?? 5 * 60 * 1000;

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

    const entryAfterMs = clockMs + delay;

    const potentialEntries: Tick[] = db
      .prepare(
        "SELECT mint, price_usd, observed_at_ms, liq_usd, liq_quote, tx_5m_buys, tx_5m_sells, vol_1h_usd, pair_created_at_ms FROM market_ticks WHERE mint=? AND pair_address=? AND observed_at_ms >= ? ORDER BY observed_at_ms ASC LIMIT 1"
      )
      .all(mint, pairAddress, entryAfterMs);

    if (potentialEntries.length > 0) {
      const candidate = potentialEntries[0];
      if (candidate.price_usd > 0 && candidate.observed_at_ms < entryObserved) {
        entryObserved = candidate.observed_at_ms;
        entryTick = candidate;
      }
    }

    const ticks: Tick[] = db
      .prepare(
        "SELECT mint, price_usd, observed_at_ms, liq_usd, liq_quote, tx_5m_buys, tx_5m_sells FROM market_ticks WHERE mint=? AND pair_address=? AND observed_at_ms > ? ORDER BY observed_at_ms ASC"
      )
      .all(mint, pairAddress, entryAfterMs);

    allTicks = allTicks.concat(ticks);

    db.close();
  }

  allTicks.sort((a, b) => a.observed_at_ms - b.observed_at_ms);

  let windowTicks: Tick[] = [];
  if (entryTick !== null) {
    const windowEnd = entryTick.observed_at_ms + 60 * 60 * 1000;
    for (const t of allTicks) {
      if (t.observed_at_ms <= windowEnd) {
        windowTicks.push(t);
      } else {
        break;
      }
    }
  }

  return { entry: entryTick, ticks: windowTicks };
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

// Policy scoring functions

interface PolicyResult {
  return: number;
  hit: boolean;
}

function scoreFlat(ticks: Tick[], entryPrice: number, level: number, lastPrice: number): PolicyResult {
  for (const tick of ticks) {
    if (tick.price_usd >= entryPrice * level) {
      return { return: tick.price_usd / entryPrice - 1, hit: true };
    }
  }
  return { return: lastPrice / entryPrice - 1, hit: false };
}

function scoreTrail(ticks: Tick[], entryPrice: number, trail: number, lastPrice: number): PolicyResult {
  const armLevel = entryPrice * 1.15;
  let armed = false;
  let peak = entryPrice;
  for (const tick of ticks) {
    if (!armed && tick.price_usd >= armLevel) {
      armed = true;
      peak = tick.price_usd;
    } else if (armed) {
      if (tick.price_usd > peak) peak = tick.price_usd;
      if (tick.price_usd <= peak * (1 - trail)) {
        return { return: tick.price_usd / entryPrice - 1, hit: true };
      }
    }
  }
  return { return: lastPrice / entryPrice - 1, hit: false };
}

function scoreHalfTrail(ticks: Tick[], entryPrice: number, halfLevel: number, trail: number, lastPrice: number): PolicyResult {
  const halfArmLevel = entryPrice * halfLevel;
  let halfSold = false;
  let halfReturn = 0;
  let secondPeak = 0;
  for (const tick of ticks) {
    if (!halfSold) {
      if (tick.price_usd >= halfArmLevel) {
        halfSold = true;
        halfReturn = tick.price_usd / entryPrice - 1;
        secondPeak = tick.price_usd;
      }
    } else {
      if (tick.price_usd > secondPeak) secondPeak = tick.price_usd;
      if (tick.price_usd <= secondPeak * (1 - trail)) {
        const trailReturn = tick.price_usd / entryPrice - 1;
        return { return: (halfReturn + trailReturn) / 2, hit: true };
      }
      if (tick.price_usd <= entryPrice) {
        const beReturn = tick.price_usd / entryPrice - 1;
        return { return: (halfReturn + beReturn) / 2, hit: true };
      }
    }
  }
  const finalReturn = lastPrice / entryPrice - 1;
  if (halfSold) {
    return { return: (halfReturn + finalReturn) / 2, hit: true };
  }
  return { return: finalReturn, hit: false };
}

function scoreFlatOrClock(ticks: Tick[], entryTick: Tick, entryPrice: number, level: number, clockMinutes: number, lastPrice: number): PolicyResult {
  const clockMs = entryTick.observed_at_ms + clockMinutes * 60 * 1000;
  let lastBeforeClock = null;
  for (const tick of ticks) {
    if (tick.price_usd >= entryPrice * level) {
      return { return: tick.price_usd / entryPrice - 1, hit: true };
    }
    if (tick.observed_at_ms >= clockMs) {
      if (lastBeforeClock !== null) {
        return { return: lastBeforeClock.price_usd / entryPrice - 1, hit: false };
      }
      return { return: tick.price_usd / entryPrice - 1, hit: false };
    }
    lastBeforeClock = tick;
  }
  if (lastBeforeClock !== null) {
    return { return: lastBeforeClock.price_usd / entryPrice - 1, hit: false };
  }
  return { return: lastPrice / entryPrice - 1, hit: false };
}

function scoreFlatOrStop(ticks: Tick[], entryPrice: number, profitLevel: number, stopLevel: number, lastPrice: number): PolicyResult {
  for (const tick of ticks) {
    if (tick.price_usd >= entryPrice * profitLevel) {
      return { return: tick.price_usd / entryPrice - 1, hit: true };
    }
    if (tick.price_usd <= entryPrice * (1 - stopLevel)) {
      return { return: tick.price_usd / entryPrice - 1, hit: false };
    }
  }
  return { return: lastPrice / entryPrice - 1, hit: false };
}

interface Policy {
  name: string;
  fn: (ticks: Tick[], entryTick: Tick, entryPrice: number, lastPrice: number) => PolicyResult;
}

const POLICIES: Policy[] = [
  { name: "flat20", fn: (t, e, ep, lp) => scoreFlat(t, ep, 1.2, lp) },
  { name: "flat30", fn: (t, e, ep, lp) => scoreFlat(t, ep, 1.3, lp) },
  { name: "flat40", fn: (t, e, ep, lp) => scoreFlat(t, ep, 1.4, lp) },
  { name: "flat50", fn: (t, e, ep, lp) => scoreFlat(t, ep, 1.5, lp) },
  { name: "hold", fn: (t, e, ep, lp) => ({ return: lp / ep - 1, hit: false }) },
  { name: "trail10", fn: (t, e, ep, lp) => scoreTrail(t, ep, 0.1, lp) },
  { name: "trail15", fn: (t, e, ep, lp) => scoreTrail(t, ep, 0.15, lp) },
  { name: "trail20", fn: (t, e, ep, lp) => scoreTrail(t, ep, 0.2, lp) },
  { name: "trail25", fn: (t, e, ep, lp) => scoreTrail(t, ep, 0.25, lp) },
  { name: "half30trail20", fn: (t, e, ep, lp) => scoreHalfTrail(t, ep, 1.3, 0.2, lp) },
  { name: "half40trail15", fn: (t, e, ep, lp) => scoreHalfTrail(t, ep, 1.4, 0.15, lp) },
  { name: "flat30or15m", fn: (t, e, ep, lp) => scoreFlatOrClock(t, e, ep, 1.3, 15, lp) },
  { name: "flat30or30m", fn: (t, e, ep, lp) => scoreFlatOrClock(t, e, ep, 1.3, 30, lp) },
  { name: "flat30stop20", fn: (t, e, ep, lp) => scoreFlatOrStop(t, ep, 1.3, 0.2, lp) },
  { name: "flat30stop25", fn: (t, e, ep, lp) => scoreFlatOrStop(t, ep, 1.3, 0.25, lp) },
];

// Bucket functions

function parseMigration(rawJson: string | null): any {
  if (!rawJson) return null;
  try {
    return JSON.parse(rawJson);
  } catch {
    return null;
  }
}

function bucketLabel(field: string, value: any): string {
  if (field === "liq_usd") {
    if (value < 25000) return "<25k";
    if (value < 50000) return "25-50k";
    if (value < 100000) return "50-100k";
    return ">=100k";
  }
  if (field === "usd_market_cap") {
    if (value < 30000) return "<30k";
    if (value < 80000) return "30-80k";
    return ">=80k";
  }
  if (field === "buySell") {
    if (value < 1) return "<1";
    if (value < 2) return "1-2";
    return ">=2";
  }
  if (field === "top_10_holder_rate") {
    if (value < 0.2) return "<0.2";
    if (value < 0.4) return "0.2-0.4";
    return ">=0.4";
  }
  if (field === "bundler_trader_amount_rate") {
    if (value < 0.1) return "<0.1";
    if (value < 0.3) return "0.1-0.3";
    return ">=0.3";
  }
  if (field === "rat_trader_amount_rate") {
    if (value < 0.1) return "<0.1";
    if (value < 0.3) return "0.1-0.3";
    return ">=0.3";
  }
  if (field === "sniper_count") {
    if (value === 0) return "0";
    if (value <= 10) return "1-10";
    return ">10";
  }
  if (field === "holder_count") {
    if (value < 100) return "<100";
    if (value < 500) return "100-500";
    return ">=500";
  }
  if (field === "smart_degen_count") {
    if (value === 0) return "0";
    return ">=1";
  }
  if (field === "renowned_count") {
    if (value === 0) return "0";
    return ">=1";
  }
  if (field === "creator_token_status") {
    if (value === "creator_hold") return "creator_hold";
    if (value === "creator_close") return "creator_close";
    return "other";
  }
  if (field === "dev_team_hold_rate") {
    if (value < 0.05) return "<0.05";
    return ">=0.05";
  }
  if (field === "complete_cost_time") {
    if (value < 300) return "<300s";
    if (value < 1800) return "300-1800s";
    return ">=1800s";
  }
  if (field === "has_at_least_one_social") {
    if (value === true) return "true";
    if (value === false) return "false";
    return "unknown";
  }
  if (field === "is_wash_trading") {
    if (value === true) return "true";
    if (value === false) return "false";
    return "unknown";
  }
  if (field === "rug_ratio") {
    if (value < 0.3) return "<0.3";
    return ">=0.3";
  }
  if (field === "nuke_ratio") {
    if (value < 0.3) return "<0.3";
    if (value < 1.0) return "0.3-1";
    return ">=1";
  }
  if (field === "top5_ratio") {
    if (value < 1) return "<1";
    if (value < 3) return "1-3";
    return ">=3";
  }
  if (field === "same_slot_buyers") {
    if (value === 0) return "0";
    if (value === 1) return "1";
    if (value < 6) return "2-5";
    return ">=6";
  }
  return "unknown";
}

// Capture scoring for runner names (peak >= 20x entry)
// Capture = exit price / 6h peak

function scoreCaptureFlat(ticks: Tick[], entryPrice: number, level: number, peak: number) {
  for (const tick of ticks) {
    if (tick.price_usd >= entryPrice * (1 + level)) {
      return tick.price_usd / peak;
    }
  }
  // Never fired: exit at last tick
  return ticks[ticks.length - 1].price_usd / peak;
}

function scoreCaptureTrail(ticks: Tick[], entryPrice: number, armLevel: number, trail: number, peak: number) {
  let armed = false;
  let trailPeak = entryPrice;
  for (const tick of ticks) {
    if (!armed) {
      if (tick.price_usd >= entryPrice * (1 + armLevel)) {
        armed = true;
        trailPeak = tick.price_usd;
      }
    } else {
      if (tick.price_usd > trailPeak) {
        trailPeak = tick.price_usd;
      }
      if (tick.price_usd <= trailPeak * (1 - trail)) {
        return tick.price_usd / peak;
      }
    }
  }
  // Never fired: exit at last tick
  return ticks[ticks.length - 1].price_usd / peak;
}

function scoreCaptureTimed(ticks: Tick[], entryTick: Tick, minutes: number, peak: number) {
  const clockMs = entryTick.observed_at_ms + minutes * 60 * 1000;
  let lastBefore = ticks[0];
  for (const tick of ticks) {
    if (tick.observed_at_ms >= clockMs) {
      break;
    }
    lastBefore = tick;
  }
  return lastBefore.price_usd / peak;
}

function scoreCaptureTimedAfterArm(ticks: Tick[], entryPrice: number, armLevel: number, minutes: number) {
  const armMs = ticks.reduce((best: number, t: Tick) => {
    if (best === 0 && t.price_usd >= entryPrice * (1 + armLevel)) {
      return t.observed_at_ms;
    }
    return best;
  }, 0);
  
  if (armMs === 0) return null; // never armed
  
  const clockMs = armMs + minutes * 60 * 1000;
  let lastBefore = ticks[0];
  for (const tick of ticks) {
    if (tick.observed_at_ms >= clockMs) {
      break;
    }
    lastBefore = tick;
  }
  return lastBefore;
}

function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.floor((p / 100) * (sorted.length - 1));
  return sorted[idx];
}

function main() {
  console.log("[migration-grid] collecting migration clocks...");
  const clocks = collectMigrationClocks();
  console.log(`[migration-grid] ${clocks.size} mints with migration clocks`);

  if (clocks.size === 0) {
    console.log("[migration-grid] no migration data found");
    return;
  }

  // Resolve pair addresses for migrations that don't have one
  let resolved = 0;
  let fromRow = 0;
  let fromTick = 0;
  let none = 0;

  for (const [mint, info] of clocks.entries()) {
    resolved++;
    if (info.pairAddress !== null) {
      fromRow++;
      continue;
    }

    const bestPair = findClosestPumpswapPair(mint, info.clockMs);
    if (bestPair) {
      info.pairAddress = bestPair;
      fromTick++;
    } else {
      none++;
    }
  }

  console.log(`pairs resolved=${resolved} fromRow=${fromRow} fromTick=${fromTick} none=${none}`);

  // Score every mint on every policy
  const policyResults: Record<string, { returns: number[]; hits: number }> = {};
  for (const p of POLICIES) {
    policyResults[p.name] = { returns: [], hits: 0 };
  }

  let scored = 0;
  let unscored = 0;

  // Per-mint policy returns for bucketing
  const mintData: {
    mint: string;
    rawJson: string | null;
    entryLiq: number | null;
    entryBuySell: number | null;
    runner: number;
    results: Record<string, PolicyResult>;
    sixHour?: any;
    nukeRatio: number | null;
  }[] = [];

  // Runner peak data collected during main loop
  interface RunnerInfo {
    entryPrice: number;
    peak: number;
    peakMs: number;
    entryMs: number;
    ticks: Tick[];
    runner: number;
  }
  const runners: RunnerInfo[] = [];

  // Cache six-hour ticks by mint to avoid re-reading day files
  const sixCache = new Map<string, ReturnType<typeof getSixHourTicks>>();
  function cachedSix(mint: string, clockMs: number, pairAddress: string) {
    const hit = sixCache.get(mint);
    if (hit) return hit;
    const six = getSixHourTicks(mint, clockMs, pairAddress);
    sixCache.set(mint, six);
    return six;
  }

  let i = 0;
  for (const [mint, clockInfo] of clocks.entries()) {
    i++;
    if (i % 50 === 0) {
      console.log(`[migration-grid] ${i}/${clocks.size}...`);
    }

    const { entry, ticks } = getTicksForMint(mint, clockInfo.clockMs, clockInfo.pairAddress, undefined);

    if (entry === null || ticks.length === 0) {
      unscored++;
      continue;
    }

    scored++;
    const entryPrice = entry.price_usd;
    const lastPrice = ticks[ticks.length - 1].price_usd;

    const results: Record<string, PolicyResult> = {};
    for (const p of POLICIES) {
      results[p.name] = p.fn(ticks, entry, entryPrice, lastPrice);
      policyResults[p.name].returns.push(results[p.name].return);
      if (results[p.name].hit) {
        policyResults[p.name].hits++;
      }
    }

    const entryBuySell = entry.tx_5m_sells > 0 ? entry.tx_5m_buys / entry.tx_5m_sells : null;
    // Compute 6h runner for this mint
    const six = cachedSix(mint, clockInfo.clockMs, clockInfo.pairAddress);
    let runner = 0;
    if (six.entry !== null && six.peak > 0) {
      runner = six.peak / six.entry.price_usd - 1;
      if (runner >= 20) {
        runners.push({
          entryPrice: six.entry.price_usd,
          peak: six.peak,
          peakMs: six.peakMs,
          entryMs: six.entry.observed_at_ms,
          ticks: six.ticks,
          runner,
        });
      }
    }
    mintData.push({ mint, rawJson: clockInfo.rawJson, entryLiq: entry.liq_usd, entryBuySell, runner, results, nukeRatio: clockInfo.nukeRatio });
  }

  console.log(`\nScored: ${scored}`);
  console.log(`Unscored: ${unscored}`);

  // Overall table
  console.log("\n=== Overall ===");
  for (const p of POLICIES) {
    const pr = policyResults[p.name];
    if (pr.returns.length === 0) {
      console.log(`${p.name}: n=0`);
      continue;
    }
    const med = median(pr.returns);
    const avg = pr.returns.reduce((a, b) => a + b, 0) / pr.returns.length;
    if (p.name === "hold") {
      console.log(`${p.name}: n=${pr.returns.length} median=${(med * 100).toFixed(1)}% avg=${(avg * 100).toFixed(1)}%`);
    } else {
      const hitRate = (pr.hits / pr.returns.length) * 100;
      console.log(`${p.name}: n=${pr.returns.length} hit=${hitRate.toFixed(1)}% median=${(med * 100).toFixed(1)}% avg=${(avg * 100).toFixed(1)}%`);
    }
  }

  // Runner counts
  let r2 = 0, r10 = 0, r20 = 0;
  for (const md of mintData) {
    if (md.runner >= 2) r2++;
    if (md.runner >= 10) r10++;
    if (md.runner >= 20) r20++;
  }
  console.log(`runners 6h: +200%=${r2} +1000%=${r10} +2000%=${r20} of n=${mintData.length}`);

  // Runner peak analysis: split wick from path
  console.log("\n=== Runner Peak Grid (peak >= 20x) ===");
  
  // Split into wick (peak within 60s of entry) vs path (peak after 60s)
  const wicks: RunnerInfo[] = [];
  const paths: RunnerInfo[] = [];
  for (const r of runners) {
    const peakLag = r.peakMs - r.entryMs;
    if (peakLag <= 60 * 1000) {
      wicks.push(r);
    } else {
      paths.push(r);
    }
  }
  
  console.log(`runners 6h: wick=${wicks.length} path=${paths.length} of n=${runners.length}`);
  
  // Path time-to-peak stats
  if (paths.length > 0) {
    const times: number[] = [];
    for (const r of paths) {
      const mins = (r.peakMs - r.entryMs) / (60 * 1000);
      times.push(mins);
    }
    console.log(`path time-to-peak min=${percentile(times, 0).toFixed(1)} p25=${percentile(times, 25).toFixed(1)} median=${percentile(times, 50).toFixed(1)} p75=${percentile(times, 75).toFixed(1)} max=${percentile(times, 100).toFixed(1)}`);
  } else {
    console.log("path time-to-peak n=0");
  }
  
  if (paths.length === 0) {
    // No path names, stop here
  } else {
    // Capture rules on path names only
    console.log("\n--- Capture rules on path names (exit / peak) ---");
    
    // Flat sells
    const flatLevels = [1.0, 2.0, 5.0, 10.0];
    for (const level of flatLevels) {
      const captures: number[] = [];
      for (const r of paths) {
        captures.push(scoreCaptureFlat(r.ticks, r.entryPrice, level, r.peak));
      }
      const med = percentile(captures, 50);
      const halfPeak = captures.filter(c => c >= 0.5).length / captures.length * 100;
      console.log(`flat${Math.round(level * 100)}: n=${paths.length} medianCapture=${(med * 100).toFixed(1)}% halfPeak=${halfPeak.toFixed(1)}%`);
    }
    
    // Trail rules
    const trailRules = [
      { name: "arm100-trail20", arm: 1.0, trail: 0.2 },
      { name: "arm100-trail40", arm: 1.0, trail: 0.4 },
      { name: "arm200-trail20", arm: 2.0, trail: 0.2 },
      { name: "arm200-trail30", arm: 2.0, trail: 0.3 },
      { name: "arm200-trail40", arm: 2.0, trail: 0.4 },
      { name: "arm500-trail20", arm: 5.0, trail: 0.2 },
      { name: "arm500-trail40", arm: 5.0, trail: 0.4 },
    ];
    for (const rule of trailRules) {
      const captures: number[] = [];
      for (const r of paths) {
        captures.push(scoreCaptureTrail(r.ticks, r.entryPrice, rule.arm, rule.trail, r.peak));
      }
      const med = percentile(captures, 50);
      const halfPeak = captures.filter(c => c >= 0.5).length / captures.length * 100;
      console.log(`${rule.name}: n=${paths.length} medianCapture=${(med * 100).toFixed(1)}% halfPeak=${halfPeak.toFixed(1)}%`);
    }
    
    // Timed from entry
    const timedLevels = [30, 60, 120, 240];
    for (const mins of timedLevels) {
      const captures: number[] = [];
      for (const r of paths) {
        captures.push(scoreCaptureTimed(r.ticks, { observed_at_ms: r.entryMs } as Tick, mins, r.peak));
      }
      const med = percentile(captures, 50);
      const halfPeak = captures.filter(c => c >= 0.5).length / captures.length * 100;
      console.log(`time${mins}m: n=${paths.length} medianCapture=${(med * 100).toFixed(1)}% halfPeak=${halfPeak.toFixed(1)}%`);
    }
    
    // Timed after arm
    const timedArmRules = [
      { name: "arm100-time30", arm: 1.0, mins: 30 },
      { name: "arm100-time60", arm: 1.0, mins: 60 },
      { name: "arm200-time30", arm: 2.0, mins: 30 },
      { name: "arm200-time60", arm: 2.0, mins: 60 },
    ];
    for (const rule of timedArmRules) {
      const captures: number[] = [];
      let n = 0;
      for (const r of paths) {
        const exitTick = scoreCaptureTimedAfterArm(r.ticks, r.entryPrice, rule.arm, rule.mins);
        if (exitTick !== null) {
          captures.push(exitTick.price_usd / r.peak);
          n++;
        }
      }
      if (n > 0) {
        const med = percentile(captures, 50);
        const halfPeak = captures.filter(c => c >= 0.5).length / captures.length * 100;
        console.log(`${rule.name}: n=${n} medianCapture=${(med * 100).toFixed(1)}% halfPeak=${halfPeak.toFixed(1)}%`);
      } else {
        console.log(`${rule.name}: n=0`);
      }
    }
  }

  // Bucketed breakdowns per policy
  const bucketFields = [
    "liq_usd",
    "usd_market_cap",
    "buySell",
    "top_10_holder_rate",
    "bundler_trader_amount_rate",
    "rat_trader_amount_rate",
    "sniper_count",
    "holder_count",
    "smart_degen_count",
    "renowned_count",
    "creator_token_status",
    "dev_team_hold_rate",
    "complete_cost_time",
    "has_at_least_one_social",
    "is_wash_trading",
    "rug_ratio",
    "nuke_ratio",
    "top5_ratio",
  ];

  // Track best bucket for summary
  let bestFlat30Bucket = null;
  let bestTrailBucket = null;

  for (const policy of POLICIES) {
    console.log(`\n--- ${policy.name} buckets ---`);

    for (const field of bucketFields) {
      const buckets: Record<string, { returns: number[]; hits: number }> = {};

      for (const md of mintData) {
        let value: any;
        if (field === "liq_usd") {
          value = md.entryLiq;
        } else if (field === "buySell") {
          value = md.entryBuySell;
        } else if (field === "nuke_ratio") {
          value = md.nukeRatio;
        } else {
          const parsed = parseMigration(md.rawJson);
          if (!parsed) continue;
          value = parsed[field];
        }

        if (value === undefined || value === null) continue;

        const label = bucketLabel(field, value);
        const key = `${field}:${label}`;
        if (!buckets[key]) {
          buckets[key] = { returns: [], hits: 0 };
        }

        buckets[key].returns.push(md.results[policy.name].return);
        if (md.results[policy.name].hit) {
          buckets[key].hits++;
        }
      }

      // Print buckets with n >= 30
      for (const [key, data] of Object.entries(buckets)) {
        if (data.returns.length < 30) continue;

        const med = median(data.returns);
        const avg = data.returns.reduce((a, b) => a + b, 0) / data.returns.length;
        const hitRate = policy.name === "hold" ? 0 : (data.hits / data.returns.length) * 100;

        if (policy.name === "hold") {
          console.log(`${key} n=${data.returns.length} median=${(med * 100).toFixed(1)}% avg=${(avg * 100).toFixed(1)}%`);
        } else {
          console.log(`${key} n=${data.returns.length} hit=${hitRate.toFixed(1)}% median=${(med * 100).toFixed(1)}% avg=${(avg * 100).toFixed(1)}%`);
        }

        // Track best for summary
        if (policy.name === "flat30" && (!bestFlat30Bucket || med > bestFlat30Bucket.median)) {
          bestFlat30Bucket = { name: key, n: data.returns.length, median: med };
        }
        if ((policy.name.startsWith("trail") || policy.name.startsWith("half")) && (!bestTrailBucket || med > bestTrailBucket.median)) {
          bestTrailBucket = { name: key, n: data.returns.length, median: med };
        }
      }
    }
  }

  // Cross section: pairs of strong buckets on flat30 only
  console.log("\n=== Cross buckets (flat30 only) ===");
  const flags = [
    { name: "holders500", test: (md: typeof mintData[0]) => {
      const parsed = parseMigration(md.rawJson);
      return parsed && parsed.holder_count >= 500;
    } },
    { name: "grad5to30", test: (md: typeof mintData[0]) => {
      const parsed = parseMigration(md.rawJson);
      return parsed && parsed.complete_cost_time >= 300 && parsed.complete_cost_time < 1800;
    } },
    { name: "top10low", test: (md: typeof mintData[0]) => {
      const parsed = parseMigration(md.rawJson);
      return parsed && parsed.top_10_holder_rate < 0.2;
    } },
    { name: "creatorOut", test: (md: typeof mintData[0]) => {
      const parsed = parseMigration(md.rawJson);
      return parsed && parsed.creator_token_status === "creator_close";
    } },
    { name: "bundlerMid", test: (md: typeof mintData[0]) => {
      const parsed = parseMigration(md.rawJson);
      return parsed && parsed.bundler_trader_amount_rate >= 0.1 && parsed.bundler_trader_amount_rate < 0.3;
    } },
    { name: "smart1", test: (md: typeof mintData[0]) => {
      const parsed = parseMigration(md.rawJson);
      return parsed && parsed.smart_degen_count >= 1;
    } },
  ];

  let bestCross = null;
  for (let i = 0; i < flags.length; i++) {
    for (let j = i + 1; j < flags.length; j++) {
      const returns: number[] = [];
      let hits = 0;
      let pair2 = 0, pair10 = 0, pair20 = 0;
      for (const md of mintData) {
        if (flags[i].test(md) && flags[j].test(md)) {
          returns.push(md.results["flat30"].return);
          if (md.results["flat30"].hit) {
            hits++;
          }
          if (md.runner >= 2) pair2++;
          if (md.runner >= 10) pair10++;
          if (md.runner >= 20) pair20++;
        }
      }
      if (returns.length < 30) continue;
      const med = median(returns);
      const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
      const hitRate = (hits / returns.length) * 100;
      console.log(`${flags[i].name} x ${flags[j].name}: n=${returns.length} hit=${hitRate.toFixed(1)}% median=${(med * 100).toFixed(1)}% runners 6h: +200%=${pair2} +1000%=${pair10} +2000%=${pair20}`);
      if (!bestCross || med > bestCross.median) {
        bestCross = { name: `${flags[i].name} x ${flags[j].name}`, n: returns.length, median: med };
      }
    }
  }
  if (bestCross) {
    console.log(`best cross: ${bestCross.name} n=${bestCross.n} median=${(bestCross.median * 100).toFixed(1)}%`);
  } else {
    console.log("best cross: none");
  }

  // Best flat30 bucket summary
  console.log("\n=== Best flat30 bucket ===");
  if (bestFlat30Bucket) {
    console.log(`best flat30 bucket: ${bestFlat30Bucket.name} n=${bestFlat30Bucket.n} median=${(bestFlat30Bucket.median * 100).toFixed(1)}%`);
  } else {
    console.log("best flat30 bucket: none found with n>=30");
  }

  // Best trail bucket summary
  console.log("\n=== Best trail bucket ===");
  if (bestTrailBucket) {
    console.log(`best trail: ${bestTrailBucket.name} n=${bestTrailBucket.n} median=${(bestTrailBucket.median * 100).toFixed(1)}%`);
  } else {
    console.log("best trail: none found with n>=30");
  }

  // Rug vs TP: which entry fields belong to names that hit +30% before -50%?
  console.log("\n=== Rug vs TP ===");

  const rugTpData: {
    mint: string;
    rawJson: string | null;
    entryLiq: number | null;
    entryBuySell: number | null;
    outcome: "tp_first" | "rug_first" | "neither";
    timeToRug: number | null;
    poolDrop: number | null;
  }[] = [];

  for (const md of mintData) {
    const clockInfo = clocks.get(md.mint);
    if (!clockInfo) continue;
    const six = cachedSix(md.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) continue;

    const entryPrice = six.entry.price_usd;
    let tp: Tick | null = null;
    let rug: Tick | null = null;

    for (const t of six.ticks) {
      if (tp === null && t.price_usd >= entryPrice * 1.3) {
        tp = t;
      }
      if (rug === null && t.price_usd <= entryPrice * 0.5) {
        rug = t;
      }
      if (tp !== null && rug !== null) break;
    }

    let outcome: "tp_first" | "rug_first" | "neither";
    let timeToRug: number | null = null;
    if (tp !== null && (rug === null || tp.observed_at_ms <= rug.observed_at_ms)) {
      outcome = "tp_first";
    } else if (rug !== null) {
      outcome = "rug_first";
      timeToRug = (rug.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
    } else {
      outcome = "neither";
    }

    // Pool drop at 60s
    const entryLiqQuote = six.entry.liq_quote;
    let poolDrop: number | null = null;
    if (entryLiqQuote > 0) {
      const sixtySecMs = six.entry.observed_at_ms + 60 * 1000;
      let tick60: Tick | null = null;
      for (const t of six.ticks) {
        if (t.observed_at_ms >= sixtySecMs) {
          tick60 = t;
          break;
        }
      }
      if (tick60 !== null && tick60.liq_quote > 0) {
        poolDrop = 1 - (tick60.liq_quote / entryLiqQuote);
      }
    }

    rugTpData.push({
      mint: md.mint,
      rawJson: md.rawJson,
      entryLiq: md.entryLiq,
      entryBuySell: md.entryBuySell,
      outcome,
      timeToRug,
      poolDrop,
    });
  }

  let tpFirstCount = 0;
  let rugFirstCount = 0;
  let neitherCount = 0;
  for (const rt of rugTpData) {
    if (rt.outcome === "tp_first") tpFirstCount++;
    else if (rt.outcome === "rug_first") rugFirstCount++;
    else neitherCount++;
  }
  const rugN = rugTpData.length;
  console.log(
    `n=${rugN} tp_first=${tpFirstCount} (${((tpFirstCount / rugN) * 100).toFixed(1)}%) rug_first=${rugFirstCount} (${((rugFirstCount / rugN) * 100).toFixed(1)}%) neither=${neitherCount} (${((neitherCount / rugN) * 100).toFixed(1)}%)`
  );

  const rugTpFields = [
    "liq_usd",
    "top_10_holder_rate",
    "creator_token_status",
    "holder_count",
    "bundler_trader_amount_rate",
    "smart_degen_count",
    "sniper_count",
    "buySell",
    "complete_cost_time",
    "nuke_ratio",
    "top5_ratio",
    "same_slot_buyers",
  ];

  for (const field of rugTpFields) {
    const buckets: Record<string, { n: number; tpFirst: number; rugFirst: number }> = {};

    for (const rt of rugTpData) {
      let value: any;
      if (field === "liq_usd") {
        value = rt.entryLiq;
      } else if (field === "buySell") {
        value = rt.entryBuySell;
      } else if (field === "nuke_ratio") {
        const clockInfo = clocks.get(rt.mint);
        if (!clockInfo) continue;
        value = clockInfo.nukeRatio;
      } else if (field === "top5_ratio") {
        const clockInfo = clocks.get(rt.mint);
        if (!clockInfo) continue;
        value = clockInfo.top5Ratio;
      } else if (field === "same_slot_buyers") {
        const clockInfo = clocks.get(rt.mint);
        if (!clockInfo) continue;
        if (clockInfo.sameSlotBuyers <= 0) continue;
        value = clockInfo.sameSlotBuyers;
      } else {
        const parsed = parseMigration(rt.rawJson);
        if (!parsed) continue;
        value = parsed[field];
      }

      if (value === undefined || value === null) continue;

      const label = bucketLabel(field, value);
      const key = `${field}:${label}`;
      if (!buckets[key]) {
        buckets[key] = { n: 0, tpFirst: 0, rugFirst: 0 };
      }
      buckets[key].n++;
      if (rt.outcome === "tp_first") buckets[key].tpFirst++;
      else if (rt.outcome === "rug_first") buckets[key].rugFirst++;
    }

    for (const [key, data] of Object.entries(buckets)) {
      if (data.n < 30) continue;
      const tpRate = (data.tpFirst / data.n) * 100;
      const rugRate = (data.rugFirst / data.n) * 100;
      console.log(`${key} n=${data.n} tp=${tpRate.toFixed(1)}% rug=${rugRate.toFixed(1)}%`);
    }
  }

  // Pool drop at 60s
  console.log("\n=== Pool drop at 60s ===");
  interface PoolDropBucket {
    n: number;
    fastRug: number;
    tpFirst: number;
  }
  const poolDropBuckets: Record<string, PoolDropBucket> = {
    "drop <0.2": { n: 0, fastRug: 0, tpFirst: 0 },
    "drop 0.2-0.5": { n: 0, fastRug: 0, tpFirst: 0 },
    "drop >=0.5": { n: 0, fastRug: 0, tpFirst: 0 },
  };

  for (const md of mintData) {
    const clockInfo = clocks.get(md.mint);
    if (!clockInfo) continue;
    const six = cachedSix(md.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) continue;

    const entryPrice = six.entry.price_usd;
    const entryLiqQuote = six.entry.liq_quote;
    if (entryLiqQuote <= 0) continue;

    // Find first tick at or after 60s
    const sixtySec = six.entry.observed_at_ms + 60 * 1000;
    let tick60: Tick | null = null;
    for (const t of six.ticks) {
      if (t.observed_at_ms >= sixtySec) {
        tick60 = t;
        break;
      }
    }
    if (tick60 === null || tick60.liq_quote <= 0) continue;

    const poolDrop = 1 - (tick60.liq_quote / entryLiqQuote);

    let bucketKey: string;
    if (poolDrop < 0.2) bucketKey = "drop <0.2";
    else if (poolDrop < 0.5) bucketKey = "drop 0.2-0.5";
    else bucketKey = "drop >=0.5";

    poolDropBuckets[bucketKey].n++;

    // Determine fast-rug and take-profit outcomes
    let tp: Tick | null = null;
    let rug: Tick | null = null;
    for (const t of six.ticks) {
      if (tp === null && t.price_usd >= entryPrice * 1.3) {
        tp = t;
      }
      if (rug === null && t.price_usd <= entryPrice * 0.5) {
        rug = t;
      }
      if (tp !== null && rug !== null) break;
    }

    const isTpFirst = tp !== null && (rug === null || tp.observed_at_ms <= rug.observed_at_ms);
    if (isTpFirst) {
      poolDropBuckets[bucketKey].tpFirst++;
    } else {
      const timeToRug = (rug === null) ? null : (rug.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
      if (timeToRug !== null && timeToRug <= 3) {
        poolDropBuckets[bucketKey].fastRug++;
      }
    }
  }

  for (const key of ["drop <0.2", "drop 0.2-0.5", "drop >=0.5"]) {
    const b = poolDropBuckets[key];
    if (b.n === 0) {
      console.log(`${key}: n=0 fast=0.0% tp=0.0%`);
    } else {
      const fastPct = (b.fastRug / b.n) * 100;
      const tpPct = (b.tpFirst / b.n) * 100;
      console.log(`${key}: n=${b.n} fast=${fastPct.toFixed(1)}% tp=${tpPct.toFixed(1)}%`);
    }
  }

  // Time to rug for names that got raged: first tick at or below 50% entry price
  console.log("\n=== Time to rug ===");
  const allRugTimes: number[] = [];
  const gradRugTimes: number[] = [];
  const fatSmartRugTimes: number[] = [];

  for (const rt of rugTpData) {
    if (rt.outcome !== "rug_first") continue;
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo) continue;
    const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null) continue;
    const entryPrice = six.entry.price_usd;
    let timeToRug: number | null = null;
    for (const t of six.ticks) {
      if (t.price_usd <= entryPrice * 0.5) {
        timeToRug = (t.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
        break;
      }
    }
    if (timeToRug === null) continue;

    allRugTimes.push(timeToRug);

    const parsed = parseMigration(rt.rawJson);
    if (parsed === null) continue;
    const grad5to30 = parsed.complete_cost_time >= 300 && parsed.complete_cost_time < 1800;

    if (grad5to30) {
      gradRugTimes.push(timeToRug);
    }

    if (
      grad5to30 &&
      rt.entryLiq != null &&
      rt.entryLiq < 25000 &&
      parsed.smart_degen_count >= 1 &&
      parsed.top_10_holder_rate < 0.2 &&
      parsed.creator_token_status === "creator_close"
    ) {
      fatSmartRugTimes.push(timeToRug);
    }
  }

  if (allRugTimes.length > 0) {
    console.log(`rug time-to-hit min=${percentile(allRugTimes, 0).toFixed(1)} p25=${percentile(allRugTimes, 25).toFixed(1)} median=${percentile(allRugTimes, 50).toFixed(1)} p75=${percentile(allRugTimes, 75).toFixed(1)} max=${percentile(allRugTimes, 100).toFixed(1)} n=${allRugTimes.length}`);
  } else {
    console.log("rug time-to-hit n=0");
  }

  if (gradRugTimes.length >= 30) {
    console.log(`grad 5-30m rug time-to-hit min=${percentile(gradRugTimes, 0).toFixed(1)} p25=${percentile(gradRugTimes, 25).toFixed(1)} median=${percentile(gradRugTimes, 50).toFixed(1)} p75=${percentile(gradRugTimes, 75).toFixed(1)} max=${percentile(gradRugTimes, 100).toFixed(1)} n=${gradRugTimes.length}`);
  }

  if (fatSmartRugTimes.length >= 30) {
    console.log(`cross rug time-to-hit min=${percentile(fatSmartRugTimes, 0).toFixed(1)} p25=${percentile(fatSmartRugTimes, 25).toFixed(1)} median=${percentile(fatSmartRugTimes, 50).toFixed(1)} p75=${percentile(fatSmartRugTimes, 75).toFixed(1)} max=${percentile(fatSmartRugTimes, 100).toFixed(1)} n=${fatSmartRugTimes.length}`);
  }

  // Fast rug: hit -50% inside 3 minutes of entry
  console.log("\n=== Fast rug (hit -50% inside 3m) ===");

  let totalFast = 0;
  let totalSlow = 0;
  let totalNotRug = 0;
  for (const rt of rugTpData) {
    if (rt.outcome === "tp_first" || rt.timeToRug == null) {
      totalNotRug++;
    } else if (rt.timeToRug <= 3) {
      totalFast++;
    } else {
      totalSlow++;
    }
  }
  const fastN = rugTpData.length;
  console.log(
    `n=${fastN} fast=${totalFast} (${((totalFast / fastN) * 100).toFixed(1)}%) slow=${totalSlow} (${((totalSlow / fastN) * 100).toFixed(1)}%) not_rug=${totalNotRug}`
  );

  const fastRugFields = [
    "liq_usd",
    "top_10_holder_rate",
    "creator_token_status",
    "holder_count",
    "bundler_trader_amount_rate",
    "smart_degen_count",
    "sniper_count",
    "buySell",
    "complete_cost_time",
    "nuke_ratio",
    "top5_ratio",
    "same_slot_buyers",
  ];

  for (const field of fastRugFields) {
    const buckets: Record<string, { n: number; fast: number; slow: number; notRug: number }> = {};

    for (const rt of rugTpData) {
      let value: any;
      if (field === "liq_usd") {
        value = rt.entryLiq;
      } else if (field === "buySell") {
        value = rt.entryBuySell;
      } else if (field === "nuke_ratio") {
        const clockInfo = clocks.get(rt.mint);
        if (!clockInfo) continue;
        value = clockInfo.nukeRatio;
      } else if (field === "top5_ratio") {
        const clockInfo = clocks.get(rt.mint);
        if (!clockInfo) continue;
        value = clockInfo.top5Ratio;
      } else if (field === "same_slot_buyers") {
        const clockInfo = clocks.get(rt.mint);
        if (!clockInfo) continue;
        if (clockInfo.sameSlotBuyers <= 0) continue;
        value = clockInfo.sameSlotBuyers;
      } else {
        const parsed = parseMigration(rt.rawJson);
        if (!parsed) continue;
        value = parsed[field];
      }

      if (value === undefined || value === null) continue;

      const label = bucketLabel(field, value);
      const key = `${field}:${label}`;
      if (!buckets[key]) {
        buckets[key] = { n: 0, fast: 0, slow: 0, notRug: 0 };
      }
      buckets[key].n++;

      if (rt.outcome === "tp_first" || rt.timeToRug == null) {
        buckets[key].notRug++;
      } else if (rt.timeToRug <= 3) {
        buckets[key].fast++;
      } else {
        buckets[key].slow++;
      }
    }

    for (const [key, data] of Object.entries(buckets)) {
      const fastPct = data.n > 0 ? (data.fast / data.n) * 100 : 0;
      const slowPct = data.n > 0 ? (data.slow / data.n) * 100 : 0;
      console.log(`${key} n=${data.n} fast=${data.fast} (${fastPct.toFixed(1)}%) slow=${data.slow} (${slowPct.toFixed(1)}%)`);
    }
  }

  // Nuke vs time to rug: for each nuke bucket, rug-first rate and how fast the rug hit
  console.log("\n=== Nuke vs time to rug ===");

  interface NukeBucket {
    n: number;
    tpFirst: number;
    rugFirst: number;
    rug5m: number;
    rug30m: number;
  }

  const nukeBuckets: Record<string, NukeBucket> = {
    "nuke <0.3": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "nuke 0.3-1": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "nuke >=1": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
  };

  for (const rt of rugTpData) {
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo || clockInfo.nukeRatio == null) continue;

    const nuke = clockInfo.nukeRatio;
    let bucketKey: string;
    if (nuke < 0.3) bucketKey = "nuke <0.3";
    else if (nuke < 1.0) bucketKey = "nuke 0.3-1";
    else bucketKey = "nuke >=1";

    const b = nukeBuckets[bucketKey];
    b.n++;

    if (rt.outcome === "tp_first") {
      b.tpFirst++;
    } else if (rt.outcome === "rug_first") {
      b.rugFirst++;
      const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
      if (six.entry === null) continue;
      const entryPrice = six.entry.price_usd;
      let timeToRug: number | null = null;
      for (const t of six.ticks) {
        if (t.price_usd <= entryPrice * 0.5) {
          timeToRug = (t.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
          break;
        }
      }
      if (timeToRug != null && timeToRug < 5) b.rug5m++;
      if (timeToRug != null && timeToRug < 30) b.rug30m++;
    }
  }

  for (const key of ["nuke <0.3", "nuke 0.3-1", "nuke >=1"]) {
    const b = nukeBuckets[key];
    const tpPct = b.n > 0 ? (b.tpFirst / b.n) * 100 : 0;
    const rugPct = b.n > 0 ? (b.rugFirst / b.n) * 100 : 0;
    console.log(`${key}: n=${b.n} tp=${tpPct.toFixed(1)}% rug=${rugPct.toFixed(1)}% rug<5m=${b.rug5m} rug<30m=${b.rug30m}`);
  }

  // Top5 vs time to rug
  console.log("\n=== Top5 vs time to rug ===");

  const top5Buckets: Record<string, NukeBucket> = {
    "top5 <1": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "top5 1-3": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "top5 >=3": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
  };

  for (const rt of rugTpData) {
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo || clockInfo.top5Ratio == null) continue;

    const top5 = clockInfo.top5Ratio;
    let bucketKey: string;
    if (top5 < 1) bucketKey = "top5 <1";
    else if (top5 < 3) bucketKey = "top5 1-3";
    else bucketKey = "top5 >=3";

    const b = top5Buckets[bucketKey];
    b.n++;

    if (rt.outcome === "tp_first") {
      b.tpFirst++;
    } else if (rt.outcome === "rug_first") {
      b.rugFirst++;
      const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
      if (six.entry === null) continue;
      const entryPrice = six.entry.price_usd;
      let timeToRug: number | null = null;
      for (const t of six.ticks) {
        if (t.price_usd <= entryPrice * 0.5) {
          timeToRug = (t.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
          break;
        }
      }
      if (timeToRug != null && timeToRug < 5) b.rug5m++;
      if (timeToRug != null && timeToRug < 30) b.rug30m++;
    }
  }

  for (const key of ["top5 <1", "top5 1-3", "top5 >=3"]) {
    const b = top5Buckets[key];
    const tpPct = b.n > 0 ? (b.tpFirst / b.n) * 100 : 0;
    const rugPct = b.n > 0 ? (b.rugFirst / b.n) * 100 : 0;
    console.log(`${key}: n=${b.n} tp=${tpPct.toFixed(1)}% rug=${rugPct.toFixed(1)}% rug<5m=${b.rug5m} rug<30m=${b.rug30m}`);
  }

  // Same-slot vs time to rug
  console.log("\n=== Same-slot vs time to rug ===");

  const sameSlotBuckets: Record<string, NukeBucket> = {
    "same 0": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "same 1": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "same 2-5": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
    "same >=6": { n: 0, tpFirst: 0, rugFirst: 0, rug5m: 0, rug30m: 0 },
  };

  for (const rt of rugTpData) {
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo || clockInfo.sameSlotBuyers == null || clockInfo.sameSlotBuyers <= 0) continue;

    const same = clockInfo.sameSlotBuyers;
    let bucketKey: string;
    if (same === 0) bucketKey = "same 0";
    else if (same === 1) bucketKey = "same 1";
    else if (same < 6) bucketKey = "same 2-5";
    else bucketKey = "same >=6";

    const b = sameSlotBuckets[bucketKey];
    b.n++;

    if (rt.outcome === "tp_first") {
      b.tpFirst++;
    } else if (rt.outcome === "rug_first") {
      b.rugFirst++;
      const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
      if (six.entry === null) continue;
      const entryPrice = six.entry.price_usd;
      let timeToRug: number | null = null;
      for (const t of six.ticks) {
        if (t.price_usd <= entryPrice * 0.5) {
          timeToRug = (t.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
          break;
        }
      }
      if (timeToRug != null && timeToRug < 5) b.rug5m++;
      if (timeToRug != null && timeToRug < 30) b.rug30m++;
    }
  }

  for (const key of ["same 0", "same 1", "same 2-5", "same >=6"]) {
    const b = sameSlotBuckets[key];
    const tpPct = b.n > 0 ? (b.tpFirst / b.n) * 100 : 0;
    const rugPct = b.n > 0 ? (b.rugFirst / b.n) * 100 : 0;
    console.log(`${key}: n=${b.n} tp=${tpPct.toFixed(1)}% rug=${rugPct.toFixed(1)}% rug<5m=${b.rug5m} rug<30m=${b.rug30m}`);
  }

  // Flow before the rug: buy velocity, no new high, sell acceleration
  // Measure at the rug tick for names that rug within 60s, else at entry+60s

  console.log("\n=== Buy velocity before the rug ===");
  const buyVelBuckets: Record<string, { n: number; tp: number; rug: number; rug5m: number; rug30m: number }> = {
    "buy drop": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
    "buy flat": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
    "buy up": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
  };

  for (const rt of rugTpData) {
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo) continue;
    const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) continue;

    const entry = six.entry;
    const entryPrice = entry.price_usd;

    // Determine measure tick: if rug < 60s, use last tick at or before rug
    let measureTick: Tick | null = null;
    let timeToRugMin: number | null = null;

    if (rt.outcome === "rug_first" && rt.timeToRug != null && rt.timeToRug < 1) {
      // Rug within 60s — find last tick at or before the rug tick
      const rugMs = entry.observed_at_ms + (rt.timeToRug * 60 * 1000);
      for (const t of six.ticks) {
        if (t.observed_at_ms <= rugMs) {
          measureTick = t;
        }
      }
      if (measureTick === null) measureTick = entry;
    } else {
      // Otherwise use first tick at or after entry+60s
      const sixtyMs = entry.observed_at_ms + 60 * 1000;
      for (const t of six.ticks) {
        if (t.observed_at_ms >= sixtyMs) {
          measureTick = t;
          break;
        }
      }
    }

    if (measureTick === null) continue;

    const buyDelta = measureTick.tx_5m_buys - entry.tx_5m_buys;

    // Outcome classification
    let tp = 0;
    let rug = 0;
    let rug5m = 0;
    let rug30m = 0;
    if (rt.outcome === "tp_first") {
      tp = 1;
    } else if (rt.outcome === "rug_first") {
      rug = 1;
      if (rt.timeToRug != null && rt.timeToRug < 5) rug5m = 1;
      if (rt.timeToRug != null && rt.timeToRug < 30) rug30m = 1;
    }

    let bucketKey: string;
    if (buyDelta < -5) bucketKey = "buy drop";
    else if (buyDelta <= 5) bucketKey = "buy flat";
    else bucketKey = "buy up";

    const b = buyVelBuckets[bucketKey];
    b.n++;
    b.tp += tp;
    b.rug += rug;
    b.rug5m += rug5m;
    b.rug30m += rug30m;
  }

  for (const key of ["buy drop", "buy flat", "buy up"]) {
    const b = buyVelBuckets[key];
    const tpPct = b.n > 0 ? (b.tp / b.n) * 100 : 0;
    const rugPct = b.n > 0 ? (b.rug / b.n) * 100 : 0;
    console.log(`${key}: n=${b.n} tp=${tpPct.toFixed(1)}% rug=${rugPct.toFixed(1)}% rug<5m=${b.rug5m} rug<30m=${b.rug30m}`);
  }

  console.log("\n=== No new high before the rug ===");
  interface NoHighBucket {
    n: number;
    tp: number;
    rug: number;
    rug5m: number;
    rug30m: number;
  }
  const noHighBuckets: Record<string, NoHighBucket> = {
    "gap <15s": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
    "gap 15-45s": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
    "gap >=45s": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
  };

  for (const rt of rugTpData) {
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo) continue;
    const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) continue;

    const entry = six.entry;
    const entryPrice = entry.price_usd;

    let measureTick: Tick | null = null;
    if (rt.outcome === "rug_first" && rt.timeToRug != null && rt.timeToRug < 1) {
      const rugMs = entry.observed_at_ms + (rt.timeToRug * 60 * 1000);
      for (const t of six.ticks) {
        if (t.observed_at_ms <= rugMs) {
          measureTick = t;
        }
      }
      if (measureTick === null) measureTick = entry;
    } else {
      const sixtyMs = entry.observed_at_ms + 60 * 1000;
      for (const t of six.ticks) {
        if (t.observed_at_ms >= sixtyMs) {
          measureTick = t;
          break;
        }
      }
    }

    if (measureTick === null) continue;

    // Walk from entry to measure tick, find last new high
    let lastHigh = entry.price_usd;
    let lastHighMs = entry.observed_at_ms;
    for (const t of six.ticks) {
      if (t.observed_at_ms > measureTick.observed_at_ms) break;
      if (t.price_usd > lastHigh) {
        lastHigh = t.price_usd;
        lastHighMs = t.observed_at_ms;
      }
    }

    const gapSec = (measureTick.observed_at_ms - lastHighMs) / 1000;

    let tp = 0;
    let rug = 0;
    let rug5m = 0;
    let rug30m = 0;
    if (rt.outcome === "tp_first") {
      tp = 1;
    } else if (rt.outcome === "rug_first") {
      rug = 1;
      if (rt.timeToRug != null && rt.timeToRug < 5) rug5m = 1;
      if (rt.timeToRug != null && rt.timeToRug < 30) rug30m = 1;
    }

    let bucketKey: string;
    if (gapSec < 15) bucketKey = "gap <15s";
    else if (gapSec < 45) bucketKey = "gap 15-45s";
    else bucketKey = "gap >=45s";

    const b = noHighBuckets[bucketKey];
    b.n++;
    b.tp += tp;
    b.rug += rug;
    b.rug5m += rug5m;
    b.rug30m += rug30m;
  }

  for (const key of ["gap <15s", "gap 15-45s", "gap >=45s"]) {
    const b = noHighBuckets[key];
    const tpPct = b.n > 0 ? (b.tp / b.n) * 100 : 0;
    const rugPct = b.n > 0 ? (b.rug / b.n) * 100 : 0;
    console.log(`${key}: n=${b.n} tp=${tpPct.toFixed(1)}% rug=${rugPct.toFixed(1)}% rug<5m=${b.rug5m} rug<30m=${b.rug30m}`);
  }

  console.log("\n=== Sell acceleration before the rug ===");
  const sellAccelBuckets: Record<string, NoHighBucket> = {
    "sells lead": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
    "even": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
    "buys lead": { n: 0, tp: 0, rug: 0, rug5m: 0, rug30m: 0 },
  };

  for (const rt of rugTpData) {
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo) continue;
    const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) continue;

    const entry = six.entry;
    const entryPrice = entry.price_usd;

    let measureTick: Tick | null = null;
    if (rt.outcome === "rug_first" && rt.timeToRug != null && rt.timeToRug < 1) {
      const rugMs = entry.observed_at_ms + (rt.timeToRug * 60 * 1000);
      for (const t of six.ticks) {
        if (t.observed_at_ms <= rugMs) {
          measureTick = t;
        }
      }
      if (measureTick === null) measureTick = entry;
    } else {
      const sixtyMs = entry.observed_at_ms + 60 * 1000;
      for (const t of six.ticks) {
        if (t.observed_at_ms >= sixtyMs) {
          measureTick = t;
          break;
        }
      }
    }

    if (measureTick === null) continue;

    const buyDelta = measureTick.tx_5m_buys - entry.tx_5m_buys;
    const sellDelta = measureTick.tx_5m_sells - entry.tx_5m_sells;

    let tp = 0;
    let rug = 0;
    let rug5m = 0;
    let rug30m = 0;
    if (rt.outcome === "tp_first") {
      tp = 1;
    } else if (rt.outcome === "rug_first") {
      rug = 1;
      if (rt.timeToRug != null && rt.timeToRug < 5) rug5m = 1;
      if (rt.timeToRug != null && rt.timeToRug < 30) rug30m = 1;
    }

    let bucketKey: string;
    if (sellDelta > buyDelta + 5) bucketKey = "sells lead";
    else if (Math.abs(sellDelta - buyDelta) <= 5) bucketKey = "even";
    else bucketKey = "buys lead";

    const b = sellAccelBuckets[bucketKey];
    b.n++;
    b.tp += tp;
    b.rug += rug;
    b.rug5m += rug5m;
    b.rug30m += rug30m;
  }

  for (const key of ["sells lead", "even", "buys lead"]) {
    const b = sellAccelBuckets[key];
    const tpPct = b.n > 0 ? (b.tp / b.n) * 100 : 0;
    const rugPct = b.n > 0 ? (b.rug / b.n) * 100 : 0;
    console.log(`${key}: n=${b.n} tp=${tpPct.toFixed(1)}% rug=${rugPct.toFixed(1)}% rug<5m=${b.rug5m} rug<30m=${b.rug30m}`);
  }

  // Stall vs TP: does a no-new-high exit catch rugs or cut winners?
  // Reusable analysis for a given stall gap in seconds.

  interface StallMint {
    mint: string;
    outcome: "tp_first" | "rug_first" | "neither";
    stallPrice: number;
    stallIdx: number;
    six: any;
  }

  function analyzeStallGap(gapSec: number) {
    let stallBeforeTp = 0;
    let tpBeforeStall = 0;
    let rugNoStall = 0;
    let neitherStall = 0;
    const stallMints: StallMint[] = [];

    for (const rt of rugTpData) {
      const clockInfo = clocks.get(rt.mint);
      if (!clockInfo) continue;
      const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
      if (six.entry === null || six.ticks.length === 0) continue;

      const entry = six.entry;
      const entryPrice = entry.price_usd;
      const sixHourEnd = entry.observed_at_ms + 6 * 60 * 60 * 1000;

      let runningPeak = entryPrice;
      let lastHighMs = entry.observed_at_ms;
      let stallIdx = -1;
      let stallPrice = 0;
      let tpHit = false;
      let rugHit = false;

      for (let i = 0; i < six.ticks.length; i++) {
        const t = six.ticks[i];
        if (t.observed_at_ms > sixHourEnd) break;

        if (!tpHit && t.price_usd >= entryPrice * 1.3) {
          tpHit = true;
        }
        if (!rugHit && t.price_usd <= entryPrice * 0.5) {
          rugHit = true;
        }

        if (!tpHit && !rugHit) {
          if (t.price_usd > runningPeak) {
            runningPeak = t.price_usd;
            lastHighMs = t.observed_at_ms;
          }
          const gap = (t.observed_at_ms - lastHighMs) / 1000;
          if (gap >= gapSec) {
            stallIdx = i;
            stallPrice = t.price_usd;
            break;
          }
        }

        if (tpHit || rugHit) break;
      }

      if (stallIdx >= 0 && !tpHit) {
        stallBeforeTp++;
        stallMints.push({ mint: rt.mint, outcome: rt.outcome, stallPrice, stallIdx, six });
      } else if (tpHit) {
        tpBeforeStall++;
      } else if (rugHit) {
        rugNoStall++;
      } else {
        neitherStall++;
      }
    }

    let stallRugFirst = 0;
    let stallTpFirst = 0;
    for (const s of stallMints) {
      if (s.outcome === "rug_first") stallRugFirst++;
      if (s.outcome === "tp_first") stallTpFirst++;
    }

    const stallN = stallBeforeTp + tpBeforeStall + rugNoStall + neitherStall;

    // Left-on-the-table: later peak out to entry+6h from stall price
    let medLeft = 0;
    let went30 = 0;
    let went100 = 0;
    if (stallMints.length > 0) {
      const leftPcts: number[] = [];
      for (const s of stallMints) {
        let laterPeak = s.stallPrice;
        let i = s.stallIdx + 1;
        while (i < s.six.ticks.length) {
          const t = s.six.ticks[i];
          if (t.observed_at_ms > s.six.entry.observed_at_ms + 6 * 60 * 60 * 1000) break;
          if (t.price_usd > laterPeak) laterPeak = t.price_usd;
          i++;
        }
        const left = laterPeak / s.stallPrice - 1;
        leftPcts.push(left * 100);
        if (left >= 0.3) went30++;
        if (left >= 1.0) went100++;
      }
      medLeft = median(leftPcts);
    }

    return {
      stallBeforeTp,
      tpBeforeStall,
      rugNoStall,
      neitherStall,
      stallRugFirst,
      stallTpFirst,
      stallN,
      medLeft,
      went30,
      went100,
    };
  }

  // 45s block (unchanged output)
  console.log("\n=== Stall vs TP ===");
  const stall45 = analyzeStallGap(45);
  console.log(`stall_before_tp: n=${stall45.stallBeforeTp} (${((stall45.stallBeforeTp / stall45.stallN) * 100).toFixed(1)}%)`);
  console.log(`tp_before_stall: n=${stall45.tpBeforeStall} (${((stall45.tpBeforeStall / stall45.stallN) * 100).toFixed(1)}%)`);
  console.log(`rug_no_stall: n=${stall45.rugNoStall} (${((stall45.rugNoStall / stall45.stallN) * 100).toFixed(1)}%)`);
  console.log(`neither: n=${stall45.neitherStall} (${((stall45.neitherStall / stall45.stallN) * 100).toFixed(1)}%)`);
  console.log(`stall_before_tp that were rug_first: n=${stall45.stallRugFirst} (${stall45.stallBeforeTp > 0 ? ((stall45.stallRugFirst / stall45.stallBeforeTp) * 100).toFixed(1) : "0.0"}% of stall_before_tp)`);
  console.log(`stall_before_tp that were tp_first: n=${stall45.stallTpFirst} (${stall45.stallBeforeTp > 0 ? ((stall45.stallTpFirst / stall45.stallBeforeTp) * 100).toFixed(1) : "0.0"}% of stall_before_tp)`);

  console.log("\n=== Left after the stall ===");
  console.log(`n=${stall45.stallBeforeTp} medianLeft=${stall45.medLeft.toFixed(1)}% went+30%=${stall45.stallBeforeTp > 0 ? ((stall45.went30 / stall45.stallBeforeTp) * 100).toFixed(1) : "0.0"}% went+100%=${stall45.stallBeforeTp > 0 ? ((stall45.went100 / stall45.stallBeforeTp) * 100).toFixed(1) : "0.0"}%`);

  // Stall time sweep
  console.log("\n=== Stall time sweep ===");
  for (const gap of [60, 90, 120, 180, 300]) {
    const res = analyzeStallGap(gap);
    const rugFirstPct = res.stallBeforeTp > 0 ? ((res.stallRugFirst / res.stallBeforeTp) * 100).toFixed(1) : "0.0";
    const tpFirstPct = res.stallBeforeTp > 0 ? ((res.stallTpFirst / res.stallBeforeTp) * 100).toFixed(1) : "0.0";
    const went30Pct = res.stallBeforeTp > 0 ? ((res.went30 / res.stallBeforeTp) * 100).toFixed(1) : "0.0";
    console.log(`${gap}s: stall_before_tp=${res.stallBeforeTp} rug_first=${rugFirstPct}% tp_first=${tpFirstPct}% medianLeft=${res.medLeft.toFixed(1)}% went+30%=${went30Pct}%`);
  }

  // Stall return: per-mint exit return at the stall gap, not just counts
  console.log("\n=== Stall return ===");
  function scoreStallReturn(mint: string, gapSec: number) {
    const clockInfo = clocks.get(mint);
    if (!clockInfo) return null;
    const six = cachedSix(mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) return null;

    const entryPrice = six.entry.price_usd;
    const sixHourEnd = six.entry.observed_at_ms + 6 * 60 * 60 * 1000;

    let runningPeak = entryPrice;
    let lastHighMs = six.entry.observed_at_ms;
    let tpHit = false;
    let rugHit = false;

    for (const t of six.ticks) {
      if (t.observed_at_ms > sixHourEnd) break;

      if (!tpHit && t.price_usd >= entryPrice * 1.3) {
        tpHit = true;
        break;
      }
      if (!rugHit && t.price_usd <= entryPrice * 0.5) {
        rugHit = true;
        break;
      }

      if (t.price_usd > runningPeak) {
        runningPeak = t.price_usd;
        lastHighMs = t.observed_at_ms;
      }
      const gap = (t.observed_at_ms - lastHighMs) / 1000;
      if (gap >= gapSec) {
        return t.price_usd / entryPrice - 1;
      }
    }
    return null;
  }

  for (const gap of [45, 60, 90, 120, 180, 300]) {
    const returns: number[] = [];
    for (const md of mintData) {
      const ret = scoreStallReturn(md.mint, gap);
      if (ret !== null) returns.push(ret);
    }
    if (returns.length === 0) {
      console.log(`${gap}s: n=0`);
      continue;
    }
    const med = median(returns) * 100;
    const green = (returns.filter(r => r > 0).length / returns.length) * 100;
    console.log(`${gap}s: n=${returns.length} medianReturn=${med.toFixed(1)}% green=${green.toFixed(1)}%`);
  }

  // Time to peak: where does the peak fall within the 6-hour window?
  console.log("\n=== Time to peak ===");
  const timeToPeakBuckets = {
    "<5m": { n: 0 },
    "5-15m": { n: 0 },
    "15-30m": { n: 0 },
    "30-60m": { n: 0 },
    ">=60m": { n: 0 },
  };
  const peaksWithin30m: string[] = [];

  for (const md of mintData) {
    const clockInfo = clocks.get(md.mint);
    if (!clockInfo) continue;
    const six = cachedSix(md.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.peak === 0) continue;

    const timeToPeakMin = (six.peakMs - six.entry.observed_at_ms) / 60000;

    if (timeToPeakMin < 5) {
      timeToPeakBuckets["<5m"].n++;
    } else if (timeToPeakMin < 15) {
      timeToPeakBuckets["5-15m"].n++;
    } else if (timeToPeakMin < 30) {
      timeToPeakBuckets["15-30m"].n++;
    } else if (timeToPeakMin < 60) {
      timeToPeakBuckets["30-60m"].n++;
    } else {
      timeToPeakBuckets[">=60m"].n++;
    }

    if (timeToPeakMin < 30) {
      peaksWithin30m.push(md.mint);
    }
  }

  const peakN = Object.values(timeToPeakBuckets).reduce((s, b) => s + b.n, 0);

  for (const key of ["<5m", "5-15m", "15-30m", "30-60m", ">=60m"]) {
    const pct = peakN > 0 ? (timeToPeakBuckets[key].n / peakN) * 100 : 0;
    console.log(`${key}: n=${timeToPeakBuckets[key].n} (${pct.toFixed(1)}%)`);
  }

  // Cross: stall return on names that peak inside 30 minutes
  console.log("\n=== Stall return on peaks inside 30m ===");
  for (const gap of [45, 90, 180]) {
    const returns: number[] = [];
    for (const mint of peaksWithin30m) {
      const ret = scoreStallReturn(mint, gap);
      if (ret !== null) returns.push(ret);
    }
    if (returns.length === 0) {
      console.log(`${gap}s: n=0`);
      continue;
    }
    const med = median(returns) * 100;
    const green = (returns.filter(r => r > 0).length / returns.length) * 100;
    console.log(`${gap}s: n=${returns.length} medianReturn=${med.toFixed(1)}% green=${green.toFixed(1)}%`);
  }

  // Stall or TP vs 60s clock
  console.log("\n=== Stall or TP vs 60s clock ===");
  function scoreStrategyAndClock(mint: string, gapSec: number) {
    const clockInfo = clocks.get(mint);
    if (!clockInfo) return null;
    const six = cachedSix(mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) return null;

    const entryPrice = six.entry.price_usd;
    const entryMs = six.entry.observed_at_ms;
    const sixHourEnd = entryMs + 6 * 60 * 60 * 1000;
    const clockMs = entryMs + 60 * 1000;

    // Find 60s clock exit price (last tick at or before entry+60s)
    let clockPrice: number | null = null;
    for (let i = six.ticks.length - 1; i >= 0; i--) {
      if (six.ticks[i].observed_at_ms <= clockMs) {
        clockPrice = six.ticks[i].price_usd;
        break;
      }
    }
    if (clockPrice === null) return null; // no tick by 60s

    // Walk ticks: tp exit first, then stall exit, then 6h price
    let runningPeak = entryPrice;
    let lastHighMs = entryMs;
    let strategyReturn: number | null = null;
    let lastTickPrice = entryPrice;

    for (const t of six.ticks) {
      if (t.observed_at_ms > sixHourEnd) break;
      lastTickPrice = t.price_usd;

      // TP exit at +30%
      if (t.price_usd >= entryPrice * 1.30) {
        strategyReturn = 0.30;
        break;
      }

      if (t.price_usd > runningPeak) {
        runningPeak = t.price_usd;
        lastHighMs = t.observed_at_ms;
      }

      // Stall exit
      const gap = (t.observed_at_ms - lastHighMs) / 1000;
      if (gap >= gapSec) {
        strategyReturn = t.price_usd / entryPrice - 1;
        break;
      }
    }

    if (strategyReturn === null) {
      strategyReturn = lastTickPrice / entryPrice - 1;
    }

    return { strategy: strategyReturn, clock: clockPrice / entryPrice - 1 };
  }

  for (const gap of [45, 90, 180]) {
    const returns: number[] = [];
    for (const md of mintData) {
      const res = scoreStrategyAndClock(md.mint, gap);
      if (res !== null) returns.push(res.strategy);
    }
    if (returns.length === 0) {
      console.log(`${gap}s stall+tp: n=0`);
      continue;
    }
    const med = median(returns) * 100;
    const green = (returns.filter(r => r > 0).length / returns.length) * 100;
    console.log(`${gap}s stall+tp: n=${returns.length} median=${med.toFixed(1)}% green=${green.toFixed(1)}%`);
  }

  // Clock line (same for all gaps)
  const clockReturns: number[] = [];
  for (const md of mintData) {
    const res = scoreStrategyAndClock(md.mint, 45);
    if (res !== null) clockReturns.push(res.clock);
  }
  if (clockReturns.length > 0) {
    const med = median(clockReturns) * 100;
    const green = (clockReturns.filter(r => r > 0).length / clockReturns.length) * 100;
    console.log(`60s clock: n=${clockReturns.length} median=${med.toFixed(1)}% green=${green.toFixed(1)}%`);
  } else {
    console.log("60s clock: n=0");
  }

  // Rugs caught
  console.log("\n=== Rugs caught ===");
  const rugFirstMints: string[] = [];
  for (const rt of rugTpData) {
    if (rt.outcome === "rug_first") {
      rugFirstMints.push(rt.mint);
    }
  }

  let stallCaught = 0;
  let stallInside60s = 0;
  let clockCaught = 0;
  let totalStallExits = 0;

  for (const mint of rugFirstMints) {
    const clockInfo = clocks.get(mint);
    if (!clockInfo) continue;
    const six = cachedSix(mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null || six.ticks.length === 0) continue;

    const entryPrice = six.entry.price_usd;
    const entryMs = six.entry.observed_at_ms;
    const clockMs = entryMs + 60 * 1000;

    // Find the rug tick
    let rugTick: Tick | null = null;
    for (const t of six.ticks) {
      if (t.price_usd <= entryPrice * 0.5) {
        rugTick = t;
        break;
      }
    }
    if (rugTick === null) continue;

    // Clock exits before the rug? (rug tick after entry+60s)
    if (rugTick.observed_at_ms > clockMs) {
      clockCaught++;
    }

    // 45s stall exits before the rug tick?
    let runningPeak = entryPrice;
    let lastHighMs = entryMs;
    let stallBeforeRug = false;
    let stallMs = 0;
    for (const t of six.ticks) {
      if (t.observed_at_ms > rugTick.observed_at_ms) break;
      if (t.price_usd > runningPeak) {
        runningPeak = t.price_usd;
        lastHighMs = t.observed_at_ms;
      }
      const gap = (t.observed_at_ms - lastHighMs) / 1000;
      if (gap >= 45) {
        stallBeforeRug = true;
        stallMs = t.observed_at_ms;
        totalStallExits++;
        break;
      }
    }
    if (stallBeforeRug) {
      stallCaught++;
      if (stallMs <= clockMs) {
        stallInside60s++;
      }
    }
  }

  const rugFirstN = rugFirstMints.length;
  console.log(`45s stall caught: n=${stallCaught} of ${rugFirstN} rug_first (${rugFirstN > 0 ? ((stallCaught / rugFirstN) * 100).toFixed(1) : "0.0"}%)`);
  console.log(`60s clock caught: n=${clockCaught} of ${rugFirstN} rug_first (${rugFirstN > 0 ? ((clockCaught / rugFirstN) * 100).toFixed(1) : "0.0"}%)`);
  console.log(`45s stalls inside 60s: n=${stallInside60s} of ${totalStallExits} stall exits (${totalStallExits > 0 ? ((stallInside60s / totalStallExits) * 100).toFixed(1) : "0.0"}%)`);

  // Clock length sweep
  console.log("\n=== Clock length sweep ===");
  const clockLengths = [60, 120, 180, 300];
  for (const clockSec of clockLengths) {
    const clockMsOffset = clockSec * 1000;
    const sweepReturns: number[] = [];
    let sweepCaught = 0;
    let sweepRugFirstN = 0;

    for (const md of mintData) {
      const clockInfo = clocks.get(md.mint);
      if (!clockInfo) continue;
      const six = cachedSix(md.mint, clockInfo.clockMs, clockInfo.pairAddress);
      if (six.entry === null || six.ticks.length === 0) continue;

      const entryPrice = six.entry.price_usd;
      const clockMs = six.entry.observed_at_ms + clockMsOffset;

      // Find last tick at or before clock exit
      let exitTick: Tick | null = null;
      for (let i = six.ticks.length - 1; i >= 0; i--) {
        if (six.ticks[i].observed_at_ms <= clockMs) {
          exitTick = six.ticks[i];
          break;
        }
      }
      if (exitTick === null) continue; // no tick by clock exit

      const ret = exitTick.price_usd / entryPrice - 1;
      sweepReturns.push(ret);

      // Rug caught if rug tick is after clock exit
      const rt = rugTpData.find(r => r.mint === md.mint);
      if (rt && rt.outcome === "rug_first") {
        sweepRugFirstN++;
        // Find rug tick
        let rugTick: Tick | null = null;
        for (const t of six.ticks) {
          if (t.price_usd <= entryPrice * 0.5) {
            rugTick = t;
            break;
          }
        }
        if (rugTick !== null && rugTick.observed_at_ms > clockMs) {
          sweepCaught++;
        }
      }
    }

    if (sweepReturns.length === 0) {
      console.log(`${clockSec}s: n=0`);
      continue;
    }

    const med = median(sweepReturns) * 100;
    const green = (sweepReturns.filter(r => r > 0).length / sweepReturns.length) * 100;
    const rugsPct = sweepRugFirstN > 0 ? ((sweepCaught / sweepRugFirstN) * 100).toFixed(1) : "0.0";
    console.log(`${clockSec}s: n=${sweepReturns.length} median=${med.toFixed(1)}% green=${green.toFixed(1)}% rugsCaught=${sweepCaught} of ${sweepRugFirstN} (${rugsPct}%)`);
  }

  // Sample of high-liquidity rug-first names
  console.log("\n=== Fat book rug sample (>=100k, rug_first) ===");
  let fatCount = 0;
  for (const rt of rugTpData) {
    if (rt.outcome !== "rug_first") continue;
    if (rt.entryLiq == null || rt.entryLiq < 100000) continue;
    if (fatCount >= 8) break;
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo) continue;
    const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null) continue;
    const entryPrice = six.entry.price_usd;
    let minPrice = entryPrice;
    let maxPrice = entryPrice;
    let timeToRug: number | null = null;
    for (const t of six.ticks) {
      if (t.price_usd < minPrice) minPrice = t.price_usd;
      if (t.price_usd > maxPrice) maxPrice = t.price_usd;
      if (timeToRug === null && t.price_usd <= entryPrice * 0.5) {
        timeToRug = (t.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
      }
    }
    console.log(`FAT mint=${rt.mint.slice(0, 8)}.. liq=${Math.round(rt.entryLiq).toLocaleString()} entry=${entryPrice.toFixed(6)} min=${minPrice.toFixed(6)} max=${maxPrice.toFixed(6)} rugMin=${timeToRug != null ? timeToRug.toFixed(1) : "-"}`);
    fatCount++;
  }
  console.log(`fat sample shown=${fatCount}`);

  // Sample of low-liquidity tp-first names
  console.log("\n=== Thin book tp sample (<25k, tp_first) ===");
  let thinCount = 0;
  for (const rt of rugTpData) {
    if (rt.outcome !== "tp_first") continue;
    if (rt.entryLiq == null || rt.entryLiq >= 25000) continue;
    if (thinCount >= 8) break;
    const clockInfo = clocks.get(rt.mint);
    if (!clockInfo) continue;
    const six = cachedSix(rt.mint, clockInfo.clockMs, clockInfo.pairAddress);
    if (six.entry === null) continue;
    const entryPrice = six.entry.price_usd;
    let minPrice = entryPrice;
    let maxPrice = entryPrice;
    for (const t of six.ticks) {
      if (t.price_usd < minPrice) minPrice = t.price_usd;
      if (t.price_usd > maxPrice) maxPrice = t.price_usd;
    }
    console.log(`THIN mint=${rt.mint.slice(0, 8)}.. liq=${Math.round(rt.entryLiq).toLocaleString()} entry=${entryPrice.toFixed(6)} min=${minPrice.toFixed(6)} max=${maxPrice.toFixed(6)}`);
    thinCount++;
  }
  console.log(`thin sample shown=${thinCount}`);

  // Pool drop threshold sweep: which drop % exits rugs sooner without cutting winners
  console.log("\n=== Pool drop threshold ===");
  const thresholds = [20, 30, 40, 50];
  for (const pct of thresholds) {
    const exitPct = pct / 100;
    const returns: number[] = [];
    let fastRugs = 0;
    let recovered = 0;

    for (const md of mintData) {
      const clockInfo = clocks.get(md.mint);
      if (!clockInfo) continue;
      const six = cachedSix(md.mint, clockInfo.clockMs, clockInfo.pairAddress);
      if (six.entry === null || six.ticks.length === 0) continue;

      const entryPrice = six.entry.price_usd;
      const entryLiqQuote = six.entry.liq_quote;
      if (entryLiqQuote <= 0) continue;

      let dropExitTick: Tick | null = null;
      let dropExitIdx = -1;

      for (let i = 0; i < six.ticks.length; i++) {
        const t = six.ticks[i];
        // Exit at +30% means we never take the drop exit
        if (t.price_usd >= entryPrice * 1.30) break;
        if (t.liq_quote > 0) {
          const drop = 1 - (t.liq_quote / entryLiqQuote);
          if (drop >= exitPct) {
            dropExitTick = t;
            dropExitIdx = i;
            break;
          }
        }
      }

      if (dropExitTick === null) continue;

      const exitReturn = dropExitTick.price_usd / entryPrice - 1;
      returns.push(exitReturn);

      // Fast rug: -50% inside 3 minutes of entry
      for (const t of six.ticks) {
        if (t.price_usd <= entryPrice * 0.5) {
          const timeToRug = (t.observed_at_ms - six.entry.observed_at_ms) / (60 * 1000);
          if (timeToRug <= 3) {
            fastRugs++;
          }
          break;
        }
      }

      // Recovered: went on to hit +30% after the exit tick
      for (let i = dropExitIdx + 1; i < six.ticks.length; i++) {
        if (six.ticks[i].price_usd >= entryPrice * 1.30) {
          recovered++;
          break;
        }
      }
    }

    if (returns.length === 0) {
      console.log(`${pct}%: n=0`);
      continue;
    }
    const med = median(returns) * 100;
    const fastPct = (fastRugs / returns.length) * 100;
    const recPct = (recovered / returns.length) * 100;
    console.log(`${pct}%: n=${returns.length} medianReturn=${med.toFixed(1)}% fastRug=${fastPct.toFixed(1)}% recovered=${recPct.toFixed(1)}%`);
  }

}

// 38A: guard the analysis runner. `main()` ran unconditionally at module
// scope, so ANY import of this file (backtest.ts -> backtest-worker.ts, and
// now the 38a fixtures driving runBacktest) executed ~185s of tape analysis
// at import time and polluted stdout before the JSON result. Direct
// execution (`bun src/tape/migrationGrid.ts`) still runs the analysis —
// import.meta.main is true only for the entrypoint. Imports stay pure.
if (import.meta.main) main();
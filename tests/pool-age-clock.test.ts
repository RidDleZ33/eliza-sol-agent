// Phase 37A-3: pool_age clock fixtures (architect-review defect closure).
// 37a-2's poolCreatedAtMsFromItem had a unit bug (threshold was year-2000 in
// SECONDS vs a ms comment) AND the wrong clock (payload created_timestamp is
// the TOKEN clock: token-vs-pool gap n=900 median 6.4min, p90 31.6h).
//
// 37a-3 fix, locked by these fixtures: pool_created_at_ms := completeMs
// (item.complete_timestamp * 1000) on BOTH the poll facts path and the
// PendingItem/recheckPending path. complete_timestamp == tape
// pair_created_at_ms (n=400, median gap 0.0s) -> live==replay parity by
// construction.
//
// Anti-drift rule (DEV-PROCESS v1.2): wiring ships MAPPER-level fixtures —
// these tests drive the shipped poll()/recheckPending() code with a synthetic
// GMGN item and a fetch stub, then assert on the CandidateFacts the shipped
// maybeBuy forwards to evaluateCandidate. The operator DB is read-only here:
// every write-path collaborator (watchlist insert, position/trade queries,
// executeBuy, recipe evaluation) is stubbed at the service-object level.

import { describe, test, expect, afterAll } from "bun:test";
import { MigrationEdgeWatcher } from "../src/services/ingestion/MigrationEdgeWatcher.ts";
import { watchlistService } from "../src/services/WatchlistService.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";
import { recipesEvaluator, type CandidateFacts } from "../src/services/RecipesEvaluator.ts";
import { evalGatePredicates, LEGACY_HANDLED } from "../src/recipes/predicates.ts";

// Synthetic GMGN trenches item. complete_timestamp is seconds (payload
// convention, measured 10-digit values in the 37a-1 census). created_timestamp
// is a DECOY token clock 1h earlier: if the mapping ever drifts back to the
// token clock or keeps the deleted sec/ms heuristic, the exact-equality
// assertions below fail.
const COMPLETE_TS_SEC = Math.floor(Date.now() / 1000) - 290; // fresh: < 300s cool-off
const ITEM = {
  address: "POOLAGEFIXTEST11111111111111111111111111111",
  symbol: "AGEFIX",
  complete_timestamp: COMPLETE_TS_SEC,
  created_timestamp: COMPLETE_TS_SEC - 3600, // token clock decoy
  liquidity: 50000,
  holder_count: 600,
  top_10_holder_rate: 0.12,
  creator_token_status: "sold_out",
};

// ---- collaborator stubs (restore below; operator DB never written) ----

const realAdd = watchlistService.addDiscoveredToken;
const realHasPosition = watchlistService.hasPosition;
const realMostRecent = watchlistService.getMostRecentTradeForMint;
const realBuy = tradeExecutionService.executeBuy;
const realIsMatching = recipesEvaluator.isMatching;
const realCount = recipesEvaluator.getEnabledCount;
const realEvaluate = recipesEvaluator.evaluateCandidate;
const realFetch = globalThis.fetch;

let candidates: CandidateFacts[] = [];
let matching = false;

watchlistService.addDiscoveredToken = async () => true;
watchlistService.hasPosition = async () => false;
watchlistService.getMostRecentTradeForMint = () => null;
tradeExecutionService.executeBuy = async () => ({ success: true });
recipesEvaluator.isMatching = () => matching;
recipesEvaluator.getEnabledCount = () => (matching ? 1 : 0);
recipesEvaluator.evaluateCandidate = (facts: CandidateFacts) => {
  candidates.push(facts);
  return [{ recipeId: "age-fix-test", pass: true, reasons: [] }];
};

function stubFetch(list: any[]) {
  globalThis.fetch = (async () => ({
    status: 200,
    ok: true,
    json: async () => ({ data: { completed: list } }),
  })) as any;
}

afterAll(() => {
  watchlistService.addDiscoveredToken = realAdd;
  watchlistService.hasPosition = realHasPosition;
  watchlistService.getMostRecentTradeForMint = realMostRecent;
  tradeExecutionService.executeBuy = realBuy;
  recipesEvaluator.isMatching = realIsMatching;
  recipesEvaluator.getEnabledCount = realCount;
  recipesEvaluator.evaluateCandidate = realEvaluate;
  globalThis.fetch = realFetch;
});

async function poll(w: MigrationEdgeWatcher) {
  await (w as any).poll();
}

const COMPLETE_MS = COMPLETE_TS_SEC * 1000;

describe("37a-3 watcher pool clock := completeMs (shipped mapper fixtures)", () => {
  test("poll path: facts.pool_created_at_ms == complete_timestamp * 1000 exactly", async () => {
    matching = true;
    candidates = [];
    stubFetch([ITEM]);
    const w = new MigrationEdgeWatcher();
    await poll(w);

    // maybeBuy must have run and forwarded exactly one candidate.
    expect(candidates.length).toBe(1);
    const f = candidates[0];

    // The mapper fix itself: migration clock scaled to ms. NOT the token
    // clock (created_timestamp, -1h here), NOT the un-scaled seconds value
    // (the 37a-2 unit bug produced ~1.79e9, i.e. Jan 1970).
    expect(f.pool_created_at_ms).toBe(COMPLETE_MS);
    expect(f.pool_created_at_ms! % 1000).toBe(0);
    expect(f.pool_created_at_ms! / 1000).toBe(COMPLETE_TS_SEC);
    // Source clock parity: same completeMs on both fields.
    expect(f.source_clock_ms).toBe(COMPLETE_MS);
  });

  test("derived pool_age_sec (predicates.resolveField) == elapsed seconds at eval time", () => {
    // Runs after the poll-path test in declaration order; `candidates[0]`
    // is that poll's forwarded facts.
    expect(candidates.length).toBe(1);
    const f = candidates[0] as unknown as Record<string, unknown>;

    const t0 = Date.now();
    const floorSec = (t0 - COMPLETE_MS) / 1000; // elapsed at capture, ~290

    // Upper-bound direction: age must be RECENT. A gte gate at floor+120
    // must FAIL — under the 37a-2 bug (un-scaled seconds -> age ~1.8e9 sec,
    // 57 years) it would pass.
    const recent = evalGatePredicates(f, [
      { field: "pool_age_sec", op: "gte", value: floorSec + 120 },
    ], { skip: LEGACY_HANDLED });
    expect(recent.pass).toBe(false);

    const ageGate = evalGatePredicates(f, [
      { field: "pool_age_sec", op: "lte", value: (Date.now() - COMPLETE_MS) / 1000 + 5 },
    ], { skip: LEGACY_HANDLED });
    expect(ageGate.pass).toBe(true);

    // Regression guard for the unit bug: an un-scaled seconds clock would
    // derive age ~1.8e9 sec (57 years) and fail a 1-day ceiling.
    const dayGate = evalGatePredicates(f, [
      { field: "pool_age_sec", op: "lte", value: 86_400 },
    ], { skip: LEGACY_HANDLED });
    expect(dayGate.pass).toBe(true);
  });

  test("recheckPending path: pending item re-emits with pool_created_at_ms == completeMs", async () => {
    // Poll 1: recipes OFF -> legacy cool-off -> item parks in pending.
    matching = false;
    candidates = [];
    stubFetch([ITEM]);
    const w = new MigrationEdgeWatcher();
    await poll(w);
    expect(candidates.length).toBe(0); // cool-off: no emit, pending only

    // Poll 2: recipes ON + clock advanced past the 300s cool-off ->
    // recheckPending builds facts from the stored completeTimestamp.
    matching = true;
    stubFetch([]);
    const realNow = Date.now;
    Date.now = () => realNow() + 60_000; // 290s + 60s = 350s >= 300s
    try {
      await poll(w);
    } finally {
      Date.now = realNow;
    }

    expect(candidates.length).toBe(1);
    const f = candidates[0];
    expect(f.pool_created_at_ms).toBe(COMPLETE_MS);
    expect(f.mint).toBe(ITEM.address);
    expect(f.source_clock_ms).toBe(COMPLETE_MS);
  });

  test("pool_age lte gate: passes fresh mapped facts, fails stale mapped facts", () => {
    // Fresh: migration happened 5 min ago. Stale: 2 days ago. Both mapped
    // exactly as the watcher maps them (complete_timestamp seconds * 1000).
    const freshMs = Date.now() - 5 * 60_000;
    const staleMs = Date.now() - 2 * 86_400_000;
    const gate = [{ field: "pool_age_sec", op: "lte", value: 3600 }];

    const fresh = evalGatePredicates(
      { pool_created_at_ms: Math.floor(freshMs / 1000) * 1000 },
      gate,
      { skip: LEGACY_HANDLED }
    );
    expect(fresh.pass).toBe(true);

    const stale = evalGatePredicates(
      { pool_created_at_ms: Math.floor(staleMs / 1000) * 1000 },
      gate,
      { skip: LEGACY_HANDLED }
    );
    expect(stale.pass).toBe(false);
    expect(stale.reasons[0]).toMatch(/^pool_age_sec:/);
  });
});

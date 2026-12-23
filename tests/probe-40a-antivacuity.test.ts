// 40a behavioral probe — RED must FAIL at d1899c0 (39f last-green src) and
// PASS on the phase tree. Throwaway-first design (39d-3 precedent): committed
// so the architect review can re-run it in a worktree; harmless in-suite.
//
// DB discipline: every watchlist-surface test drives a FRESH ?probe instance
// bound to a TEMP db (WATCHLIST_DB_PATH + query-tag re-import, the
// plan-pipeline-40a fixture pattern). The live singleton is NEVER written —
// the running daemon would race these rows (fixture-found this session:
// the daemon drained a probe row to GAMMA_REJECTED mid-test).
import { describe, expect, test, mock, afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

// ---------------------------------------------------------------------------
// RED8: plan host absent (pure modules)
// ---------------------------------------------------------------------------
import { compileRecipe } from "../src/recipes/compile.ts";
import { hydrateCompiled } from "../src/recipes/db.ts";

const base = { version: 1 as const, name: "p", sources: ["mig_edge"], gates: [], exits: {} };

describe("RED8 plan host absent", () => {
  test("compileRecipe ships a plan", () => {
    expect((compileRecipe(base as any) as any).plan).toBeDefined();
  });
  test("hydrateCompiled defaults the plan on old blobs", () => {
    const h = hydrateCompiled({ id: "recipe:x", name: "x", recipe_json: JSON.stringify(base), compiled_json: JSON.stringify({ filter: {}, exits: {}, requiredFields: [], predicates: [] }) });
    expect((h as any).plan).toBeDefined();
  });
});

// ---------------------------------------------------------------------------
// RED1/RED2/RED6/RED7: shipped watchlist service on a TEMP db
// ---------------------------------------------------------------------------
const dir = mkdtempSync(join(tmpdir(), "40a-probe-"));
process.env.WATCHLIST_DB_PATH = join(dir, "watchlist.db");
const wl = await import(`../src/services/WatchlistService.ts?probe`);

describe("RED1/RED2/RED7 watchlist service posture", () => {
  test("fresh schema has plan_json", () => {
    const cols = (wl.watchlistService.getDb().prepare("PRAGMA table_info(watched_tokens)").all() as any[]).map((c) => c.name);
    expect(cols).toContain("plan_json");
  });
  test("entry door = PENDING_EVAL", async () => {
    await wl.watchlistService.addDiscoveredToken("PROBE111111111111111111111111111111", "PR", 0, "probe");
    const row = wl.watchlistService.getDb().prepare("SELECT status FROM watched_tokens WHERE mint_address=?").get("PROBE111111111111111111111111111111") as any;
    expect(row.status).toBe("PENDING_EVAL");
  });
  test("setCandidatePlan exists and freezes", async () => {
    expect(typeof (wl.watchlistService as any).setCandidatePlan).toBe("function");
    await (wl.watchlistService as any).setCandidatePlan("PROBE111111111111111111111111111111", { strategy_id: "recipe:p", beta: false, alpha: false });
    const row = wl.watchlistService.getDb().prepare("SELECT plan_json FROM watched_tokens WHERE mint_address=?").get("PROBE111111111111111111111111111111") as any;
    expect(row.plan_json).toContain("recipe:p");
  });
  test("pipeline block names pending_eval", async () => {
    const m = await wl.watchlistService.getDashboardMetrics();
    expect((m.pipeline as any).pending_eval).toBeDefined();
  });
});

describe("RED6 queue vocabularies", () => {
  test("beta queue accepts PENDING_EVAL rows", async () => {
    wl.watchlistService.getDb().prepare(
      `INSERT INTO watched_tokens (mint_address, symbol, status, plan_json, next_eval_at) VALUES (?, 'Q', 'PENDING_EVAL', ?, '2020-01-01 00:00:00')`
    ).run("PROBEQ111111111111111111111111111111", JSON.stringify({ beta: true, alpha: false }));
    const ids = (await wl.watchlistService.getTokensForBetaEvaluation()).map((r: any) => r.mint_address);
    expect(ids).toContain("PROBEQ111111111111111111111111111111");
  });
  test("gamma admits a both-off plan row immediately", async () => {
    // PROBE1 carries beta=false alpha=false (setCandidatePlan above) ->
    // immediate gamma admission, no scorer ever ran.
    const ids = (await wl.watchlistService.getTokensForGammaConsensus()).map((r: any) => r.mint_address);
    expect(ids).toContain("PROBE111111111111111111111111111111");
  });
});

afterAll(() => {
  try { wl.watchlistService.close?.(); } catch {}
  delete process.env.WATCHLIST_DB_PATH;
  rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// RED4/RED5: gamma + watcher on stubbed seams (live singleton, zero writes)
// ---------------------------------------------------------------------------
import { watchlistService } from "../src/services/WatchlistService.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";
import { priceActionService } from "../src/services/PriceActionService.ts";

const decisionWrites: any[] = [];
mock.module("../src/tape/decisions.ts", () => ({
  writeDecision: (r: any) => decisionWrites.push(r),
}));
const g = await import("../src/evaluators/GammaConsensusEvaluator.ts");
const { MigrationEdgeWatcher } = await import("../src/services/ingestion/MigrationEdgeWatcher.ts");
const { recipesEvaluator } = await import("../src/services/RecipesEvaluator.ts");

const realSeams = {
  getCandidates: watchlistService.getTokensForGammaConsensus,
  hasPosition: watchlistService.hasPosition,
  mostRecent: watchlistService.getMostRecentTradeForMint,
  updateTokenStatus: watchlistService.updateTokenStatus,
  saveGammaSnapshot: watchlistService.saveGammaSnapshot,
  logTradeJournal: watchlistService.logTradeJournal,
  deferToken: watchlistService.deferToken,
  setCandidatePlan: (watchlistService as any).setCandidatePlan,
  addDiscoveredToken: watchlistService.addDiscoveredToken,
  executeBuy: tradeExecutionService.executeBuy,
  getPAMetrics: priceActionService.getPAMetrics,
  get24hHV: (priceActionService as any).get24hHV,
  isMatching: recipesEvaluator.isMatching,
  getEnabledCount: recipesEvaluator.getEnabledCount,
  evaluateCandidate: recipesEvaluator.evaluateCandidate,
};
afterAll(() => {
  Object.assign(watchlistService, {
    getTokensForGammaConsensus: realSeams.getCandidates,
    hasPosition: realSeams.hasPosition,
    getMostRecentTradeForMint: realSeams.mostRecent,
    updateTokenStatus: realSeams.updateTokenStatus,
    saveGammaSnapshot: realSeams.saveGammaSnapshot,
    logTradeJournal: realSeams.logTradeJournal,
    deferToken: realSeams.deferToken,
    setCandidatePlan: realSeams.setCandidatePlan,
    addDiscoveredToken: realSeams.addDiscoveredToken,
  });
  tradeExecutionService.executeBuy = realSeams.executeBuy;
  priceActionService.getPAMetrics = realSeams.getPAMetrics;
  (priceActionService as any).get24hHV = realSeams.get24hHV;
  recipesEvaluator.isMatching = realSeams.isMatching;
  recipesEvaluator.getEnabledCount = realSeams.getEnabledCount;
  recipesEvaluator.evaluateCandidate = realSeams.evaluateCandidate;
  mock.restore();
});

describe("RED4 gamma consumes the plan", () => {
  test("alpha-null renormalized conviction BUYs with the plan strategy", async () => {
    decisionWrites.length = 0;
    let buy: any[] | null = null;
    watchlistService.getTokensForGammaConsensus = async () => [{
      mint_address: "GPROBE111111111111111111111111111111", symbol: "GP",
      plan_json: JSON.stringify({ strategy_id: "recipe:gp", beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 }),
      beta_security_score: 0.9, beta_confidence: 0.9,
      beta_mint_disabled: 1, beta_freeze_disabled: 1, added_at: new Date().toISOString(),
    }];
    watchlistService.hasPosition = async () => false;
    watchlistService.updateTokenStatus = async () => {};
    watchlistService.saveGammaSnapshot = async () => {};
    watchlistService.logTradeJournal = async () => {};
    watchlistService.deferToken = async () => {};
    priceActionService.getPAMetrics = async () => null;
    (priceActionService as any).get24hHV = async () => null;
    tradeExecutionService.executeBuy = async (...a: any[]) => { buy = a; return { success: true }; };
    await g.evaluateGammaConsensus({ logger: { info: () => {}, warn: () => {}, error: () => {} } });
    expect(buy).not.toBeNull(); // pre-fix: phantom 0.558 -> DEFER, no buy
    expect((buy as any[])[5]).toBe("recipe:gp"); // pre-fix: committee anchor
    expect(decisionWrites[0].strategy_id).toBe("recipe:gp");
  });
});

describe("RED5 watcher feeds instead of buying", () => {
  test("match path -> setCandidatePlan, zero executeBuy", async () => {
    let buys = 0;
    let fed: any = null;
    watchlistService.addDiscoveredToken = async () => true; // no live-db writes
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    (watchlistService as any).setCandidatePlan = async (m: string, p: any) => { fed = { m, p }; };
    tradeExecutionService.executeBuy = async () => { buys++; return { success: true }; };
    recipesEvaluator.isMatching = () => true;
    recipesEvaluator.getEnabledCount = () => 1;
    recipesEvaluator.evaluateCandidate = () => [{ recipeId: "recipe:m", pass: true, reasons: [], plan: { strategy_id: "recipe:m", beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 } }];
    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy("WMINT111111111111111111111111111111", "WM", { mint: "WMINT111111111111111111111111111111", liq_usd: 50000 });
    expect(buys).toBe(0); // pre-fix: 1 buy (Path B alive)
    expect(fed).not.toBeNull(); // pre-fix: no feed (method absent, never called)
  });
});

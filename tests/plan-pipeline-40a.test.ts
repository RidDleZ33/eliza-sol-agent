// Phase 40A fixture — "one entry door": EvaluationPlan + plan-driven pipeline.
//
// What it pins (each test names its shipped surface):
//  1. compilePlan / zod plan block: defaults materialized at compile time =
//     EXACTLY the pre-40a committee behavior (beta on, alpha off, weights
//     0.45/0.55, threshold 0.72) — boot identity.
//  2. hydrateCompiled: pre-40a blobs (no plan key) recover the plan from the
//     stored recipe_json; an unparsable blob still yields a plan keyed to the
//     ROW ID (38a attribution invariant survives corrupt data).
//  3. upsertRecipe -> loadEnabledRecipes round-trip: plan persists in
//     compiled_json (host = the blob, NOT a SQL column — 40a open record).
//  4. WatchlistService against a TEMP db (WATCHLIST_DB_PATH, 38b precedent):
//     the shipped initializeSchema migration adds plan_json; addDiscoveredToken
//     inserts PENDING_EVAL (the new door); the three queue selectors implement
//     the beta-first order, the per-ingredient skips, and the gamma admission
//     truth table (BETA_FAILED terminal, ALPHA_FAILED not, plan-less rows
//     keep the legacy committee flow, beta runs once per row).
//  5. Gamma consumes the frozen plan: renormalized conviction (no `?? 0.5`
//     phantom — the measured live class), ingredient-owned vetoes, threshold
//     from the plan with the 2/3 DEFER floor, BUY carries the plan's
//     strategy_id + size_sol, and the NO-PLAN fallback is bit-identical to
//     the locked 0.45/0.55 formula (the 38a anchor).
//
// Anti-vacuity division (DEV-PROCESS v1.2): this file is import-RED at the
// pre-fix tree (compilePlan/PLAN_DEFAULTS/resolvePlan/COMMITTEE_FALLBACK_PLAN
// do not exist) AND behaviorally RED where the shipped pipeline moved
// (PENDING_EVAL insert, plan_json column, renormalized conviction). The
// queue selectors are driven over a truth table whose expected membership
// was pre-derived in the 40a opening record.

import { describe, expect, test, afterAll, mock } from "bun:test";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import Database from "bun:sqlite";

// ---------------------------------------------------------------------------
// (1)+(2) compile-time plan + hydration
// ---------------------------------------------------------------------------
import {
  compileRecipe,
  compilePlan,
  PLAN_DEFAULTS,
  type EvaluationPlan,
} from "../src/recipes/compile.ts";
import { RecipeSchema } from "../src/recipes/schema.ts";
import { hydrateCompiled } from "../src/recipes/db.ts";

const base = (over: any = {}) => ({
  version: 1 as const,
  name: "plan-test",
  sources: ["mig_edge"],
  gates: [],
  exits: {},
  ...over,
});

describe("40a plan compile: defaults = pre-40a committee behavior", () => {
  test("absent plan -> beta ON, alpha OFF, weights .45/.55, th .72, strategy id", () => {
    const c = compileRecipe(base() as any);
    expect(c.plan.beta).toBe(true);
    expect(c.plan.alpha).toBe(false);
    expect(c.plan.weights.alpha).toBe(0.45);
    expect(c.plan.weights.beta).toBe(0.55);
    expect(c.plan.buy_threshold).toBe(0.72);
    expect(c.plan.strategy_id).toBe("recipe:plan-test");
    expect(c.plan.size_sol).toBeUndefined();
    // The exported defaults are the same numbers (fixtures pin the constants,
    // not just the values).
    expect(PLAN_DEFAULTS.beta).toBe(true);
    expect(PLAN_DEFAULTS.alpha).toBe(false);
  });

  test("size_sol rides the plan (conviction-scale param, 38b semantics)", () => {
    const c = compileRecipe(base({ size_sol: 0.9 }) as any);
    expect(c.plan.size_sol).toBe(0.9);
  });

  test("authored plan overrides every default", () => {
    const parsed = RecipeSchema.parse(
      base({
        plan: { beta: false, alpha: true, weights: { alpha: 0.7, beta: 0.3 }, buy_threshold: 0.6 },
      })
    );
    const c = compileRecipe(parsed);
    expect(c.plan.beta).toBe(false);
    expect(c.plan.alpha).toBe(true);
    expect(c.plan.weights).toEqual({ alpha: 0.7, beta: 0.3 });
    expect(c.plan.buy_threshold).toBe(0.6);
    expect(c.plan.strategy_id).toBe("recipe:plan-test");
  });

  test("zod bounds: weight/threshold outside [0,1] rejected", () => {
    const r1 = RecipeSchema.safeParse(base({ plan: { weights: { alpha: 1.4 } } }));
    expect(r1.success).toBe(false);
    const r2 = RecipeSchema.safeParse(base({ plan: { buy_threshold: -0.1 } }));
    expect(r2.success).toBe(false);
  });

  test("compilePlan is pure over (recipe, id) — no clock, no db", () => {
    const a = compilePlan(base({ plan: { alpha: true } }) as any, "recipe:x");
    const b = compilePlan(base({ plan: { alpha: true } }) as any, "recipe:x");
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});

describe("40a hydrate: pre-40a blobs gain a plan", () => {
  test("blob without plan key -> recovered from recipe_json (authored fields win)", () => {
    const recipe = base({ name: "old-rows", plan: { buy_threshold: 0.55 } });
    const compiledNoPlan = {
      filter: {}, exits: {}, requiredFields: [],
      predicates: [], entry_delay_sec: undefined, size_sol: undefined,
    };
    const h = hydrateCompiled({
      id: "recipe:old-rows",
      name: "old-rows",
      recipe_json: JSON.stringify(recipe),
      compiled_json: JSON.stringify(compiledNoPlan),
    });
    expect(h.plan.buy_threshold).toBe(0.55); // recipe_json wins
    expect(h.plan.beta).toBe(true); // default filled
    expect(h.plan.alpha).toBe(false);
    expect(h.plan.strategy_id).toBe("recipe:old-rows");
  });

  test("unparsable recipe_json -> defaults keyed to the ROW ID (38a join survives)", () => {
    const h = hydrateCompiled({
      id: "recipe:corrupt",
      name: "corrupt",
      recipe_json: "{not json",
      compiled_json: JSON.stringify({ filter: {}, exits: {}, requiredFields: [], predicates: [] }),
    });
    expect(h.plan.strategy_id).toBe("recipe:corrupt");
    expect(h.plan.buy_threshold).toBe(0.72);
    expect(h.plan.beta).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// (3) db round-trip (temp recipes.db)
// ---------------------------------------------------------------------------
describe("40a recipes db: plan rides compiled_json", () => {
  const dir = mkdtempSync(join(tmpdir(), "40a-recipes-"));
  process.env.RECIPES_DB_PATH = join(dir, "recipes.db");
  afterAll(() => {
    delete process.env.RECIPES_DB_PATH;
    rmSync(dir, { recursive: true, force: true });
  });

  test("upsertRecipe -> loadEnabledRecipes round-trips the authored plan", async () => {
    // Fresh import binds to the temp path (DB_PATH is read once at import).
    const db = await import(`../src/recipes/db.ts?40afresh`);
    const parsed = RecipeSchema.parse(
      base({ name: "roundtrip", plan: { alpha: true, buy_threshold: 0.61 } })
    );
    db.upsertRecipe("recipe:roundtrip", parsed, "enabled");
    const rows = db.loadEnabledRecipes();
    const row = rows.find((r: any) => r.id === "recipe:roundtrip");
    expect(row).toBeDefined();
    expect(row.compiled.plan.alpha).toBe(true);
    expect(row.compiled.plan.buy_threshold).toBe(0.61);
    expect(row.compiled.plan.strategy_id).toBe("recipe:roundtrip");
    db.setRecipeStatus("recipe:roundtrip", "draft");
  });
});

// ---------------------------------------------------------------------------
// (4) shipped WatchlistService on a TEMP watchlist db
// ---------------------------------------------------------------------------
describe("40a watchlist pipeline: new door + queue truth table", () => {
  const dir = mkdtempSync(join(tmpdir(), "40a-watchlist-"));
  process.env.WATCHLIST_DB_PATH = join(dir, "watchlist.db");
  let wl: any;
  let raw: Database.Database;

  afterAll(async () => {
    try { wl?.watchlistService?.close?.(); } catch {}
    try { raw?.close?.(); } catch {}
    delete process.env.WATCHLIST_DB_PATH;
    rmSync(dir, { recursive: true, force: true });
  });

  test("shipped initializeSchema migrates plan_json onto watched_tokens", async () => {
    wl = await import(`../src/services/WatchlistService.ts?40afresh`);
    raw = new Database(join(dir, "watchlist.db"));
    const cols = new Set(
      (raw.prepare("PRAGMA table_info(watched_tokens)").all() as any[]).map((c: any) => c.name)
    );
    expect(cols.has("plan_json")).toBe(true);
  });

  test("addDiscoveredToken inserts PENDING_EVAL — the new entry door", async () => {
    const added = await wl.watchlistService.addDiscoveredToken("DOORXXA11111111111111111111111111", "DOOR", 0, "fixture");
    expect(added).toBe(true);
    const row = raw.prepare("SELECT status FROM watched_tokens WHERE mint_address = ?").get("DOORXXA11111111111111111111111111") as any;
    expect(row.status).toBe("PENDING_EVAL");
    // 40a open: PENDING_ALPHA must NOT be the entry state anymore.
    expect(row.status).not.toBe("PENDING_ALPHA");
  });

  // Truth table (pre-derived in the 40a opening record):
  const B = JSON.stringify({ beta: true, alpha: true });
  const N = JSON.stringify({ beta: false, alpha: false });
  const A0 = JSON.stringify({ beta: true, alpha: false });
  const PAST = "2020-01-01 00:00:00";
  const rows: [string, string | null, string | null, string | null][] = [
    // status, plan, alpha_decision, beta_decision
    ["PENDING_EVAL", N, null, null],          // both off  -> gamma NOW
    ["PENDING_EVAL", null, null, null],       // legacy     -> beta first, not gamma
    ["PENDING_EVAL", B, null, null],          // unscored   -> beta+alpha queues
    ["BETA_PASSED", B, null, "PASS"],         // alpha pending -> not gamma
    ["BETA_PASSED", B, "PASS", "PASS"],       // fully scored  -> gamma
    ["PENDING_EVAL", B, "FAIL", "PASS"],      // alpha FAIL    -> gamma (score, not gate)
    ["BETA_FAILED", B, "PASS", "FAIL"],       // beta FAIL     -> NEVER gamma
    ["ALPHA_FAILED", B, "FAIL", "PASS"],      // status=ALPHA_FAILED -> gamma
    ["PENDING_EVAL", A0, null, "PASS"],       // alpha off, beta PASS -> gamma
    ["DEFERRED", N, null, null],              // both-off retry -> gamma
    ["DEFERRED", B, "DISSENT", "PASS"],       // scored retry  -> gamma re-entry
    ["DEFERRED", B, null, "PASS"],            // alpha pending -> not gamma
    ["ALPHA_FAILED", B, "FAIL", null],        // alpha FAIL, beta never ran -> beta queue
  ];
  const seed = () => {
    const stmt = raw.prepare(
      `INSERT INTO watched_tokens (mint_address, symbol, status, plan_json, alpha_decision, beta_decision, next_eval_at)
       VALUES (?, 'TT', ?, ?, ?, ?, ?)`
    );
    rows.forEach(([st, p, a, b], i) => {
      stmt.run(`TT40A${String(i).padStart(2, "0")}111111111111111111111`.slice(0, 32), st, p, a, b, PAST);
    });
  };

  test("gamma admission: exactly the 7 plan-consistent rows are eligible", async () => {
    seed();
    const eligible = await wl.watchlistService.getTokensForGammaConsensus();
    const ids = eligible.map((r: any) => r.mint_address.slice(5, 7)).sort();
    // Expected indices (see table): 0,4,5,7,8,9,10
    expect(ids).toEqual(["00", "04", "05", "07", "08", "09", "10"]);
    // Explicit negative anchors:
    expect(ids).not.toContain("01"); // legacy PENDING_EVAL: beta pending, not gamma
    expect(ids).not.toContain("06"); // BETA_FAILED terminal (ingredient FAIL is a gate)
    expect(ids).not.toContain("03"); // alpha-on + alpha pending -> waits
  });

  test("beta queue: skips plan-beta-off, runs once per row, drains ALPHA_FAILED", async () => {
    const queued = await wl.watchlistService.getTokensForBetaEvaluation();
    const ids = queued.map((r: any) => r.mint_address.slice(5, 7)).filter((s: string) => /^\d/.test(s));
    // The DOORX row (fresh PENDING_EVAL insert, default beta-on) also sits
    // here — pinned by the door test; the digit filter scopes this assertion
    // to the truth-table rows.
    // In: 1 (legacy, plan-less beta on), 2 (both on unscored), 12 (alpha FAIL, beta never ran)
    expect(ids.sort()).toEqual(["01", "02", "12"]);
    expect(ids).not.toContain("00"); // plan beta off
    expect(ids).not.toContain("08"); // beta already PASS (once-per-row budget)
  });

  test("alpha queue: skips plan-alpha-off; BETA_PASSED joins for beta-first order", async () => {
    const queued = await wl.watchlistService.getTokensForAlphaEvaluation();
    const ids = queued
      .map((r: any) => r.mint_address.slice(5, 7))
      .filter((s: string) => /^\d/.test(s))
      .sort();
    // In: 1 (legacy), 2 (both on unscored), 3 (beta done alpha pending -> BETA_PASSED),
    // 10 + 11 (DEFERRED, alpha-on, alpha un-scored — alpha re-scores every
    // DEFERRED cycle: the pre-40a re-eval loop preserved for both rows)
    expect(ids).toEqual(["01", "02", "03", "10", "11"]);
    expect(ids).not.toContain("08"); // plan alpha off
    expect(ids).not.toContain("04"); // alpha already scored, not DEFERRED
  });

  test("setCandidatePlan freezes the plan; NULL clears it", async () => {
    await wl.watchlistService.setCandidatePlan("DOORXXA11111111111111111111111111", {
      strategy_id: "recipe:feed", beta: true, alpha: false,
      weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.8,
    });
    let row = raw.prepare("SELECT plan_json FROM watched_tokens WHERE mint_address = ?").get("DOORXXA11111111111111111111111111") as any;
    expect(JSON.parse(row.plan_json).buy_threshold).toBe(0.8);
    await wl.watchlistService.setCandidatePlan("DOORXXA11111111111111111111111111", null);
    row = raw.prepare("SELECT plan_json FROM watched_tokens WHERE mint_address = ?").get("DOORXXA11111111111111111111111111") as any;
    expect(row.plan_json).toBeNull();
  });

  test("pipeline metrics name both queues: pending_eval + draining pending_alpha", async () => {
    raw.prepare(
      `INSERT INTO watched_tokens (mint_address, symbol, status, next_eval_at) VALUES (?, 'LEGACY', 'PENDING_ALPHA', ?)`
    ).run("LEGACY40A11111111111111111111111111".slice(0, 32), PAST);
    const m = await wl.watchlistService.getDashboardMetrics();
    expect(typeof m.pipeline.pending_eval).toBe("number");
    expect(m.pipeline.pending_eval).toBeGreaterThan(0);
    expect(m.pipeline.pending_alpha).toBe(1); // legacy backlog honest, not zeroed
  });
});

// ---------------------------------------------------------------------------
// (5) gamma arbiter consumes the plan
// ---------------------------------------------------------------------------
const decisionWrites: any[] = [];
mock.module("../src/tape/decisions.ts", () => ({
  writeDecision: (row: any) => { decisionWrites.push(row); },
}));

const { evaluateGammaConsensus, COMMITTEE_STRATEGY_ID, COMMITTEE_FALLBACK_PLAN, resolvePlan } =
  await import("../src/evaluators/GammaConsensusEvaluator.ts?40agamma");

import { watchlistService } from "../src/services/WatchlistService.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";
import { priceActionService } from "../src/services/PriceActionService.ts";

const real = {
  getCandidates: watchlistService.getTokensForGammaConsensus,
  hasPosition: watchlistService.hasPosition,
  updateTokenStatus: watchlistService.updateTokenStatus,
  saveGammaSnapshot: watchlistService.saveGammaSnapshot,
  deferToken: watchlistService.deferToken,
  logTradeJournal: watchlistService.logTradeJournal,
  executeBuy: tradeExecutionService.executeBuy,
  getPAMetrics: priceActionService.getPAMetrics,
  get24hHV: priceActionService.get24hHV,
};
afterAll(() => {
  Object.assign(watchlistService, {
    getTokensForGammaConsensus: real.getCandidates,
    hasPosition: real.hasPosition,
    updateTokenStatus: real.updateTokenStatus,
    saveGammaSnapshot: real.saveGammaSnapshot,
    deferToken: real.deferToken,
    logTradeJournal: real.logTradeJournal,
  });
  tradeExecutionService.executeBuy = real.executeBuy;
  priceActionService.getPAMetrics = real.getPAMetrics;
  priceActionService.get24hHV = real.get24hHV;
  mock.restore();
});

const runtime = { logger: { info: () => {}, warn: () => {}, error: () => {} } };
const noop = async () => undefined;

function armGamma(candidate: any) {
  decisionWrites.length = 0;
  let buy: any[] | null = null;
  let deferred: number | null = null;
  let finalStatus: string | null = null;
  watchlistService.getTokensForGammaConsensus = async () => [candidate];
  watchlistService.hasPosition = async () => false;
  watchlistService.updateTokenStatus = async (_m: string, s: string) => { finalStatus = s; };
  watchlistService.saveGammaSnapshot = noop;
  watchlistService.deferToken = async (_m: string, mins: number) => { deferred = mins; };
  watchlistService.logTradeJournal = noop;
  priceActionService.getPAMetrics = async () => null; // "PA unavailable"
  priceActionService.get24hHV = async () => null;
  tradeExecutionService.executeBuy = async (...args: any[]) => {
    buy = args;
    return { success: true, txSignature: "T40A" };
  };
  return {
    run: async () => { await evaluateGammaConsensus(runtime); return { buy, deferred, finalStatus, decisions: decisionWrites }; },
  };
}

const planStr = (p: any) => JSON.stringify(p);

describe("40a gamma: renormalized conviction, owned vetoes, plan thresholds", () => {
  test("no-plan candidate: bit-identical to the locked 0.45/0.55 formula + anchor", async () => {
    // 38a's exact candidate: conviction 0.45*(0.9*0.9)+0.55*(0.9*0.9)=0.81 -> BUY.
    const h = armGamma({
      mint_address: "G40AFALL1111111111111111111111111111",
      symbol: "FALL",
      plan_json: null,
      alpha_narrative_score: 0.9, alpha_confidence: 0.9, alpha_organicity_score: 0.8,
      beta_security_score: 0.9, beta_confidence: 0.9,
      beta_mint_disabled: 1, beta_freeze_disabled: 1,
      added_at: new Date().toISOString(),
    });
    const r = await h.run();
    expect(r.buy).not.toBeNull();
    expect(r.buy![5]).toBe(COMMITTEE_STRATEGY_ID); // anchor fallback (locked)
    expect(r.buy![2]).toBeCloseTo(0.81, 5); // BOTH scorers present = pre-40a formula
    expect(r.decisions[0].strategy_id).toBe(COMMITTEE_STRATEGY_ID);
  });

  test("plan alpha-off: conviction = beta component alone (weight cancels), no organicity veto", async () => {
    // organicity 0.10 WOULD veto under the alpha ingredient; alpha off => skipped.
    const h = armGamma({
      mint_address: "G40AALPHOFF11111111111111111111111111",
      symbol: "AOFF",
      plan_json: planStr({ strategy_id: "recipe:ao", beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 }),
      alpha_narrative_score: null, alpha_confidence: null, alpha_organicity_score: 0.1,
      beta_security_score: 0.9, beta_confidence: 0.9,
      beta_mint_disabled: 1, beta_freeze_disabled: 1,
      added_at: new Date().toISOString(),
    });
    const r = await h.run();
    // Pre-fix (phantom 0.5): 0.45*0.25 + 0.55*0.81 = 0.5580 -> DEFER.
    // 40a renormalized: 0.81 -> BUY, and the 0.1 organicity does NOT veto.
    expect(r.buy).not.toBeNull();
    expect(r.buy![2]).toBeCloseTo(0.81, 5);
    expect(r.buy![5]).toBe("recipe:ao"); // plan strategy wins over the anchor
    expect(r.decisions[0].strategy_id).toBe("recipe:ao");
  });

  test("plan alpha-on but UNSCORED (the measured live class): renormalize, no 0.5 phantom", async () => {
    // 40a open record: the live gamma queue fed rows with beta_security_score
    // NULL into `?? 0.5` phantoms. Absent component = weight out of both
    // numerator and denominator.
    const h = armGamma({
      mint_address: "G40APHANTOM11111111111111111111111111",
      symbol: "PHAN",
      plan_json: planStr({ strategy_id: "recipe:phan", beta: true, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 }),
      alpha_narrative_score: null, alpha_confidence: null, alpha_organicity_score: null,
      beta_security_score: 0.9, beta_confidence: 0.9,
      beta_mint_disabled: 1, beta_freeze_disabled: 1,
      added_at: new Date().toISOString(),
    });
    const r = await h.run();
    expect(r.buy).not.toBeNull();
    expect(r.buy![2]).toBeCloseTo(0.81, 5); // beta alone, not 0.45*0.25+0.55*0.81
  });

  test("plan beta-off: mint/freeze vetoes belong to beta -> skipped; alpha alone decides", async () => {
    const h = armGamma({
      mint_address: "G40ABETAOFF111111111111111111111111111",
      symbol: "BOFF",
      plan_json: planStr({ strategy_id: "recipe:bo", beta: false, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 }),
      alpha_narrative_score: 0.9, alpha_confidence: 0.9, alpha_organicity_score: 0.9,
      beta_security_score: null, beta_confidence: null,
      beta_mint_disabled: 0, beta_freeze_disabled: 0, // would HARD VETO under beta
      added_at: new Date().toISOString(),
    });
    const r = await h.run();
    expect(r.buy).not.toBeNull(); // pre-40a: HARD VETO on mint authority
    expect(r.buy![2]).toBeCloseTo(0.81, 5); // alpha alone
    expect(r.buy![5]).toBe("recipe:bo");
  });

  test("buy_threshold from the plan flips the same conviction DEFER -> BUY", async () => {
    const scored = {
      alpha_narrative_score: 0.9, alpha_confidence: 0.9, alpha_organicity_score: 0.9,
      beta_security_score: 0.6, beta_confidence: 0.6,
      beta_mint_disabled: 1, beta_freeze_disabled: 1,
      added_at: new Date().toISOString(),
    };
    // conviction = 0.45*0.81 + 0.55*0.36 = 0.5625
    const th72 = await armGamma({ mint_address: "G40ATH721111111111111111111111111111", symbol: "T72", plan_json: planStr({ strategy_id: "recipe:t", beta: true, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 }), ...scored }).run();
    expect(th72.buy).toBeNull(); // 0.5625 < 0.72; >= 0.48 -> DEFER
    expect(th72.deferred).toBe(10);

    const th55 = await armGamma({ mint_address: "G40ATH551111111111111111111111111111", symbol: "T55", plan_json: planStr({ strategy_id: "recipe:t", beta: true, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.55 }), ...scored }).run();
    expect(th55.buy).not.toBeNull(); // 0.5625 >= 0.55 -> BUY (same facts)
  });

  test("plan size_sol overrides the BUY size param; absent size = conviction", async () => {
    const h = armGamma({
      mint_address: "G40ASIZE111111111111111111111111111111",
      symbol: "SZ",
      plan_json: planStr({ strategy_id: "recipe:sz", beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72, size_sol: 0.42 }),
      beta_security_score: 0.9, beta_confidence: 0.9,
      beta_mint_disabled: 1, beta_freeze_disabled: 1,
      added_at: new Date().toISOString(),
    });
    const r = await h.run();
    expect(r.buy).not.toBeNull();
    expect(r.buy![2]).toBe(0.42); // plan size, not conviction
  });

  test("resolvePlan: unparsable blob falls back to the committee posture", () => {
    const p = resolvePlan({ plan_json: "{broken" });
    expect(p.strategy_id).toBe(COMMITTEE_STRATEGY_ID);
    expect(p.beta).toBe(true);
    expect(p.alpha).toBe(true); // fallback = BOTH scorers (committee identity)
    expect(p.buy_threshold).toBe(0.72);
    expect(COMMITTEE_FALLBACK_PLAN.weights).toEqual({ alpha: 0.45, beta: 0.55 });
  });

  test("no scorer present at all: conviction 0 -> PRUNE, never a phantom BUY", async () => {
    const h = armGamma({
      mint_address: "G40ANONE111111111111111111111111111111",
      symbol: "NON",
      plan_json: planStr({ strategy_id: "recipe:n", beta: true, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72 }),
      beta_mint_disabled: 1, beta_freeze_disabled: 1,
      added_at: new Date().toISOString(),
    });
    const r = await h.run();
    expect(r.buy).toBeNull();
    expect(r.deferred).toBeNull(); // PRUNE, not DEFER
    expect(r.finalStatus).toBe("GAMMA_REJECTED");
    expect(r.decisions[0].decision).toBe("PRUNE");
    expect(r.decisions[0].conviction).toBe(0);
  });
});

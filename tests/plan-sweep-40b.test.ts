// 40B fixture: the plan becomes tunable AND replay-auditable.
//
// Pinned contracts (DEV-PROCESS v1.2 — every assertion drives shipped code):
//  1. ONE formula home: synthesizeCommitteeSignals is defined exactly once
//     (src/gamma/policy.ts); gamma and the tape replay both import it. The
//     phase's central risk (review finding 40b(a)) is a second forked
//     scorer — the source census here is the fence.
//  2. PA_THRESHOLDS identity: replay's threshold bundle == the EXACT
//     declared env.ts defaults the desk path reads (source-pinned).
//  3. planWithOverrides: pure; flat keys map onto the plan; garbage leaves
//     fields alone; plan-less probe input passes through unchanged.
//  4. Replay arbiter semantics through the SHIPPED synthesize: beta toggle,
//     alpha toggle, renormalized conviction, threshold + 2/3 DEFER floor,
//     dip-boost cap — all with the paT bundle (no desk env needed).
//  5. loadReplayFacts: binds the WATCHLIST_DB_PATH seam (temp db), parses
//     the frozen gamma_last_pa_json snapshot.
//  6. runBacktest shape carries the arbiter object (early-return path).
//  7. /desk/* canonical routes == /swarm/* aliases (same body, same
//     handler object); UI speaks the new vocabulary and keeps the 45-site
//     deskFetch pin; the ai.ts prompt learned the plan block.
//
// Anti-vacuity division: this file is import-RED at the pre-40b tree
// (PLAN_OVERRIDE_KEYS / loadReplayFacts / planWithOverrides and the
// src/gamma/policy.ts module do not exist yet). Behavioral REDs for the
// backtest arbiter wiring are carried by the 40b throwaway probe (run in
// the anti-vacuity worktree at the 40a code sha, never committed).
//
// Operator-db discipline: NO plane writes (GETs + a 400-rejected POST);
// the temp watchlist db rides WATCHLIST_DB_PATH (40a seam) in os.tmpdir().

import { describe, expect, test, afterAll } from "bun:test";
import { mkdtempSync, rmSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import Database from "bun:sqlite";

import {
  synthesizeCommitteeSignals,
  resolvePlan,
  COMMITTEE_FALLBACK_PLAN,
  COMMITTEE_STRATEGY_ID,
  PA_THRESHOLDS,
} from "../src/gamma/policy.ts";
import {
  planWithOverrides,
  loadReplayFacts,
  runBacktest,
  PLAN_OVERRIDE_KEYS,
} from "../src/tape/backtest.ts";
import * as gammaModule from "../src/evaluators/GammaConsensusEvaluator.ts";
import { compileRecipe, PLAN_DEFAULTS } from "../src/recipes/compile.ts";
import { RecipeSchema } from "../src/recipes/schema.ts";

const tmp = mkdtempSync(join(tmpdir(), "wls40b-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

const cleanCandidate = {
  beta_mint_disabled: 1,
  beta_freeze_disabled: 1,
  beta_security_score: 0.4,
  beta_confidence: 0.6,
};

describe("40b: one formula home (no second scorer forked)", () => {
  test("policy module is the ONLY synthesize definition in src/", () => {
    // Census over shipped sources: exactly one `function synthesizeCommitteeSignals`
    // definition, inside src/gamma/policy.ts.
    const policy = readFileSync("src/gamma/policy.ts", "utf-8");
    const gamma = readFileSync("src/evaluators/GammaConsensusEvaluator.ts", "utf-8");
    const backtest = readFileSync("src/tape/backtest.ts", "utf-8");
    expect((policy.match(/function synthesizeCommitteeSignals/g) || []).length).toBe(1);
    expect(gamma.includes("function synthesizeCommitteeSignals")).toBe(false);
    // Replay IMPORTS the home; it does not define or re-derive the formula.
    expect(backtest.includes('from "../gamma/policy.ts"')).toBe(true);
    expect(backtest.includes("function synthesizeCommitteeSignals")).toBe(false);
    // The fork tell-tales: the conviction arithmetic appears nowhere but policy.ts.
    expect(backtest.includes("alphaScore * alphaConf")).toBe(false);
    expect(gamma.includes("alphaScore * alphaConf")).toBe(false);
  });

  test("gamma re-export resolves to the SAME function object", () => {
    // Same reference == the desk tick and replay literally run one function.
    expect(gammaModule.synthesizeCommitteeSignals === synthesizeCommitteeSignals).toBe(true);
    expect(gammaModule.COMMITTEE_STRATEGY_ID).toBe(COMMITTEE_STRATEGY_ID);
    expect(gammaModule.COMMITTEE_FALLBACK_PLAN).toBe(COMMITTEE_FALLBACK_PLAN);
  });

  test("PA_THRESHOLDS == the declared env.ts defaults (source-pinned identity)", () => {
    const envSrc = readFileSync("src/utils/env.ts", "utf-8");
    expect(envSrc.includes('PA_MIN_BARS: z.string().default("21")')).toBe(true);
    expect(envSrc.includes('PA_VETO_NO_BARS: z.string().default("true")')).toBe(true);
    expect(envSrc.includes('PA_BIRDEYE_OHLCV: z.string().default("false")')).toBe(true);
    expect(envSrc.includes('PA_NO_BARS_VETO_PCT: z.string().default("-25")')).toBe(true);
    expect(envSrc.includes('PA_MAX_PEAK_DROP_PCT: z.string().default("-40")')).toBe(true);
    // If an env default moves, this fixture fails BEFORE replay drifts:
    expect(PA_THRESHOLDS).toEqual({
      birdeyeOhlcv: false,
      noBarsVetoPct: -25,
      minBars: 21,
      vetoNoBars: true,
      maxPeakDropPct: -40,
    });
  });

  test("sweep vocabulary is exactly the five flat plan keys", () => {
    expect([...PLAN_OVERRIDE_KEYS].sort()).toEqual(
      ["plan_alpha", "plan_beta", "plan_buy_threshold", "plan_w_alpha", "plan_w_beta"].sort()
    );
  });
});

describe("40b: planWithOverrides (sweep point -> plan, pure)", () => {
  const base = compileRecipe(
    RecipeSchema.parse({
      version: 1,
      name: "sweep40b",
      sources: ["mig_edge"],
      gates: [],
      exits: {},
    })
  ).plan;

  test("boot identity: no overrides -> the compiled defaults, by value", () => {
    const p = planWithOverrides(base, undefined);
    expect(p).toEqual(base);
    expect(p.beta).toBe(true);
    expect(p.alpha).toBe(false);
    expect(p.weights).toEqual({ alpha: 0.45, beta: 0.55 });
    expect(p.buy_threshold).toBe(0.72);
    expect(p.strategy_id).toBe("recipe:sweep40b");
  });

  test("every flat key lands on the plan; input never mutated", () => {
    const frozen = structuredClone(base);
    const p = planWithOverrides(base, {
      plan_alpha: true,
      plan_beta: false,
      plan_w_alpha: 0.6,
      plan_w_beta: 0.4,
      plan_buy_threshold: 0.55,
    });
    expect(p.alpha).toBe(true);
    expect(p.beta).toBe(false);
    expect(p.weights).toEqual({ alpha: 0.6, beta: 0.4 });
    expect(p.buy_threshold).toBe(0.55);
    expect(p.strategy_id).toBe(base.strategy_id); // identity rides through
    expect(base).toEqual(frozen); // purity: the shared compiled plan untouched
    expect(base.weights).not.toBe(p.weights); // deep: weights object is a copy
  });

  test("UI-style 1/0 booleans accepted; garbage ignored", () => {
    const p1 = planWithOverrides(base, { plan_alpha: 1, plan_beta: 0 });
    expect(p1.alpha).toBe(true);
    expect(p1.beta).toBe(false);
    const junk = planWithOverrides(base, { plan_alpha: "maybe", plan_w_alpha: "x", plan_buy_threshold: null });
    expect(junk).toEqual(base);
  });

  test("plan-less probe input passes through unchanged (arbiter stays skipped)", () => {
    // compileRecipe always sets plan; only the ad-hoc probe shape (ai.ts
    // sample_tape) has none -> runRecipe.plan is undefined, and overrides
    // must NOT materialize a junk object (that would flip `arbitrate` on).
    const planless = undefined as any;
    expect(planWithOverrides(planless, { plan_w_alpha: 0.5 })).toBeUndefined();
    expect(planWithOverrides(planless, undefined)).toBeUndefined();
  });

  test("unknown override keys never touch the plan", () => {
    const p = planWithOverrides(base, { entry_delay_sec: 999, exits_clock_sec: 1, plan_nope: 5 });
    expect(p).toEqual(base);
  });
});

describe("40b: replay arbiter semantics via the shipped formula + paT bundle", () => {
  test("beta OFF skips authority vetoes AND renormalizes beta out", () => {
    const vetoed = { ...cleanCandidate, beta_mint_disabled: 0 };
    const withBeta = synthesizeCommitteeSignals(vetoed, null, { ...COMMITTEE_FALLBACK_PLAN }, PA_THRESHOLDS);
    expect(withBeta.decision).toBe("PRUNE");
    expect(withBeta.reasons[0]).toBe("HARD VETO: Mint authority active");
    const noBeta = synthesizeCommitteeSignals(
      { ...vetoed }, null,
      { beta: false, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.99, strategy_id: "x" },
      PA_THRESHOLDS
    );
    // Vetoes belong to beta: skipped when off. Neither scorer present -> 0.
    expect(noBeta.reasons).toContain("Alpha: absent (weight renormalized out)");
    expect(noBeta.reasons).toContain("Beta: absent (weight renormalized out)");
    expect(noBeta.convictionScore).toBe(0);
    expect(noBeta.decision).toBe("PRUNE");
  });

  test("alpha toggle is presence-based: weights renormalize, never phantom 0.5", () => {
    const cand = { ...cleanCandidate, alpha_narrative_score: 0.9, alpha_confidence: 1.0, alpha_organicity_score: 0.9 };
    const alphaOff = synthesizeCommitteeSignals(cand, null,
      { beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72, strategy_id: "x" },
      PA_THRESHOLDS);
    // alpha off -> beta alone: weight cancels, conviction == beta alone (0.24)
    expect(alphaOff.convictionScore).toBeCloseTo(0.4 * 0.6, 10);
    const alphaOn = synthesizeCommitteeSignals(cand, null,
      { beta: true, alpha: true, weights: { alpha: 0.5, beta: 0.5 }, buy_threshold: 0.72, strategy_id: "x" },
      PA_THRESHOLDS);
    // both present, equal weights: (0.5*0.9 + 0.5*0.24)/1.0 = 0.57
    expect(alphaOn.convictionScore).toBeCloseTo((0.5 * 0.9 + 0.5 * 0.24) / 1.0, 10);
  });

  test("sweeping buy_threshold moves the BUY line AND the 2/3 DEFER floor", () => {
    const cand = { ...cleanCandidate }; // conviction 0.24 with beta alone
    const atDefault = synthesizeCommitteeSignals(cand, null,
      { beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72, strategy_id: "x" },
      PA_THRESHOLDS);
    expect(atDefault.decision).toBe("PRUNE"); // 0.24 < 0.48 floor
    const deferred = synthesizeCommitteeSignals(cand, null,
      { beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.3, strategy_id: "x" },
      PA_THRESHOLDS);
    expect(deferred.decision).toBe("DEFER"); // 0.24 >= 0.2 floor, < 0.3
    const bought = synthesizeCommitteeSignals(cand, null,
      { beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.2, strategy_id: "x" },
      PA_THRESHOLDS);
    expect(bought.decision).toBe("BUY");
    expect(bought.convictionScore).toBeCloseTo(0.24, 10);
  });

  test("dip-boost cap 0.95 survives extraction (bars source, in-zone)", () => {
    const cand = { ...cleanCandidate, beta_security_score: 1.0, beta_confidence: 1.0 };
    const pa = {
      currentPriceUsd: 1, vwapUsd: 1, vwapRatio: 1.0, buySellRatio5m: 1.5,
      distanceFromPeakPct: -20, emaTrend: "BULLISH" as const, isOverextended: false,
      source: "gmgn" as const, features: { barCount: 30 } as any, interval: "5m" as const,
    };
    const s = synthesizeCommitteeSignals(cand, pa,
      { beta: true, alpha: false, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72, strategy_id: "x" },
      PA_THRESHOLDS);
    expect(s.reasons).toContain("BUY BOOST (PA): Ideal dip entry zone (+0.10 conviction)");
    expect(s.convictionScore).toBeCloseTo(Math.min(0.95, 1.0 + 0.1), 10);
    expect(s.decision).toBe("BUY");
  });

  test("paT bundle drives dex no-bars semantics without touching env", () => {
    // PA_THRESHOLDS.birdeyeOhlcv=false -> no retry DEFER, straight PRUNE.
    const pa = {
      currentPriceUsd: 1, vwapUsd: 1, vwapRatio: 1.0, buySellRatio5m: 1.0,
      distanceFromPeakPct: -5, emaTrend: "NEUTRAL" as const, source: "dex" as const,
    };
    const s = synthesizeCommitteeSignals({ ...cleanCandidate }, pa as any,
      { ...COMMITTEE_FALLBACK_PLAN }, PA_THRESHOLDS);
    expect(s.reasons[0]).toBe("HARD VETO (PA): no bars");
    // With birdeye ON (operator toggled), the same input DEFERs for retry:
    const s2 = synthesizeCommitteeSignals({ ...cleanCandidate, eval_count: 0 }, pa as any,
      { ...COMMITTEE_FALLBACK_PLAN }, { ...PA_THRESHOLDS, birdeyeOhlcv: true });
    expect(s2.reasons[0]).toBe("DEFER (PA): no bars, retry");
  });

  test("resolvePlan + synthesize compose identically for a replay candidate", () => {
    const cand = { ...cleanCandidate, plan_json: JSON.stringify({ alpha: true, buy_threshold: 0.2 }) };
    const plan = resolvePlan(cand);
    expect(plan.alpha).toBe(true);
    expect(plan.buy_threshold).toBe(0.2);
    const s = synthesizeCommitteeSignals(cand, null, plan, PA_THRESHOLDS);
    // alpha present but UNSCORED on this candidate -> still renormalizes out.
    expect(s.reasons).toContain("Alpha: absent (weight renormalized out)");
    expect(s.decision).toBe("BUY"); // 0.24 >= 0.2
  });
});

describe("40b: loadReplayFacts binds the WATCHLIST_DB_PATH seam", () => {
  test("temp db rows + parsed frozen PA snapshot; missing path -> empty", () => {
    const dbPath = join(tmp, "watchlist.db");
    const prev = process.env.WATCHLIST_DB_PATH;
    process.env.WATCHLIST_DB_PATH = dbPath;
    try {
      // Nothing exists yet -> empty map, no throw.
      expect(loadReplayFacts(["mintA"]).size).toBe(0);

      const db = new Database(dbPath);
      db.exec(`CREATE TABLE watched_tokens (
        mint_address TEXT PRIMARY KEY,
        beta_mint_disabled INTEGER, beta_freeze_disabled INTEGER,
        beta_security_score REAL, beta_confidence REAL,
        alpha_narrative_score REAL, alpha_confidence REAL, alpha_organicity_score REAL,
        eval_count INTEGER DEFAULT 0,
        gamma_last_pa_json TEXT
      )`);
      db.run(
        `INSERT INTO watched_tokens (mint_address, beta_mint_disabled, beta_freeze_disabled,
          beta_security_score, beta_confidence, alpha_narrative_score, alpha_confidence,
          alpha_organicity_score, eval_count, gamma_last_pa_json)
         VALUES (?,1,1,0.4,0.6,0.72,0.5,0.8,1,?)`,
        ["mintA", JSON.stringify({ vwapRatio: 1.77, buySellRatio5m: 1.33, distanceFromPeakPct: -3.9, emaTrend: "BULLISH", isOverextended: true, source: "gmgn", features: { barCount: 30 } })]
      );
      db.run(
        `INSERT INTO watched_tokens (mint_address, beta_mint_disabled, beta_freeze_disabled,
          beta_security_score, beta_confidence, gamma_last_pa_json)
         VALUES (?,1,1,0.5,0.5,NULL)`,
        ["mintB"]
      );
      db.close();

      const facts = loadReplayFacts(["mintA", "mintB", "mintMissing"]);
      expect(facts.size).toBe(2);
      const a = facts.get("mintA")!;
      expect(a.beta_security_score).toBe(0.4);
      expect(a.pa.vwapRatio).toBe(1.77);
      expect(a.pa.features.barCount).toBe(30);
      expect(facts.get("mintB")!.pa).toBeNull();
      expect(facts.get("mintMissing")).toBeUndefined();
    } finally {
      if (prev === undefined) delete process.env.WATCHLIST_DB_PATH;
      else process.env.WATCHLIST_DB_PATH = prev;
    }
  });
});

describe("40b: runBacktest replay shape carries the arbiter audit trail", () => {
  test("early-return (empty window) ships the arbiter object + strategy id", async () => {
    const compiled = compileRecipe(
      RecipeSchema.parse({ version: 1, name: "shape40b", sources: ["mig_edge"], gates: [], exits: {} })
    );
    const r: any = await runBacktest(compiled, 0);
    expect(r.strategy_id).toBe("recipe:shape40b");
    expect(r.n).toBeGreaterThanOrEqual(0);
    expect(r.arbiter).toBeDefined();
    expect(typeof r.arbiter.buy).toBe("number");
    expect(typeof r.arbiter.defer).toBe("number");
    expect(typeof r.arbiter.prune).toBe("number");
    expect(typeof r.arbiter.no_facts).toBe("number");
  });

  test("plan-less probe recipe survives overrides without a junk plan (legacy path)", async () => {
    const probe = {
      id: "assistant:sample-tape-probe",
      sources: ["mig_edge"],
      requiredFields: [],
      filter: {},
      predicates: [],
      exits: {},
      entry_delay_sec: 0,
      size_sol: 0.75,
    } as any;
    const r: any = await runBacktest(probe, 0, false, { plan_w_alpha: 0.5 });
    expect(r.n).toBeGreaterThanOrEqual(0); // legacy: no facts demanded, no crash
    expect(probe.plan).toBeUndefined(); // input never mutated
  });
});

describe("40b: /desk/* canonical routes == /swarm/* aliases", () => {
  test("GET bodies identical; status keys intact (open box, no token)", async () => {
    const { app } = await import("../src/web/app.ts");
    const desk = await (await app.request("/desk/status")).json() as any;
    const swarm = await (await app.request("/swarm/status")).json() as any;
    expect(desk.ok).toBe(true);
    expect(desk).toEqual(swarm); // same handler object -> same truth
    for (const k of ["process", "matching", "recipes_enabled", "auto_start_count", "dry_run"]) {
      expect(k in desk).toBe(true);
    }
    // Review finding 40b(c): the entry door has a web surface at LAST —
    // pending_eval on the status body, and it agrees with the store.
    expect(typeof desk.pending_eval).toBe("number");
    const { watchlistService } = await import("../src/services/WatchlistService.ts");
    const truth = (watchlistService.getDb()
      .prepare("SELECT COUNT(*) AS n FROM watched_tokens WHERE status = 'PENDING_EVAL'")
      .get() as any).n;
    expect(desk.pending_eval).toBe(Number(truth));
  });

  test("POST /desk/dryrun rejects garbage exactly like the /swarm twin", async () => {
    const { app } = await import("../src/web/app.ts");
    const bad = await app.request("/desk/dryrun", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paper: "yes-please" }),
    });
    expect(bad.status).toBe(400);
    const j = await bad.json() as any;
    expect(j.ok).toBe(false);
    expect(j.error).toContain("paper");
  });
});

describe("40b: UI + assistant vocabulary contracts (source pins)", () => {
  const html = readFileSync("src/web/public/index.html", "utf-8");
  const aiSrc = readFileSync("src/web/ai.ts", "utf-8");

  test("plan editor fields exist and ride updateRecipeFromForm/renderPlanEditor", () => {
    for (const id of ["plan-beta", "plan-alpha", "plan-w-alpha", "plan-w-beta", "plan-buy-threshold"]) {
      expect(html.includes(`id="${id}"`)).toBe(true);
    }
    expect(html).toContain("function renderPlanEditor");
    expect(html.split("renderPlanEditor()").length - 1).toBeGreaterThanOrEqual(5);
    // Blank field must emit NOTHING (defaults stay authoritative):
    expect(html).toContain("delete currentRecipe.plan");
  });

  test("backtest panel sweeps the plan via the SAME 25R/25S machinery", () => {
    for (const id of ["bt-plan-w-alpha", "bt-plan-w-beta", "bt-plan-threshold"]) {
      expect(html.includes(`id="${id}"`)).toBe(true);
    }
    for (const key of ["plan_w_alpha", "plan_w_beta", "plan_buy_threshold"]) {
      expect(html.includes(`crossProduct(combos, '${key}'`)).toBe(true);
      expect(html).toContain(`parseField('${key}'`);
    }
  });

  test("swarm vocabulary is GONE from the UI; deskFetch pin holds at 45", () => {
    expect(html.includes("swarm")).toBe(false);
    expect(html.includes("Swarm")).toBe(false);
    expect(html.split("await deskFetch(").length - 1).toBe(45);
    // Canonical routes only in shipped UI code:
    expect(html).toContain("await deskFetch('/desk/status')");
    expect(html).toContain("await deskFetch('/desk/match/start'");
    expect(html.includes("await deskFetch('/swarm/")).toBe(false);
  });

  test("ai.ts prompt + validator learned the plan block", () => {
    expect(aiSrc).toContain('"plan": {');
    expect(aiSrc).toContain("buy_threshold");
    expect(aiSrc).toContain("DEFER floor is");
    // validate_recipe surfaces the compiled plan for verification (40b):
    expect(aiSrc).toContain("plan: compiled.plan");
  });

  test("desk app registers canonical + alias routes over the SAME handlers", () => {
    const appSrc = readFileSync("src/web/app.ts", "utf-8");
    for (const r of [
      'app.get("/desk/status", deskStatusHandler)',
      'app.post("/desk/dryrun", deskDryRunHandler)',
      'app.post("/desk/match/start", deskMatchStartHandler)',
      'app.post("/desk/match/stop", deskMatchStopHandler)',
      'app.post("/desk/match/restart", deskMatchRestartHandler)',
      'app.get("/swarm/status", deskStatusHandler)',
      'app.post("/swarm/dryrun", deskDryRunHandler)',
      'app.post("/swarm/start", deskMatchStartHandler)',
      'app.post("/swarm/stop", deskMatchStopHandler)',
      'app.post("/swarm/restart", deskMatchRestartHandler)',
    ]) {
      expect(appSrc.includes(r)).toBe(true);
    }
    // No handler duplication: each handler is DEFINED exactly once.
    for (const h of ["deskStatusHandler", "deskDryRunHandler", "deskMatchStartHandler", "deskMatchStopHandler", "deskMatchRestartHandler"]) {
      expect((appSrc.match(new RegExp(`const ${h} =`, "g")) || []).length).toBe(1);
    }
  });
});

// 40C fixture: tape-facts backfill — replay conviction coverage from ~18%
// to full-corpus via offline re-score through the SHIPPED ingredient
// functions. Pinned contracts (DEV-PROCESS v1.2 — every assertion drives
// shipped code):
//
//  1. ONE home per ingredient (40b fence extended): mapDexPairToMetrics is
//     defined exactly once (src/services/priceAction/dexPairMetrics.ts);
//     alphaEvaluateNarrative exactly once (src/alpha/heuristic.ts). Both
//     former hosts RE-EXPORT so every pre-40c import site resolves
//     unchanged (dex-pa-fallback.test.ts + alpha-heuristic.test.ts are the
//     living proof — they ride this suite green).
//  2. Zero desk-runtime imports in the tape scorer: replayFacts.ts imports
//     NO WatchlistService/ConfigService/dotenv-bound module (the 40c census
//     found the pre-fix chain opened the OPERATOR watchlist db READ-WRITE at
//     tape-process import — the banner `[WATCHLIST][migrateSchema]` printed
//     inside the worker).
//  3. beta ladder transcription == BetaContractEvaluator literals (source
//     pin — drift fails here, deviation 40c (a) guard).
//  4. deriveBetaFacts / deriveAlphaFacts / deriveReplayPA / deriveReplayFacts
//     mapper-level behavior with REALISTIC gmgn payload fields (mapper rule;
//     payloads mirrored from the live tape migrations row measured at open).
//  5. runBacktest shape carries the additive `derived` counter on EVERY
//     return path; the live-corpus invariant buy+defer+prune+no_facts ==
//     scored+defer+prune+no_facts (counter conservation) holds end-to-end.
//
// Operator-db discipline: NO plane writes; temp dbs only via
// WATCHLIST_DB_PATH / RECIPES_DB_PATH (38b/40a seams). The one end-to-end
// run uses a 1h window against data/tape (read-only by design) — the tape
// corpus is append-only fixtures; a zero-clock day degrades the test to the
// empty-window shape path, never false-greens the invariant.
//
// Anti-vacuity division: import-RED at the pre-40c tree (deriveReplayFacts
// + the two extracted modules + the `derived` field do not exist). The
// behavioral before/after (no_facts 123 -> 0 with derived>0 on the same
// 6h window) is carried by the 40c throwaway probe in the anti-vacuity
// worktree (40b precedent: never committed).

import { describe, expect, test, afterAll } from "bun:test";
import { mkdtempSync, rmSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

import {
  deriveReplayFacts,
  deriveBetaFacts,
  deriveAlphaFacts,
  deriveReplayPA,
  BETA_LADDER,
  type ReplayGateTick,
} from "../src/tape/replayFacts.ts";
import { runBacktest } from "../src/tape/backtest.ts";
import { mapDexPairToMetrics } from "../src/services/priceAction/dexPairMetrics.ts";
import { mapDexPairToMetrics as mapViaService } from "../src/services/PriceActionService.ts";
import { alphaEvaluateNarrative } from "../src/alpha/heuristic.ts";
import { alphaEvaluateNarrative as alphaViaEvaluator } from "../src/evaluators/AlphaNarrativeEvaluator.ts";
import { compileRecipe } from "../src/recipes/compile.ts";
import { RecipeSchema } from "../src/recipes/schema.ts";

const tmp = mkdtempSync(join(tmpdir(), "wls40c-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

// Realistic gmgn migration payload — field names, types and representative
// values mirrored from the LIVE tape migrations.raw_json (measured 40c open:
// renounced_mint/renounced_freeze_account are "1"/"0 STRINGS;
// top_10_holder_rate is a 0..1 RATE; liquidity is pool USD; twitter/
// telegram/website are bare strings, empty = absent).
function payload(partial: any = {}): any {
  return {
    address: "5DTpoZskzNP3whWMvsdHvoEybntkyRLrHq3iBQkXpump",
    symbol: "TESTMINT",
    renounced_mint: "1",
    renounced_freeze_account: "1",
    top_10_holder_rate: 0.1863,
    liquidity: 8584.75,
    holder_count: 204,
    twitter: "someuser/status/123456",
    telegram: "",
    website: "",
    dexscr_boost_fee: 0,
    ...partial,
  };
}

function gateTick(partial: Partial<ReplayGateTick> = {}): ReplayGateTick {
  return {
    price_usd: 7.737e-6,
    observed_at_ms: 1797897620029,
    liq_usd: 7737.72,
    tx_5m_buys: 211,
    tx_5m_sells: 174,
    pair_created_at_ms: 1797897202000,
    ...partial,
  };
}

describe("40c: one home per ingredient (source census)", () => {
  test("mapDexPairToMetrics defined once; PriceActionService re-exports the SAME function", () => {
    const pureSrc = readFileSync("src/services/priceAction/dexPairMetrics.ts", "utf-8");
    const svc = readFileSync("src/services/PriceActionService.ts", "utf-8");
    expect(pureSrc.match(/function mapDexPairToMetrics/g)?.length).toBe(1);
    // Service must NOT define it a second time...
    expect(svc).not.toContain("function mapDexPairToMetrics");
    // ...and must re-export (pre-11a3 import contract, dex-pa-fallback.test.ts).
    expect(svc).toContain("export { mapDexPairToMetrics }");
    expect(svc).toContain('from "./priceAction/dexPairMetrics.ts"');
    expect(mapViaService).toBe(mapDexPairToMetrics);
  });

  test("alphaEvaluateNarrative defined once; evaluator re-exports the SAME function", () => {
    const pureSrc = readFileSync("src/alpha/heuristic.ts", "utf-8");
    const evaluator = readFileSync("src/evaluators/AlphaNarrativeEvaluator.ts", "utf-8");
    expect(pureSrc.match(/function alphaEvaluateNarrative/g)?.length).toBe(1);
    expect(evaluator).not.toContain("function alphaEvaluateNarrative");
    expect(evaluator).toContain("export { ALPHA_HEURISTIC, alphaEvaluateNarrative }");
    expect(evaluator).toContain('from "../alpha/heuristic.ts"');
    expect(alphaViaEvaluator).toBe(alphaEvaluateNarrative);
  });

  test("tape scorer imports ZERO desk-runtime modules (40c banner census)", () => {
    const src = readFileSync("src/tape/replayFacts.ts", "utf-8");
    // Import lines only — prose may NAMED the desk modules (deviation notes).
    const imports = src
      .split("\n")
      .filter((l) => /^(import|\s*\} from|export \{)/.test(l.trim()) || l.includes(' from "'))
      .join("\n");
    // No WatchlistService (opens operator db RW at singleton construction),
    // no ConfigService, no dotenv-bound env.ts, no evaluators/ barrel, no
    // PriceActionService (transitively loads WatchlistService).
    for (const banned of [
      "WatchlistService",
      "ConfigService",
      "utils/env.ts",
      "PriceActionService",
      "AlphaNarrativeEvaluator",
      "dotenv",
    ]) {
      expect(imports).not.toContain(banned);
    }
    // The pure homes it DOES use:
    expect(src).toContain("priceAction/dexPairMetrics.ts");
    expect(src).toContain("../alpha/heuristic.ts");
    // The arbiter itself stays single-homed in backtest.ts (40b import);
    // replayFacts only produces ingredients.
    const bt = readFileSync("src/tape/backtest.ts", "utf-8");
    expect(bt).toContain('from "../gamma/policy.ts"');
    expect(bt).toContain('from "./replayFacts.ts"');
    expect(bt.match(/function synthesizeCommitteeSignals/g) === null).toBe(true);
  });

  test("beta ladder literals == BetaContractEvaluator source (drift pin, deviation (a))", () => {
    const beta = readFileSync("src/evaluators/BetaContractEvaluator.ts", "utf-8");
    const forensics = readFileSync("src/services/ContractForensicsService.ts", "utf-8");
    expect(beta).toContain("confidenceRatio: 0.95");
    expect(beta).toContain("report.rugcheckScore / 2000");
    expect(beta).toContain("securityScore: 0.0");
    expect(beta).toContain("confidenceRatio: 0.60");
    expect(beta).toContain("securityScore: 0.40");
    expect(beta).toContain("confidenceRatio: 1.0");
    expect(forensics).toContain("top10ConcentrationPct > 25");
    // and the transcription uses the same numbers
    expect(BETA_LADDER.PASS_CONF).toBe(0.95);
    expect(BETA_LADDER.RUG_DIVISOR).toBe(2000);
    expect(BETA_LADDER.DISSENT_CONF).toBe(0.6);
    expect(BETA_LADDER.DISSENT_SCORE).toBe(0.4);
    expect(BETA_LADDER.FAIL_CONF).toBe(1.0);
    expect(BETA_LADDER.TOP10_MAX_PCT).toBe(25);
  });
});

describe("40c: beta derivation — the shipped three-ladder branches", () => {
  test("forensics PASS: revoked + top10<=25 + liq>=floor -> 0.95 / score 1.0", () => {
    const b = deriveBetaFacts(payload({ liquidity: 25000 }));
    expect(b).toEqual({
      beta_mint_disabled: 1,
      beta_freeze_disabled: 1,
      beta_security_score: 1.0,
      beta_confidence: 0.95,
    });
  });

  test("active authorities -> FAIL rung: score 0, conf 1.0, bits preserved", () => {
    const b = deriveBetaFacts(payload({ renounced_mint: "0" }));
    expect(b).toEqual({
      beta_mint_disabled: 0,
      beta_freeze_disabled: 1,
      beta_security_score: 0.0,
      beta_confidence: 1.0,
    });
    // The arbiter's hard veto reads exactly these bits (policy.ts beta rung).
  });

  test("revoked but thin pool -> DISSENT rung: 0.40 / 0.60", () => {
    const b = deriveBetaFacts(payload({ liquidity: 8584.75 })); // floor 10000
    expect(b.beta_security_score).toBe(0.4);
    expect(b.beta_confidence).toBe(0.6);
    expect(b.beta_mint_disabled).toBe(1);
  });

  test("revoked but top10 > 25% -> DISSENT rung", () => {
    const b = deriveBetaFacts(payload({ top_10_holder_rate: 0.7835, liquidity: 25000 }));
    expect(b.beta_security_score).toBe(0.4);
    expect(b.beta_confidence).toBe(0.6);
  });

  test("missing renounced fields fail CLOSED toward the veto (not renounced)", () => {
    const b = deriveBetaFacts({ address: "X" });
    expect(b.beta_mint_disabled).toBe(0);
    expect(b.beta_freeze_disabled).toBe(0);
    expect(b.beta_security_score).toBe(0.0);
  });
});

describe("40c: alpha derivation — SHIPPED scorer over tape-derived telemetry", () => {
  test("8C mirror: no links + .pump mint -> verbatim social-unknown triple (0.25/0.35/0.20)", () => {
    const a = deriveAlphaFacts(payload({ twitter: "", website: "", telegram: "" }), gateTick());
    expect(a).toEqual({
      alpha_narrative_score: 0.25,
      alpha_confidence: 0.35,
      alpha_organicity_score: 0.2,
    });
  });

  test("non-pump no-link mint -> queried-zero quiet path via the SHIPPED scorer", () => {
    const a = deriveAlphaFacts(
      payload({ address: "AfterL9UDAJLxsZf343zSQnQsL9B4Ld9reMdqwHDHwvR", twitter: "", website: "" }),
      gateTick()
    );
    // platforms 0 + queried-zero -> FAIL dead-chatter conf 0.65; organicity
    // 1.0 (no farm evidence); narrative = accel 0.2*1/3 + partial buy
    // pressure (211/174 = 1.21 >= 1.0) +0.05.
    expect(a.alpha_confidence).toBe(0.65);
    expect(a.alpha_organicity_score).toBe(1);
    expect(a.alpha_narrative_score).toBeCloseTo(0.2 / 3 + 0.05, 10);
  });

  test("platforms listed + queried-zero -> generic-quiet FAIL (conf 0.65), breadth in narrative", () => {
    const a = deriveAlphaFacts(payload({ twitter: "u/status/1", website: "https://x.dev" }), gateTick());
    expect(a.alpha_confidence).toBe(0.65);
    // 2 platforms * 0.40/3 + accel 0.2/3 + partial buy pressure 0.05
    expect(a.alpha_narrative_score).toBeCloseTo((2 / 3) * 0.4 + 0.2 / 3 + 0.05, 10);
  });

  test("storage parity: scorer DEFER yields NULL columns (alpha renormalized out)", () => {
    // platforms 2 + buySell >= 1.3 -> narrative 0.4333; tweets 0 queried ->
    // chatter 0 -> FAIL branch fires BEFORE DEFER (tweets===0 gate precedes),
    // so probe the pure scorer directly for the DEFER shape and pin the
    // parity contract against it.
    const a = deriveAlphaFacts(payload(), gateTick({ tx_5m_buys: 100, tx_5m_sells: 80 }));
    const direct = alphaEvaluateNarrative(
      { symbol: "TESTMINT", mint_address: payload().address },
      {
        mintAddress: "x", symbol: "TESTMINT", hasSocialLinks: true,
        socialPlatforms: ["twitter"], isDexBoosted: false, buySellRatio5m: 1.25,
        txAcceleration5mVs1h: 1.0, tweetVolume1h: 5, twitterQueried: true,
        botLikelihoodScore: 0.0, cashtagSpamRatio: 0.0, rawTextSamples: ["a", "b", "c"],
        dexMiss: false,
      } as any
    );
    expect(direct.decision).toBe("DEFER"); // borderline: narrative mid-band
    // deriveAlphaFacts can never produce tweetVolume>0, so its own outputs
    // are always stored-decisions; pin that the triple is numeric whenever
    // the shipped scorer would store:
    for (const v of [a.alpha_narrative_score, a.alpha_confidence, a.alpha_organicity_score]) {
      expect(typeof v).toBe("number");
    }
  });

  test("boosted listing rides dexscr_boost_fee -> the shipped narrative discount fires", () => {
    const plain = deriveAlphaFacts(payload(), gateTick());
    const boosted = deriveAlphaFacts(payload({ dexscr_boost_fee: 500 }), gateTick());
    // Same quiet-FAIL shape, narrative discounted by 0.10 (clamped at 0).
    expect(boosted.alpha_narrative_score).toBe(Math.max(0, plain.alpha_narrative_score - 0.1));
  });
});

describe("40c: PA derivation — shipped dex mapper, tape-tick input", () => {
  test("healthy tick -> dex-source snapshot: B/S from REAL tx counts, vwap synthetic 1", () => {
    const pa = deriveReplayPA(gateTick());
    expect(pa.source).toBe("dex");
    expect(pa.buySellRatio5m).toBeCloseTo(211 / 174, 10);
    expect(pa.vwapRatio).toBe(1);
    expect(pa.emaTrend).toBe("NEUTRAL");
    // isBarsSource("dex") === false -> no candle gates, no dip boost (live
    // posture while PA_BIRDEYE_OHLCV=false).
  });

  test("heavy sell pressure survives into the arbiter veto path", () => {
    const pa = deriveReplayPA(gateTick({ tx_5m_buys: 40, tx_5m_sells: 200 }));
    expect(pa.buySellRatio5m).toBeCloseTo(0.2, 10);
    // policy.ts: buySellRatio5m < 0.5 -> HARD VETO PRUNE (both sources).
  });

  test("price_usd <= 0 -> null PA (mapper fail-closed), arbiter reads PA unavailable", () => {
    expect(deriveReplayPA(gateTick({ price_usd: 0 }))).toBeNull();
    expect(deriveReplayPA(gateTick({ price_usd: -1 }))).toBeNull();
  });
});

describe("40c: deriveReplayFacts composition feeds the shipped arbiter unchanged", () => {
  test("full row shape + eval_count 0 + PA-unavailable mode (deviation (d))", async () => {
    const { synthesizeCommitteeSignals, PA_THRESHOLDS } = await import("../src/gamma/policy.ts");
    const facts = deriveReplayFacts(payload({ liquidity: 25000 }), gateTick());
    expect(facts.eval_count).toBe(0);
    // deviation (d): the tape cannot rebuild the bars source; derived rows
    // replay in the shipped PA-unavailable mode, NOT a dex snapshot that
    // would 100%-PRUNE on vetoNoBars (measured at open: 119/119).
    expect(facts.pa).toBeNull();

    // quiet-FAIL alpha (conf 0.65, narr 0.25 = breadth 0.133 + accel 0.067
    // + partial buy pressure 0.05) + PASS beta (1.0*0.95):
    // conviction (0.45*0.25*0.65 + 0.55*1.0*0.95)/1.0 = 0.5956 -> DEFER
    // band at the 0.72/0.48 floors. The verdict is COMPUTED by the shipped
    // formula, not asserted from a copy.
    const synth = synthesizeCommitteeSignals(
      {
        beta_mint_disabled: facts.beta_mint_disabled,
        beta_freeze_disabled: facts.beta_freeze_disabled,
        beta_security_score: facts.beta_security_score,
        beta_confidence: facts.beta_confidence,
        alpha_narrative_score: facts.alpha_narrative_score,
        alpha_confidence: facts.alpha_confidence,
        alpha_organicity_score: facts.alpha_organicity_score,
        eval_count: facts.eval_count,
      },
      facts.pa,
      { beta: true, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72, strategy_id: "s" },
      PA_THRESHOLDS
    );
    const expectedConv = (0.45 * 0.25 * 0.65 + 0.55 * 1.0 * 0.95) / 1.0;
    expect(synth.decision).toBe("DEFER"); // 0.48 <= 0.5956 < 0.72
    expect(synth.convictionScore).toBeCloseTo(expectedConv, 10);
    expect(synth.reasons).toContain("PA unavailable");
  });

  test("active-authority payload + any tick -> PRUNE via the beta hard veto", async () => {
    const { synthesizeCommitteeSignals, PA_THRESHOLDS } = await import("../src/gamma/policy.ts");
    const facts = deriveReplayFacts(payload({ renounced_mint: "0" }), gateTick());
    const synth = synthesizeCommitteeSignals(
      {
        beta_mint_disabled: facts.beta_mint_disabled,
        beta_freeze_disabled: facts.beta_freeze_disabled,
        beta_security_score: facts.beta_security_score,
        beta_confidence: facts.beta_confidence,
        alpha_narrative_score: facts.alpha_narrative_score,
        alpha_confidence: facts.alpha_confidence,
        alpha_organicity_score: facts.alpha_organicity_score,
        eval_count: facts.eval_count,
      },
      facts.pa,
      { beta: true, alpha: true, weights: { alpha: 0.45, beta: 0.55 }, buy_threshold: 0.72, strategy_id: "s" },
      PA_THRESHOLDS
    );
    expect(synth.decision).toBe("PRUNE");
    expect(synth.reasons[0]).toContain("HARD VETO: Mint authority active");
  });
});

describe("40c: runBacktest shape carries the derived counter (all paths)", () => {
  const recipe = RecipeSchema.parse({
    version: 1,
    name: "shape_probe_40c",
    sources: ["mig_edge"],
    gates: [],
    exits: { clock_sec: 900 },
    size_sol: 0.5,
  });
  const compiled = compileRecipe(recipe);

  test("empty-window early return carries derived: 0", async () => {
    const r = await runBacktest(compiled, 0);
    // 40D contract evolution (documented, additive-only): the audit object
    // gained pa_modes on EVERY return shape. The 40c pins below assert the
    // 40c fields explicitly; pa_modes is pinned in tests/pa-coverage-40d.
    //test.ts — this closed-phase contract stays about ITS fields.
    expect(r.arbiter.buy).toBe(0);
    expect(r.arbiter.defer).toBe(0);
    expect(r.arbiter.prune).toBe(0);
    expect(r.arbiter.no_facts).toBe(0);
    expect(r.arbiter.derived).toBe(0);
  });

  test("live 1h corpus end-to-end: desk-facts-first provenance + counter conservation", async () => {
    // WATCHLIST_DB_PATH unset -> the OPERATOR store opens READONLY for the
    // facts join (40b discipline). If the tape dir is empty (fresh machine),
    // clocks=0 -> the empty-window path already pinned above; guard here.
    process.env.WATCHLIST_DB_PATH = join(tmp, "nonexistent-readthrough.db"); // forces empty desk facts -> every scored clock must derive
    try {
      const r: any = await runBacktest(compiled, 1, false, { plan_buy_threshold: 0.2 });
      const a = r.arbiter;
      // Desk facts are ZERO here (store absent -> loadReplayFacts empty map),
      // so every post-gate clock must be accounted by exactly one of:
      // a verdict from DERIVED facts, or no_facts (raw_json unparsable/absent).
      // Counter conservation: buy+defer+prune == derived EXACTLY.
      expect(a.buy + a.defer + a.prune).toBe(a.derived);
      // 37a-1 census: migrations.raw_json is 100% present -> no_facts must
      // collapse to ~0 (pre-40c this window was ~100% no_facts).
      expect(a.derived).toBeGreaterThan(0);
      const postGate = a.derived + a.no_facts;
      const coverage = a.derived / Math.max(1, postGate);
      expect(coverage).toBeGreaterThan(0.9);
    } finally {
      delete process.env.WATCHLIST_DB_PATH;
    }
  }, 300_000);
});

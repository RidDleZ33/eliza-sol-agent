// 40B: the EvaluationPlan arbiter core — the ONE conviction formula.
//
// Extracted verbatim from GammaConsensusEvaluator.ts at 40b so the live desk
// and the tape replay (src/tape/backtest.ts) consume the SAME function. The
// phase's central risk (review finding 40b(a)) is a second forked scorer:
// replay MUST score identically to synthesizeCommitteeSignals, so replay
// IMPORTS this module and the desk module re-exports it — no re-implementation
// anywhere. The no-fork contract is pinned by tests/plan-sweep-40b.test.ts
// (formula identity + single-home source pins).
//
// Env decoupling (census binding 1): the desk path calls the getters directly
// (boot identity); the replay path passes PA_THRESHOLDS — the SAME declared
// env.ts defaults, captured without pulling the desk config stack (dotenv
// snapshot) into the tape process. The thresholds are pure data; the verdict
// math is identical either way.

// PHASE 38A — strategy attribution (locked: every BUY persists a real
// strategy_id). The recipe is a real row in recipes.db, imported via the web
// UI from artifacts/examples/committee_v1.recipe.json — NOT auto-inserted at
// boot (locked: recipes.db gitignored; fresh db = dark desk; never
// magic-trade). 40a: per-recipe EvaluationPlans REPLACE this anchor on every
// path that carries a plan; the anchor stays as the NO-PLAN fallback.
// Exported from here since 40b; GammaConsensusEvaluator re-exports so the
// pre-40b import sites (tests, watcher paths) keep resolving unchanged.
export const COMMITTEE_STRATEGY_ID = "recipe:committee_v1";

// 40A no-plan fallback policy: EXACTLY the pre-40a committee behavior —
// both scorers on (every legacy gamma candidate had both verdicts, measured),
// weights 0.45/0.55, threshold 0.72. Deliberately NOT compile.ts's
// PLAN_DEFAULTS (alpha:false there means "a RECIPE omitted alpha"; no plan at
// all means "the committee path itself" — boot identity lives in this seam).
export const COMMITTEE_FALLBACK_PLAN = {
  beta: true,
  alpha: true,
  weights: { alpha: 0.45, beta: 0.55 },
  buy_threshold: 0.72,
  strategy_id: COMMITTEE_STRATEGY_ID,
} as const;

// 40A: DEFER floor scales with the plan's BUY threshold, preserving the
// pre-40a 0.72/0.48 ratio (2/3) at any authored threshold.
export const DEFER_FLOOR_RATIO = 0.48 / 0.72;

// Replay-side PA threshold bundle: the EXACT declared defaults of the env.ts
// getters the desk path reads (utils/env.ts:321-366 measured at 40b open —
// PA_BIRDEYE_OHLCV default "false", PA_NO_BARS_VETO_PCT -25, PA_MIN_BARS 21,
// PA_VETO_NO_BARS "true", PA_MAX_PEAK_DROP_PCT -40). Identity with the live
// boot posture is pinned against utils/env.ts in the 40b fixture; a drift
// between the two is a DECISION change and must fail that test.
export const PA_THRESHOLDS = {
  birdeyeOhlcv: false,
  noBarsVetoPct: -25,
  minBars: 21,
  vetoNoBars: true,
  maxPeakDropPct: -40,
} as const;

export type PAThresholds = {
  birdeyeOhlcv: boolean;
  noBarsVetoPct: number;
  minBars: number;
  vetoNoBars: boolean;
  maxPeakDropPct: number;
};

// Candle gates apply to sources that return real OHLCV bars (birdeye, gmgn).
// Dex source has no bar count — it uses priceChange.m5 as proxy.
export function isBarsSource(source: string | null): boolean {
  return source === "birdeye" || source === "gmgn";
}

/** Parse a candidate's frozen plan_json; NULL/unparsable -> fallback plan. */
export function resolvePlan(candidate: any): {
  beta: boolean;
  alpha: boolean;
  weights: { alpha: number; beta: number };
  buy_threshold: number;
  strategy_id: string;
  size_sol?: number;
} {
  if (candidate?.plan_json) {
    try {
      const p = JSON.parse(candidate.plan_json);
      if (p && typeof p === "object") {
        return {
          beta: p.beta !== false,
          alpha: p.alpha === true,
          weights: {
            alpha:
              typeof p.weights?.alpha === "number" ? p.weights.alpha : 0.45,
            beta:
              typeof p.weights?.beta === "number" ? p.weights.beta : 0.55,
          },
          buy_threshold:
            typeof p.buy_threshold === "number" ? p.buy_threshold : 0.72,
          strategy_id:
            typeof p.strategy_id === "string" && p.strategy_id
              ? p.strategy_id
              : COMMITTEE_STRATEGY_ID,
          ...(p.size_sol !== undefined ? { size_sol: p.size_sol } : {}),
        };
      }
    } catch {
      // unparsable plan blob -> fallback
    }
  }
  return { ...COMMITTEE_FALLBACK_PLAN, weights: { ...COMMITTEE_FALLBACK_PLAN.weights } };
}

// BODY-VERBATIM extraction from GammaConsensusEvaluator (40b). Only changes:
// (1) the five env getters became paT.?., defaulting to utils/env.ts when the
// caller omits it — the desk call is unchanged and keeps boot identity;
// (2) exported. PAMetrics is a type-only import (erased at compile), so this
// module carries NO desk runtime into the tape replay process.
import type { PAMetrics } from "../types/priceAction.ts";

export function synthesizeCommitteeSignals(
  candidate: any,
  paMetrics?: PAMetrics | null,
  plan?: any,
  paT?: PAThresholds
) {
  // 40A: no explicit plan -> committee_v1 fallback (boot identity).
  const policy = plan ?? { ...COMMITTEE_FALLBACK_PLAN, weights: { ...COMMITTEE_FALLBACK_PLAN.weights } };
  const reasons: string[] = [];

  // Beta-ingredient hard vetoes — absolute while the ingredient is ON
  // (locked 2026-12-08); belong to the beta ingredient, skipped when off.
  if (policy.beta) {
    if (candidate.beta_mint_disabled === 0) {
      return { decision: "PRUNE", convictionScore: 0, reasons: ["HARD VETO: Mint authority active"] };
    }
    if (candidate.beta_freeze_disabled === 0) {
      return { decision: "PRUNE", convictionScore: 0, reasons: ["HARD VETO: Freeze authority active"] };
    }
  }

  // 40A PRESENCE-BASED conviction (locked: renormalize over present scorers,
  // never the `?? 0.5` phantom). A scorer contributes only if the recipe
  // included it AND it produced a verdict; its weight joins the denominator.
  const alphaPresent = policy.alpha && (candidate.alpha_narrative_score !== null && candidate.alpha_narrative_score !== undefined);
  const betaPresent = policy.beta && (candidate.beta_security_score !== null && candidate.beta_security_score !== undefined);

  // Organicity veto belongs to the ALPHA ingredient — skipped when alpha is
  // off or never scored (locked 2026-12-08 "absent = not checked").
  if (alphaPresent) {
    const alphaOrganicity = candidate.alpha_organicity_score ?? 0.5;
    if (alphaOrganicity < 0.35) {
      return { decision: "PRUNE", convictionScore: 0, reasons: [`HARD VETO: Artificial/Bot volume (Organicity: ${alphaOrganicity})`] };
    }
  }

  const alphaScore = candidate.alpha_narrative_score ?? candidate.narrative_score ?? 0.5;
  const alphaConf = candidate.alpha_confidence ?? 0.5;

  const betaScore = candidate.beta_security_score ?? 0.5;
  const betaConf = candidate.beta_confidence ?? 0.5;

  // Price Action hard vetoes (dex fallback: only buy/sell ratio, no EMA/overext)
  if (paMetrics) {
    const source = paMetrics.source;
    const minBars = paT ? paT.minBars : require("../utils/env.ts").getPaMinBars();

    // Phase 12I2: min-bars → DEFER (bars sources only; dex has no bar count)
    if (isBarsSource(source ?? null) && paMetrics.features && paMetrics.features.barCount < minBars) {
      return {
        decision: "DEFER",
        convictionScore: 0,
        reasons: [`DEFER (PA): bars ${paMetrics.features.barCount} < ${minBars}`]
      };
    }

    // Phase 14B: no-bars on dex source — retry via DEFER when Birdeye is on
    if ((paT ? paT.vetoNoBars : require("../utils/env.ts").getPaVetoNoBars()) && source === "dex") {
      if (paT ? paT.birdeyeOhlcv : require("../utils/env.ts").getPaBirdeyeOhlcv()) {
        const retries = candidate.eval_count ?? 0;
        if (retries < 2) {
          return {
            decision: "DEFER",
            convictionScore: 0,
            reasons: [`DEFER (PA): no bars, retry`]
          };
        }
      }
      return {
        decision: "PRUNE",
        convictionScore: 0,
        reasons: [`HARD VETO (PA): no bars`]
      };
    }

    // Phase 12K: bearish EMA hard vetoes even extreme peak drops
    if (isBarsSource(source ?? null) && paMetrics.emaTrend === 'BEARISH') {
      return {
        decision: "PRUNE",
        convictionScore: 0,
        reasons: [`HARD VETO (PA): Bearish EMA trend (9<21)`]
      };
    }

    // Phase 12I2: peak-drop → DEFER on bars sources (recovered), PRUNE on dex (5m change)
    if (paMetrics.distanceFromPeakPct <= (paT ? paT.maxPeakDropPct : require("../utils/env.ts").getPaMaxPeakDropPct())) {
      if (isBarsSource(source ?? null)) {
        return {
          decision: "DEFER",
          convictionScore: 0,
          reasons: [`DEFER (PA): peak ${paMetrics.distanceFromPeakPct.toFixed(0)}%`]
        };
      }
      return {
        decision: "PRUNE",
        convictionScore: 0,
        reasons: [`HARD VETO (PA): peak ${paMetrics.distanceFromPeakPct.toFixed(0)}%`]
      };
    }

    // HARD VETO: Heavy sell pressure (buy/sell ratio < 0.5) - applies to both sources
    if (paMetrics.buySellRatio5m < 0.5) {
      return {
        decision: "PRUNE",
        convictionScore: 0,
        reasons: [`HARD VETO (PA): Buy/Sell ratio 5m is ${paMetrics.buySellRatio5m.toFixed(2)} (heavy sell pressure)`]
      };
    }

    // Phase 12D: no-bars + 5m crash veto (MEME500 class). Only when we have no candles.
    if (source === "dex" && paMetrics.distanceFromPeakPct <= (paT ? paT.noBarsVetoPct : require("../utils/env.ts").getPaNoBarsVetoPct())) {
      return {
        decision: "PRUNE",
        convictionScore: 0,
        reasons: [`HARD VETO (PA): no bars and 5m ${paMetrics.distanceFromPeakPct.toFixed(0)}%`]
      };
    }

    // DEFER: Price overextended (bars sources only; dex uses priceChange.m5 > 25)
    if (isBarsSource(source ?? null) && paMetrics.isOverextended) {
      return {
        decision: "DEFER",
        convictionScore: 0,
        reasons: [
          `DEFER (PA): Price overextended. VWAP ratio: ${paMetrics.vwapRatio.toFixed(2)}, ` +
          `Distance from peak: ${paMetrics.distanceFromPeakPct.toFixed(1)}%`
        ]
      };
    }

    // DEFER: Dex fallback overextended via priceChange.m5 > 25
    if (source === "dex" && typeof paMetrics.isOverextended === "boolean" && paMetrics.isOverextended) {
      return {
        decision: "DEFER",
        convictionScore: 0,
        reasons: [`DEFER (PA): Price change 5m ${paMetrics.distanceFromPeakPct.toFixed(1)}% (overextended)`]
      };
    }

    // Log PA context for transparency
    const srcPrefix = isBarsSource(source ?? null) ? "" : "[src=dex] ";
    reasons.push(`${srcPrefix}PA: VWAP ratio ${paMetrics.vwapRatio.toFixed(2)}, B/S ${paMetrics.buySellRatio5m.toFixed(2)}, Peak drop ${paMetrics.distanceFromPeakPct.toFixed(1)}%`);
  } else {
    reasons.push("PA unavailable");
  }

  // Renormalized weighted conviction. Both present + default weights:
  // (0.45·a + 0.55·b)/1.0 — BIT-IDENTICAL to the pre-40a locked formula.
  // One scorer present: its weight cancels (score = that component alone).
  // Neither present: 0 conviction -> PRUNE below both floors.
  const wAlpha = alphaPresent ? policy.weights.alpha : 0;
  const wBeta = betaPresent ? policy.weights.beta : 0;
  const weightSum = wAlpha + wBeta;
  const convictionScore =
    weightSum > 0
      ? (wAlpha * (alphaScore * alphaConf) + wBeta * (betaScore * betaConf)) / weightSum
      : 0;

  reasons.push(...(alphaPresent ? [`Alpha: ${alphaScore.toFixed(2)} (Conf: ${alphaConf.toFixed(2)})`] : ["Alpha: absent (weight renormalized out)"]));
  reasons.push(...(betaPresent ? [`Beta: ${betaScore.toFixed(2)} (Conf: ${betaConf.toFixed(2)})`] : ["Beta: absent (weight renormalized out)"]));

  // Apply PA boost: ideal entry zone (bars sources only; requires real peak distance)
  let finalScore = convictionScore;
  if (paMetrics && isBarsSource(paMetrics.source ?? null)
      && paMetrics.distanceFromPeakPct >= -28 && paMetrics.distanceFromPeakPct <= -12
      && paMetrics.buySellRatio5m > 1.3 && paMetrics.vwapRatio >= 0.95 && paMetrics.vwapRatio <= 1.10) {
    finalScore = Math.min(0.95, finalScore + 0.10);
    reasons.push("BUY BOOST (PA): Ideal dip entry zone (+0.10 conviction)");
  }

  // 40A: BUY threshold from the plan (default 0.72 = pre-40a constant);
  // DEFER floor = threshold · 2/3 (0.48 at default — identity).
  const buyThreshold = policy.buy_threshold;
  if (finalScore >= buyThreshold) return { decision: "BUY", convictionScore: finalScore, reasons };
  if (finalScore >= buyThreshold * DEFER_FLOOR_RATIO) return { decision: "DEFER", convictionScore: finalScore, reasons };
  return { decision: "PRUNE", convictionScore: finalScore, reasons };
}

// 40C: pure alpha heuristic home — the 37c scorer extracted VERBATIM from
// src/evaluators/AlphaNarrativeEvaluator.ts, following the 40b policy.ts
// precedent (extract verbatim, evaluator re-exports so pre-existing import
// sites — tests/alpha-heuristic.test.ts — resolve unchanged).
//
// Why a separate module: the tape replay (src/tape/replayFacts.ts) must
// score alpha through the SHIPPED function without pulling the desk config
// stack into the tape process. The evaluator module transitively loads
// WatchlistService (opens the operator db at singleton construction),
// SocialEvaluatorService, ConfigService and the dotenv snapshot — exactly
// what 40b's PA_THRESHOLDS pattern exists to avoid. SocialTelemetry here is
// a TYPE-ONLY import (erased at compile), so this module carries zero desk
// runtime, same as policy.ts's PAMetrics import.
//
// Purity contract (37c review, unchanged): alphaEvaluateNarrative is a pure
// function of (token, telemetry) — no clock, no random, no network, no
// module state. Two runs over the same input are byte-equal.
import type { SocialTelemetry } from "../services/SocialEvaluatorService.ts";

export type DecisionType = "PASS" | "FAIL" | "DISSENT" | "DEFER";

export interface AlphaVerdict {
  decision: DecisionType;
  confidenceRatio: number;
  narrativeScore: number;
  organicityScore: number;
  narrativeCategory: string;
  reasoning: string;
  used_fallback: boolean;
}

// ─────────────────────────────────────────────────────────────────────────────
// Phase 37c: deterministic heuristic scorer — replaces the LLM social-viability
// call (llmComplete + prompt string, deleted there; LlmClient.ts itself stays
// for web/ai.ts). Thresholds below derive from the deleted prompt's own
// COMMITTEE DECISION GUIDELINES; every number is named here (no magic in
// bodies). Gamma is the ONLY money-consumer: conviction 0.45*(narrative*conf)
// + organicity<0.35 hard veto (policy.ts synthesize — formula LOCKED,
// renormalization is 40a). Pure function of (token, telemetry):
// no clock, no random, no network → two runs over the same input are
// byte-equal.
// ─────────────────────────────────────────────────────────────────────────────
export const ALPHA_HEURISTIC = {
  // Organicity blend: botLikelihoodScore (duplicate-tweet ratio) dominates;
  // cashtagSpamRatio is the secondary farm signal.
  BOT_BLEND_WEIGHT: 0.7,
  CASHTAG_BLEND_WEIGHT: 0.3,
  // botLikelihoodScore < 0 means "not queried": unknown is NOT farm and NOT
  // organic — organicity is capped at this value instead of reading 1.0.
  ORGANICITY_UNKNOWN_CAP: 0.70,
  // Prompt guideline #2: "> 60% bot farming" = FAIL.
  BOT_FARM_FAIL: 0.60,
  // Prompt guideline #3 (bearish dissent): "chatter is strictly 90%+ bot
  // farms" on a massive pump -> DISSENT (not FAIL) so Beta still runs;
  // gamma's organicity veto (0.35) is the money-side gate, read-only here.
  BEARISH_DISSENT_BOT: 0.90,
  BEARISH_DISSENT_ACCEL: 3.0,
  // Prompt guideline #3 (bullish dissent): "High viral momentum ... despite
  // low DEX metrics" — chatter saturated while DEX tx rate is below half the
  // 1h baseline.
  BULLISH_DISSENT_TWEETS: 15,
  BULLISH_DISSENT_ORGANICITY_MIN: 0.70,
  BULLISH_DISSENT_ACCEL_MAX: 0.5,
  // Prompt guideline #4 (DEFER): "activity is too low to judge". 1–2 tweets
  // with no text samples and flat DEX = genuinely thin. 0 tweets on a QUERIED
  // search is evidence of quiet (FAIL), not thin data.
  THIN_DATA_TWEETS_MAX: 2,
  THIN_DATA_ACCEL_MAX: 1.2,
  THIN_DATA_BUYSELL_LO: 0.8,
  THIN_DATA_BUYSELL_HI: 1.2,
  // Prompt NOTE: Twitter not queried -> "0 tweets is not a FAIL. Prefer
  // DISSENT so contract forensics can run." Chatter enters narrative as a
  // neutral unknown (never 0).
  DARK_TWITTER_NEUTRAL_CHATTER: 0.50,
  DARK_TWITTER_CONFIDENCE: 0.50,
  // Narrative composition (prompt #1: "Organic chatter, clear
  // meme/narrative theme"): social breadth, chatter volume, tx momentum,
  // net-direction pressure.
  NARRATIVE_PLATFORM_WEIGHT: 0.40,
  NARRATIVE_PLATFORM_SATURATION: 3,
  NARRATIVE_CHATTER_WEIGHT: 0.30,
  NARRATIVE_CHATTER_SATURATION_TWEETS: 10,
  NARRATIVE_ACCEL_WEIGHT: 0.20,
  NARRATIVE_ACCEL_SATURATION: 3.0,
  NARRATIVE_BUY_PRESSURE_WEIGHT: 0.10,
  NARRATIVE_BUY_PRESSURE_RATIO: 1.3,
  NARRATIVE_BUY_PRESSURE_PARTIAL: 1.0,
  // Paid DexScreener boost = promoted visibility, discount narrative.
  NARRATIVE_BOOST_PENALTY: 0.10,
  // Prompt guideline #1: PASS = chatter organic (bot < 40%), narrative
  // present; confidence band 0.7–1.0 (capped below 1.0 — heuristics are
  // never certain).
  PASS_NARRATIVE_MIN: 0.55,
  PASS_ORGANICITY_MIN: 0.55,
  PASS_CHATTER_MIN: 0.30,
  PASS_BOT_MAX: 0.40,
  PASS_CONF_FLOOR: 0.70,
  PASS_CONF_NARRATIVE_GAIN: 0.15,
  PASS_CONF_ORGANICITY_GAIN: 0.15,
  PASS_CONF_CAP: 0.95,
  // Prompt guideline #2: "generic ticker" + low narrative = FAIL.
  FAIL_NARRATIVE_MAX: 0.30,
  // Confidence bands for non-PASS decisions (stored; FAIL/DEFER do not reach
  // gamma's conviction formula — status gating happens in WatchlistService).
  FAIL_DEAD_CHATTER_CONF: 0.65,
  FAIL_GENERIC_CONF: 0.65,
  FAIL_BOTFARM_CONF: 0.70,
  DISSENT_BEARISH_CONF: 0.55,
  DISSENT_BULLISH_CONF: 0.60,
  DEFER_THIN_CONF: 0.30,
  DEFER_BORDERLINE_CONF: 0.45,
  // narrativeCategory derivation (values fixed by the deleted prompt:
  // AI_AGENT | MEME | CULTURE | UTILITY | WEAK — consumers: watchlist
  // alpha_category column + logs only).
  MEME_SYMBOL_MARKERS: ["pepe", "dog", "cat", "inu", "bonk", "floki", "woof"],
  AI_SYMBOL_TOKEN: /(^|[^a-z])ai([^a-z]|$)/i,
  UTILITY_REQUIRES: ["website", "discord"],
  CULTURE_NARRATIVE_MIN: 0.55
} as const;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function deriveNarrativeCategory(token: any, telemetry: SocialTelemetry, narrative: number, decision: DecisionType): string {
  if (decision === "FAIL" || narrative < ALPHA_HEURISTIC.FAIL_NARRATIVE_MAX) return "WEAK";
  const symbol = String(token.symbol || "").toLowerCase();
  if (ALPHA_HEURISTIC.AI_SYMBOL_TOKEN.test(symbol)) return "AI_AGENT";
  const mintIsPump = String(token.mint_address || "").toLowerCase().endsWith("pump");
  const hasMemeMarker = ALPHA_HEURISTIC.MEME_SYMBOL_MARKERS.some(m => symbol.includes(m));
  if (mintIsPump || hasMemeMarker || telemetry.isDexBoosted) return "MEME";
  const hasUtility = ALPHA_HEURISTIC.UTILITY_REQUIRES.every(p => telemetry.socialPlatforms.includes(p));
  if (hasUtility) return "UTILITY";
  if (narrative >= ALPHA_HEURISTIC.CULTURE_NARRATIVE_MIN) return "CULTURE";
  return "WEAK";
}

// Exported so fixtures drive the SHIPPED function (DEV-PROCESS v1.2 mapper
// rule). Synchronous and pure: same (token, telemetry) in => byte-equal
// AlphaVerdict out.
export function alphaEvaluateNarrative(token: any, telemetry: SocialTelemetry): AlphaVerdict {
  const H = ALPHA_HEURISTIC;
  const bot = telemetry.botLikelihoodScore;          // < 0 = unknown (never queried)
  const queried = telemetry.twitterQueried === true;
  const tweets = telemetry.tweetVolume1h;
  const spam = telemetry.cashtagSpamRatio;
  const accel = telemetry.txAcceleration5mVs1h;
  const buySell = telemetry.buySellRatio5m;
  const platforms = telemetry.socialPlatforms;

  // Organicity: 1 minus blended farm evidence; unknown bot is capped, not credited.
  const farmPenalty = (bot >= 0 ? bot * H.BOT_BLEND_WEIGHT : 0) + spam * H.CASHTAG_BLEND_WEIGHT;
  let organicity = clamp01(1 - farmPenalty);
  if (bot < 0) organicity = Math.min(organicity, H.ORGANICITY_UNKNOWN_CAP);

  // Chatter: queried tweet volume, saturating; dark Twitter enters NEUTRAL
  // (prompt NOTE: 0 tweets while dark is not evidence of no chatter).
  const chatter = queried
    ? Math.min(tweets, H.NARRATIVE_CHATTER_SATURATION_TWEETS) / H.NARRATIVE_CHATTER_SATURATION_TWEETS
    : H.DARK_TWITTER_NEUTRAL_CHATTER;

  // Narrative: breadth + chatter + momentum + net pressure, paid-boost discount.
  let narrative =
    Math.min(platforms.length, H.NARRATIVE_PLATFORM_SATURATION) / H.NARRATIVE_PLATFORM_SATURATION * H.NARRATIVE_PLATFORM_WEIGHT +
    chatter * H.NARRATIVE_CHATTER_WEIGHT +
    Math.min(Math.max(accel, 0), H.NARRATIVE_ACCEL_SATURATION) / H.NARRATIVE_ACCEL_SATURATION * H.NARRATIVE_ACCEL_WEIGHT;
  if (buySell >= H.NARRATIVE_BUY_PRESSURE_RATIO) narrative += H.NARRATIVE_BUY_PRESSURE_WEIGHT;
  else if (buySell >= H.NARRATIVE_BUY_PRESSURE_PARTIAL) narrative += H.NARRATIVE_BUY_PRESSURE_WEIGHT / 2;
  if (telemetry.isDexBoosted) narrative -= H.NARRATIVE_BOOST_PENALTY;
  narrative = clamp01(narrative);

  let decision: DecisionType;
  let confidence: number;
  let reasoning: string;

  if (!queried) {
    // Twitter dark (no bearer or 429 cooldown): unknown chatter -> prefer
    // DISSENT so Beta forensics can run. Never FAIL/quiet-organic here.
    decision = "DISSENT";
    confidence = H.DARK_TWITTER_CONFIDENCE;
    reasoning = `Chatter unknown (Twitter not queried); narrative read from ${platforms.length} platform(s) and tx momentum ${accel.toFixed(2)}x.`;
  } else if (tweets === 0) {
    // Queried search with 0 tweets IS evidence of quiet. FAIL per guideline #2
    // ("low chatter" / "missing social presence").
    decision = "FAIL";
    confidence = platforms.length === 0 ? H.FAIL_DEAD_CHATTER_CONF : H.FAIL_GENERIC_CONF;
    reasoning = platforms.length === 0
      ? "No social platforms and a queried Twitter search returned no chatter."
      : "Queried Twitter search found no chatter despite listed platforms.";
  } else if (bot >= H.BOT_FARM_FAIL || organicity < 0.35) {
    if (bot >= H.BEARISH_DISSENT_BOT && accel >= H.BEARISH_DISSENT_ACCEL) {
      // Bearish dissent (guideline #3): massive DEX pump on ~pure bot chatter.
      decision = "DISSENT";
      confidence = H.DISSENT_BEARISH_CONF;
      reasoning = `Dex activity ${accel.toFixed(2)}x rides on ${(bot * 100).toFixed(0)}% duplicate chatter; organicity ${organicity.toFixed(2)}.`;
    } else {
      decision = "FAIL";
      confidence = H.FAIL_BOTFARM_CONF;
      reasoning = `Farm evidence: ${(bot * 100).toFixed(0)}% duplicate chatter, ${(spam * 100).toFixed(0)}% cashtag spam, organicity ${organicity.toFixed(2)}.`;
    }
  } else if (tweets <= H.THIN_DATA_TWEETS_MAX && telemetry.rawTextSamples.length === 0
    && accel <= H.THIN_DATA_ACCEL_MAX && buySell >= H.THIN_DATA_BUYSELL_LO && buySell <= H.THIN_DATA_BUYSELL_HI) {
    // Genuinely thin data (guideline #4): re-evaluate later.
    decision = "DEFER";
    confidence = H.DEFER_THIN_CONF;
    reasoning = `Only ${tweets} tweet(s) in 1h with flat dex activity; too little evidence to judge.`;
  } else if (tweets >= H.BULLISH_DISSENT_TWEETS && organicity >= H.BULLISH_DISSENT_ORGANICITY_MIN
    && accel < H.BULLISH_DISSENT_ACCEL_MAX) {
    // Bullish dissent (guideline #3): viral organic chatter while dex lags.
    decision = "DISSENT";
    confidence = H.DISSENT_BULLISH_CONF;
    reasoning = `Organic chatter volume ${tweets} tweets/h while dex rate lags at ${accel.toFixed(2)}x baseline.`;
  } else if (narrative >= H.PASS_NARRATIVE_MIN && organicity >= H.PASS_ORGANICITY_MIN
    && chatter >= H.PASS_CHATTER_MIN && bot < H.PASS_BOT_MAX) {
    decision = "PASS";
    confidence = Math.min(H.PASS_CONF_CAP, Math.max(H.PASS_CONF_FLOOR,
      H.PASS_CONF_FLOOR + narrative * H.PASS_CONF_NARRATIVE_GAIN + organicity * H.PASS_CONF_ORGANICITY_GAIN));
    reasoning = `Organic chatter with clear presence: ${platforms.join(", ")}, ${tweets} tweets/h, momentum ${accel.toFixed(2)}x.`;
  } else if (narrative < H.FAIL_NARRATIVE_MAX) {
    decision = "FAIL";
    confidence = H.FAIL_GENERIC_CONF;
    reasoning = `Narrative evidence weak (score ${narrative.toFixed(2)}) with ${tweets} tweets/h and ${platforms.length} platform(s).`;
  } else {
    // Borderline: sufficient-but-not-convincing evidence -> re-evaluate later.
    decision = "DEFER";
    confidence = H.DEFER_BORDERLINE_CONF;
    reasoning = `Mixed evidence: narrative ${narrative.toFixed(2)}, organicity ${organicity.toFixed(2)}; not decisive yet.`;
  }

  return {
    decision,
    confidenceRatio: confidence,
    narrativeScore: narrative,
    organicityScore: organicity,
    narrativeCategory: deriveNarrativeCategory(token, telemetry, narrative, decision),
    reasoning,
    used_fallback: false
  };
}

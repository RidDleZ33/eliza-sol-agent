// Phase 37c: deterministic alpha heuristic scorer. Fixtures drive the SHIPPED
// alphaEvaluateNarrative (DEV-PROCESS v1.2 mapper rule), no network, no clock,
// no LLM. Gamma (the ONLY money-consumer) is verified through its LOCKED
// conviction formula: 0.45*(alphaScore*alphaConf) + 0.55*(betaScore*betaConf),
// organicity < 0.35 hard veto, BUY >= 0.72 (GammaConsensusEvaluator.ts:205-336).
import { describe, expect, test } from "bun:test";
import { alphaEvaluateNarrative, ALPHA_HEURISTIC } from "../src/evaluators/AlphaNarrativeEvaluator.ts";
import type { SocialTelemetry } from "../src/services/SocialEvaluatorService.ts";

function telemetry(partial: Partial<SocialTelemetry>): SocialTelemetry {
  return {
    mintAddress: "MintX111111111111111111111111",
    symbol: "TEST",
    hasSocialLinks: false,
    socialPlatforms: [],
    isDexBoosted: false,
    buySellRatio5m: 1.0,
    txAcceleration5mVs1h: 1.0,
    tweetVolume1h: 0,
    twitterQueried: false,
    botLikelihoodScore: 0.0,
    cashtagSpamRatio: 0.0,
    rawTextSamples: [],
    dexMiss: false,
    ...partial
  };
}

// The locked gamma formula (read-only mirror; never modified in 37c) so the
// acceptance criterion "gamma behavior" is asserted, not assumed.
function gammaConviction(v: { narrativeScore: number; confidenceRatio: number }, betaScore: number, betaConf: number): number {
  return 0.45 * (v.narrativeScore * v.confidenceRatio) + 0.55 * (betaScore * betaConf);
}

describe("alpha heuristic scorer (37c)", () => {
  test("hot-organic token -> PASS, clears gamma 0.72 with strong beta, no veto", () => {
    const token = { symbol: "DOGE", mint_address: "AbCdEf...pump" };
    const t = telemetry({
      symbol: "DOGE",
      hasSocialLinks: true,
      socialPlatforms: ["twitter", "telegram", "website"],
      twitterQueried: true,
      tweetVolume1h: 12,
      botLikelihoodScore: 0.1,
      cashtagSpamRatio: 0.0,
      txAcceleration5mVs1h: 2.5,
      buySellRatio5m: 1.5,
      rawTextSamples: ["a", "b", "c"]
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.decision).toBe("PASS");
    expect(v.used_fallback).toBe(false);
    expect(v.organicityScore).toBeGreaterThanOrEqual(0.55);
    expect(v.organicityScore).toBeGreaterThanOrEqual(0.35); // no gamma veto
    expect(v.confidenceRatio).toBeGreaterThanOrEqual(0.7);   // prompt band 0.7-1.0
    // BUY-eligible conviction with a strong beta row (0.9/0.9)
    expect(gammaConviction(v, 0.9, 0.9)).toBeGreaterThanOrEqual(0.72);
    expect(v.narrativeCategory).toBe("MEME"); // pump mint -> meme narrative
  });

  test("bot-farm token -> organicity < 0.35 (gamma HARD VETO path)", () => {
    const token = { symbol: "FARM", mint_address: "FarmMint1111111111111111111" };
    const t = telemetry({
      symbol: "FARM",
      hasSocialLinks: true,
      socialPlatforms: ["twitter", "website"],
      twitterQueried: true,
      tweetVolume1h: 20,
      botLikelihoodScore: 0.9, // prompt: >60% bot farming = FAIL
      cashtagSpamRatio: 0.2,
      txAcceleration5mVs1h: 1.5,
      buySellRatio5m: 1.1,
      rawTextSamples: ["same", "same", "same"]
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.organicityScore).toBeLessThan(0.35); // gamma vetoes on this number
    expect(["FAIL", "DISSENT"]).toContain(v.decision);
  });

  test("bearish dissent: massive pump on ~pure bot chatter -> DISSENT, still sub-veto organicity", () => {
    const token = { symbol: "PUMPED", mint_address: "PumpMint111111111111111111" };
    const t = telemetry({
      symbol: "PUMPED",
      hasSocialLinks: true,
      socialPlatforms: ["twitter"],
      twitterQueried: true,
      tweetVolume1h: 18,
      botLikelihoodScore: 0.95,
      cashtagSpamRatio: 0.1,
      txAcceleration5mVs1h: 4.0, // massive volume pump
      buySellRatio5m: 2.0,
      rawTextSamples: ["x".repeat(5), "x".repeat(5)]
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.decision).toBe("DISSENT"); // guideline #3 bearish dissent
    expect(v.organicityScore).toBeLessThan(0.35);
  });

  test("dead-social token (queried, 0 tweets) -> FAIL; queried-zero IS evidence of quiet", () => {
    const token = { symbol: "DEAD", mint_address: "DeadMint1111111111111111111" };
    const t = telemetry({
      symbol: "DEAD",
      hasSocialLinks: true,
      socialPlatforms: ["website"],
      twitterQueried: true, // genuinely queried
      tweetVolume1h: 0,     // and found nothing
      botLikelihoodScore: 0.0,
      txAcceleration5mVs1h: 0.8,
      rawTextSamples: []
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.decision).toBe("FAIL");
    expect(v.narrativeScore).toBeLessThan(ALPHA_HEURISTIC.FAIL_NARRATIVE_MAX);
    expect(v.narrativeCategory).toBe("WEAK");
  });

  test("twitter-not-queried: tweets=0 must NOT read as quiet-quiet FAIL or full-organic", () => {
    const token = { symbol: "QUIET", mint_address: "QuietMint11111111111111111" };
    // has platforms => not the 8C social-unknown path; still reaches the scorer
    const t = telemetry({
      symbol: "QUIET",
      hasSocialLinks: true,
      socialPlatforms: ["twitter", "website"],
      twitterQueried: false, // no bearer / 429 cooldown
      tweetVolume1h: 0,
      botLikelihoodScore: -1.0, // unknown
      txAcceleration5mVs1h: 2.0,
      buySellRatio5m: 1.2
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.decision).toBe("DISSENT"); // prompt NOTE: prefer DISSENT when dark
    expect(v.decision).not.toBe("FAIL");
    expect(v.organicityScore).toBeLessThanOrEqual(ALPHA_HEURISTIC.ORGANICITY_UNKNOWN_CAP); // unknown != organic
    expect(v.narrativeScore).toBeGreaterThan(0); // dark chatter is NEUTRAL, not zero
  });

  test("thin data (1 tweet, no samples, flat dex) -> DEFER, not PASS/FAIL", () => {
    const token = { symbol: "NEWBIE", mint_address: "NewbieMint1111111111111111" };
    const t = telemetry({
      symbol: "NEWBIE",
      hasSocialLinks: true,
      socialPlatforms: ["twitter"],
      twitterQueried: true,
      tweetVolume1h: 1,
      botLikelihoodScore: 0.0,
      txAcceleration5mVs1h: 1.0,
      buySellRatio5m: 1.0,
      rawTextSamples: []
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.decision).toBe("DEFER"); // guideline #4: too low to judge
    expect(v.confidenceRatio).toBeLessThan(0.5);
  });

  test("deterministic: same input -> byte-equal verdict, two runs", () => {
    const token = { symbol: "DET", mint_address: "DetMint1111111111111111111" };
    const t = telemetry({
      symbol: "DET",
      hasSocialLinks: true,
      socialPlatforms: ["twitter", "discord"],
      twitterQueried: true,
      tweetVolume1h: 6,
      botLikelihoodScore: 0.2,
      cashtagSpamRatio: 0.15,
      txAcceleration5mVs1h: 1.8,
      buySellRatio5m: 1.4,
      rawTextSamples: ["one", "two"]
    });
    const a = JSON.stringify(alphaEvaluateNarrative(token, t));
    const b = JSON.stringify(alphaEvaluateNarrative(token, t));
    expect(a).toBe(b);
  });

  test("verdict shape matches the interface gamma + watchlist consume", () => {
    const token = { symbol: "SHAPE", mint_address: "ShapeMint1111111111111111" };
    const v = alphaEvaluateNarrative(token, telemetry({ symbol: "SHAPE", twitterQueried: true, tweetVolume1h: 5, botLikelihoodScore: 0.1 }));
    expect(Object.keys(v).sort()).toEqual([
      "confidenceRatio", "decision", "narrativeCategory", "narrativeScore", "organicityScore", "reasoning", "used_fallback"
    ]);
    // no trade verbs in generated reasoning (the deleted detector's invariant)
    expect(v.reasoning).not.toMatch(/\b(buy|sell|swap|exit|close|scale in|scale out)\b|\bsol\b/i);
    expect(v.narrativeCategory).toBeOneOf(["AI_AGENT", "MEME", "CULTURE", "UTILITY", "WEAK"]);
    for (const k of ["confidenceRatio", "narrativeScore", "organicityScore"] as const) {
      expect(v[k]).toBeGreaterThanOrEqual(0);
      expect(v[k]).toBeLessThanOrEqual(1);
    }
  });

  test("AI symbol -> AI_AGENT category", () => {
    const token = { symbol: "SWARMBOT AI", mint_address: "AiMint11111111111111111111" };
    const t = telemetry({
      symbol: "SWARMBOT AI",
      hasSocialLinks: true,
      socialPlatforms: ["twitter", "telegram", "website", "discord"],
      twitterQueried: true,
      tweetVolume1h: 9,
      botLikelihoodScore: 0.1,
      txAcceleration5mVs1h: 2.2,
      buySellRatio5m: 1.4
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.narrativeCategory).toBe("AI_AGENT");
  });

  test("utility symbol with website+discord, non-pump -> UTILITY when narrative passes floor", () => {
    const token = { symbol: "LEDGERX", mint_address: "UtilityMint1111111111111111" };
    const t = telemetry({
      symbol: "LEDGERX",
      hasSocialLinks: true,
      socialPlatforms: ["website", "discord", "telegram"],
      twitterQueried: true,
      tweetVolume1h: 10,
      botLikelihoodScore: 0.05,
      txAcceleration5mVs1h: 2.5,
      buySellRatio5m: 1.4
    });
    const v = alphaEvaluateNarrative(token, t);
    expect(v.decision).toBe("PASS");
    expect(v.narrativeCategory).toBe("UTILITY");
  });
});

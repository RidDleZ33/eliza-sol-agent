import { watchlistService } from "../services/WatchlistService.ts";
import { socialEvaluatorService, SocialTelemetry } from "../services/SocialEvaluatorService.ts";
import { postWarRoomMessage } from "../services/WarRoomService.ts";
import { logger } from "../services/LoggerService.ts";
import { getIngestionInterval } from "../utils/env.ts";
import { configService } from "../services/ConfigService.ts";

// Phase 8D: requestAlphaTick coalesces multiple wake requests into a single tick.
let alphaTickRunning = false;
let alphaTickPending = false;
const stubRuntime = {
  logger: {
    info: (...args: any[]) => {
      if (typeof args[0] === "string" && args.length >= 3) {
        logger.info(...args);
      }
    },
    warn: (...args: any[]) => {
      if (typeof args[0] === "string" && args.length >= 3) {
        logger.warn(...args);
      }
    },
    error: (...args: any[]) => {
      if (typeof args[0] === "string" && args.length >= 3) {
        logger.error(...args);
      }
    },
    debug: (...args: any[]) => {
      if (typeof args[0] === "string" && args.length >= 3) {
        logger.debug(...args);
      }
    }
  },
  getService: () => null,
  emitEvent: () => {}
};

export function requestAlphaTick() {
  if (alphaTickRunning) {
    alphaTickPending = true;
    return;
  }
  alphaTickRunning = true;
  void evaluateAlphaNarrative(stubRuntime).then(() => {
    alphaTickRunning = false;
    if (alphaTickPending) {
      alphaTickPending = false;
      // 39d-2 (carries 39b-6): coalesce-delay follows the cache (HOT).
      setTimeout(requestAlphaTick, configService.getNumberSafe("INGESTION_INTERVAL_MS", getIngestionInterval()));
    }
  }).catch((e) => {
    logger.error("ALPHA", "AlphaNarrativeEvaluator", "requestAlphaTick error", { error: e });
    alphaTickRunning = false;
  });
}

// 40C: the pure heuristic scorer (ALPHA_HEURISTIC + alphaEvaluateNarrative +
// AlphaVerdict/DecisionType types) moved VERBATIM to src/alpha/heuristic.ts,
// following the 40b policy.ts precedent — this module re-exports so every
// pre-40c import site (tests/alpha-heuristic.test.ts included) resolves
// unchanged. Reason: the tape replay (src/tape/replayFacts.ts) must call the
// shipped scorer WITHOUT loading the desk config stack (WatchlistService et
// al. open the operator db at singleton construction); heuristic.ts imports
// SocialTelemetry type-only, so it carries zero desk runtime.
export { ALPHA_HEURISTIC, alphaEvaluateNarrative } from "../alpha/heuristic.ts";
export type { DecisionType, AlphaVerdict } from "../alpha/heuristic.ts";
import { alphaEvaluateNarrative } from "../alpha/heuristic.ts";

export async function evaluateAlphaNarrative(runtime?: any) {
  try {
    logger.info("ALPHA", "AlphaNarrativeEvaluator", "Evaluating narrative for pending tokens...");
    const allPending = await watchlistService.getTokensForAlphaEvaluation();

    if (allPending.length === 0) {
      logger.info("ALPHA", "AlphaNarrativeEvaluator", "No tokens ready for evaluation (all DEFERRED or already evaluated)");
      return;
    }
    const BATCH_SIZE = 5;
    const tokensToEvaluate = allPending.slice(0, BATCH_SIZE);
    const remainingAfterBatch = tokensToEvaluate.length > BATCH_SIZE ? tokensToEvaluate.length - BATCH_SIZE : 0;
    logger.info("ALPHA", "AlphaNarrativeEvaluator", `alpha batch n=${tokensToEvaluate.length} remaining=${remainingAfterBatch}`);

    for (const token of tokensToEvaluate) {
      try {
        logger.info("ALPHA", "AlphaNarrativeEvaluator", `Starting evaluation for ${token.symbol} (${token.mint_address})`);

        // Collect social telemetry
        const telemetry = await socialEvaluatorService.evaluateToken(token.mint_address, token.symbol);
        logger.info("ALPHA", "AlphaNarrativeEvaluator", `Social telemetry for ${token.symbol}: tweets=${telemetry.tweetVolume1h} queried=${telemetry.twitterQueried ? "yes" : "no"} bot=${telemetry.botLikelihoodScore < 0 ? "unknown" : (telemetry.botLikelihoodScore * 100).toFixed(0) + "%"} platforms=${telemetry.socialPlatforms.join(",") || "none"} dex=${telemetry.dexMiss ? "miss" : "hit"}`);

        // Phase 8C: social-unknown fallback → DISSENT so Beta can run forensics
        // Conditions: no social links + Twitter genuinely unknown (not queried or 429 cooldown) + mint looks new
        // If Twitter was queried and returned 0 tweets, score it (queried 0 tweets IS evidence of quiet)
        const hasSocialPlatforms = telemetry.socialPlatforms.length > 0;
        const twitterWasQueried = telemetry.twitterQueried === true;
        const mintEndsWithPump = token.mint_address.toLowerCase().endsWith("pump") || token.symbol.toLowerCase().endsWith("pump");
        const noPriorAlphaDecision = !token.alpha_decision;
        const isSocialUnknown = !hasSocialPlatforms && !twitterWasQueried && (mintEndsWithPump || noPriorAlphaDecision);

        let verdict: import("../alpha/heuristic.ts").AlphaVerdict;
        if (isSocialUnknown) {
          verdict = {
            decision: "DISSENT",
            confidenceRatio: 0.35,
            narrativeScore: 0.25,
            organicityScore: 0.20,
            narrativeCategory: "WEAK",
            reasoning: "Social unknown on a new mint; Beta forensics first.",
            used_fallback: true
          };
          logger.info("ALPHA", "AlphaNarrativeEvaluator", `ALPHA social-unknown fallback DISSENT → Beta ${token.symbol}`);
        } else {
          verdict = alphaEvaluateNarrative(token, telemetry);
        }

        // Log detailed verdict
        logger.info("ALPHA", "AlphaNarrativeEvaluator", `${token.symbol} Verdict: ${verdict.decision}`);
        logger.info("ALPHA", "AlphaNarrativeEvaluator", `  Confidence: ${verdict.confidenceRatio}, Narrative: ${verdict.narrativeScore}, Organicity: ${verdict.organicityScore}`);
        logger.info("ALPHA", "AlphaNarrativeEvaluator", `  Category: ${verdict.narrativeCategory}`);
        logger.info("ALPHA", "AlphaNarrativeEvaluator", `  Reasoning: ${verdict.reasoning}`);

        // War room: broadcast evaluation decision
        let warRoomDecision = "HOLD";
        if (verdict.decision === "PASS") warRoomDecision = "BUY";
        else if (verdict.decision === "FAIL") warRoomDecision = "SELL";
        else if (verdict.decision === "DISSENT") warRoomDecision = "DISSENT";
        await postWarRoomMessage("ALPHA", "VOTE_CAST", {
          symbol: token.symbol,
          decision: warRoomDecision,
          confidence: verdict.confidenceRatio,
          reasoning: verdict.decision === "DEFER" ? "Deferred - insufficient data" : verdict.reasoning
        });

        // Handle DEFER by setting future evaluation time instead of storing verdict
        if (verdict.decision === "DEFER") {
          const deferMinutes = Math.max(10, Math.min(120, Math.round((1 - verdict.confidenceRatio) * 120)));
          logger.info("ALPHA", "AlphaNarrativeEvaluator", `${token.symbol} DEFERRED for ${deferMinutes} minutes (confidence: ${verdict.confidenceRatio})`);
          await watchlistService.deferToken(token.mint_address, deferMinutes);
        } else {
          await watchlistService.updateTokenAlphaVerdict(token.mint_address, verdict);
        }
      } catch (e) {
        logger.error("ALPHA", "AlphaNarrativeEvaluator", `Error evaluating ${token.symbol}`, { error: e });
      }
    }
  } catch (e) {
    logger.error("ALPHA", "AlphaNarrativeEvaluator", "Evaluation loop error", { error: e });
  }
}

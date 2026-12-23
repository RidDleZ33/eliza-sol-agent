import { writeDecision } from "../tape/decisions.ts";
import { watchlistService } from "../services/WatchlistService.ts";
import { tradeExecutionService } from "../services/TradeExecutionService.ts";
// Legacy Eliza room UUID (was src/utils/warRoom.ts, deleted with the Eliza detach in
// phase 36a). publishSignal is a no-op under stubRuntime (no getRoom), kept for parity.
const WAR_ROOM_ID = "00000000-0000-0000-0000-000000000001";
import { postWarRoomMessage } from "../services/WarRoomService.ts";
import { priceActionService } from "../services/PriceActionService.ts";
import { PAMetrics } from "../types/priceAction.ts";
import {
  COMMITTEE_STRATEGY_ID,
  synthesizeCommitteeSignals,
  resolvePlan,
} from "../gamma/policy.ts";
// 40B: the plan policy home moved to src/gamma/policy.ts (replay imports it
// directly — one formula, no fork). Re-exported so pre-40b import sites
// (tests, tape writers) keep resolving unchanged from this module.
export { COMMITTEE_STRATEGY_ID, COMMITTEE_FALLBACK_PLAN, resolvePlan, synthesizeCommitteeSignals } from "../gamma/policy.ts";

// Gamma evaluator: entry decisions only. Exit management is the sole responsibility
// of PositionManagerService (stop/TP/trailing logic runs on its own interval).
export async function evaluateGammaConsensus(runtime: any) {
  try {
    // Candidate Pipeline Evaluation (Potential Buy Check)
    runtime.logger.info("[Gamma] Evaluating new candidate pipeline...");
    await evaluateCandidatePipeline(runtime);
  } catch (e: any) {
    runtime.logger.error("[Gamma] Error in consensus loop:", e);
  }
}

/**
 * Candidate Pipeline Evaluation & Buy Execution
 */
async function evaluateCandidatePipeline(runtime: any) {
  const candidates = await watchlistService.getTokensForGammaConsensus();
  runtime.logger.info(`[GAMMA] GammaConsensusEvaluator: queue candidates=${candidates.length}`);

  for (const candidate of candidates) {
    try {
      // 1. Immediately lock candidate in DB so loop tick won't re-evaluate it concurrently
      await watchlistService.updateTokenStatus(candidate.mint_address, "GAMMA_EVALUATING");

      // 2. Guard: Check if position is already open or already traded
      if (await watchlistService.hasPosition(candidate.mint_address)) {
        await watchlistService.updateTokenStatus(candidate.mint_address, "TRADED");
        continue;
      }

      // Fetch price action metrics for entry timing analysis
      let paMetrics: PAMetrics | null = null;
      try {
        paMetrics = await priceActionService.getPAMetrics(candidate.mint_address);
        if (paMetrics) {
          const sourceStr = paMetrics.source ? ` [${paMetrics.source}]` : "";
          runtime.logger.info(`[Gamma] ${candidate.symbol} PA Metrics:${sourceStr}`, {
            vwapRatio: paMetrics.vwapRatio.toFixed(3),
            buySellRatio: paMetrics.buySellRatio5m.toFixed(2),
            distanceFromPeak: paMetrics.distanceFromPeakPct.toFixed(1) + '%',
            emaTrend: paMetrics.emaTrend,
            isOverextended: paMetrics.isOverextended
          });
        }
      } catch (e) {
        runtime.logger.warn(`[Gamma] Failed to fetch PA metrics for ${candidate.symbol}:`, e.message);
      }

      // Phase 11A: fetch 24h HV for snapshot + regime commentary
      let hv: number | null = null;
      let regime: string | null = null;
      try {
        hv = await priceActionService.get24hHV(candidate.mint_address);
        if (hv !== null) {
          regime = priceActionService.labelRegime(hv);
        }
      } catch (e) {
        runtime.logger.warn(`[Gamma] Failed to fetch 24h HV for ${candidate.symbol}:`, e.message);
      }

      // 40A: the candidate's frozen EvaluationPlan is the policy input;
      // gamma remains the sole arbiter (vetoes + weighted conviction + PA
      // timing). No plan -> committee_v1 fallback posture (boot identity).
      const plan = resolvePlan(candidate);
      const synthesis = synthesizeCommitteeSignals(candidate, paMetrics, plan);
      runtime.logger.info(`[Gamma] ${candidate.symbol} Conviction: ${synthesis.convictionScore.toFixed(2)} -> Decision: ${synthesis.decision}`);
      runtime.logger.info(`[Gamma] ${candidate.symbol} Reasons:`, synthesis.reasons);

      // Phase 11A: save gamma snapshot on every synthesis (BUY, DEFER, PRUNE)
      // Phase 11B: include candle features (observe-only)
      const paForSnapshot = paMetrics ? {
        vwapRatio: paMetrics.vwapRatio,
        buySellRatio5m: paMetrics.buySellRatio5m,
        distanceFromPeakPct: paMetrics.distanceFromPeakPct,
        emaTrend: paMetrics.emaTrend,
        isOverextended: paMetrics.isOverextended,
        currentPriceUsd: paMetrics.currentPriceUsd,
        source: paMetrics.source,
        interval: paMetrics.interval,
        features: paMetrics.features,
      } : null;
      await watchlistService.saveGammaSnapshot(
        candidate.mint_address,
        synthesis.decision,
        synthesis.convictionScore,
        synthesis.reasons,
        paForSnapshot,
        hv,
        regime
      );

      // Phase 15F/15F2: persist decision to tape (fire-and-forget, scheduled)
      const addedMs = candidate.added_at ? Date.parse(candidate.added_at) : 0;
      const pairAgeMin = addedMs > 0 ? Math.floor((Date.now() - addedMs) / 60000) : null;
      writeDecision({
        mint: candidate.mint_address,
        observed_at_ms: Date.now(),
        decision: synthesis.decision,
        reason: synthesis.reasons.join("; "),
        conviction: synthesis.convictionScore,
        source: paMetrics?.source ?? null,
        bar_count: paMetrics?.features?.barCount,
        interval: paMetrics?.interval ?? null,
        vwap_ratio: paMetrics?.vwapRatio,
        peak_pct: paMetrics?.distanceFromPeakPct,
        ema: paMetrics?.emaTrend,
        buy_sell: paMetrics?.buySellRatio5m,
        pair_age_min: pairAgeMin,
        // 38A: every committee decision row carries the strategy that owns it
        // (BUY, DEFER, PRUNE alike) — additive column, rows never UPDATEd.
        // 40A: the plan's recipe owns it when a plan exists.
        strategy_id: plan.strategy_id,
      });

      // War room: broadcast consensus decision
      await postWarRoomMessage("GAMMA", "CONSENSUS_REACHED", {
        symbol: candidate.symbol,
        decision: synthesis.decision,
        confidence: synthesis.convictionScore,
        reasons: synthesis.reasons
      });

      if (synthesis.decision === "BUY") {
        await watchlistService.logTradeJournal({
          mint_address: candidate.mint_address,
          symbol: candidate.symbol,
          event_type: "BUY_INTENT",
          conviction_score: synthesis.convictionScore,
          reason: synthesis.reasons.join("; "),
        });

        // size from risk caps, not Alpha text
        // 38A: 6th arg = the strategy this BUY belongs to (was omitted ->
        // positions.strategy_id = undefined for every committee buy).
        // 40A: strategy = the plan's recipe (fallback = committee anchor);
        // 3rd arg = the plan's size_sol (conviction-scale parameter, same
        // semantics 38b documented for the watcher: clamp(0.5,1.25,x) scales
        // MAX_TRADE_SIZE_SOL) ?? conviction when the recipe carries no size.
        const buyResult = await tradeExecutionService.executeBuy(
          candidate.mint_address,
          candidate.symbol,
          plan.size_sol !== undefined ? plan.size_sol : synthesis.convictionScore,
          "Committee Consensus",
          synthesis.reasons.join("; "),
          plan.strategy_id
        );

        if (buyResult.success) {
          await watchlistService.updateTokenStatus(candidate.mint_address, "TRADED");
          await watchlistService.logTradeJournal({
            mint_address: candidate.mint_address,
            symbol: candidate.symbol,
            event_type: "BUY_EXECUTED",
            conviction_score: synthesis.convictionScore,
            tx_signature: buyResult.txSignature,
            reason: "Trade executed successfully",
          });
          await publishSignal(runtime, "TRADE_EXECUTED", {
            mint_address: candidate.mint_address,
            symbol: candidate.symbol,
            txSignature: buyResult.txSignature,
            convictionScore: synthesis.convictionScore,
          });
        } else {
          await watchlistService.updateTokenStatus(candidate.mint_address, "BUY_FAILED", 0, buyResult.error);
          await watchlistService.logTradeJournal({
            mint_address: candidate.mint_address,
            symbol: candidate.symbol,
            event_type: "BUY_FAILED",
            reason: buyResult.error,
          });
        }
      } else if (synthesis.decision === "DEFER") {
        const delay = synthesis.reasons.some(r => r === "DEFER (PA): no bars, retry") ? 2 : 10;
        await watchlistService.deferToken(candidate.mint_address, delay);
      } else if (synthesis.decision === "PRUNE") {
        await watchlistService.updateTokenStatus(candidate.mint_address, "GAMMA_REJECTED", 0, synthesis.reasons.join("; "));
        await watchlistService.logTradeJournal({
          mint_address: candidate.mint_address,
          symbol: candidate.symbol,
          event_type: "PRUNED",
          reason: synthesis.reasons.join("; "),
        });
      }
    } catch (e: any) {
      runtime.logger.error(`[Gamma] Error evaluating pipeline token ${candidate.symbol}:`, e);
      await watchlistService.updateTokenStatus(candidate.mint_address, "GAMMA_ERROR", 0, e.message);
    }
  }
}

async function publishSignal(runtime: any, event: string, payload: any) {
  try {
    const channel = runtime.getRoom(WAR_ROOM_ID);
    if (channel && typeof channel.publish === "function") {
      channel.publish({
        author: { name: "Gamma" },
        text: JSON.stringify({ event, ...payload }),
        timestamp: Date.now(),
      });
    }
  } catch (e: any) {
    runtime.logger.warn(`[Gamma] Signal publish failed:`, e.message);
  }
}

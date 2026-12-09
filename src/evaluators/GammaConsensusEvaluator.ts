import { writeDecision } from "../tape/decisions.ts";
import { watchlistService } from "../services/WatchlistService.ts";
import { tradeExecutionService } from "../services/TradeExecutionService.ts";
// Legacy Eliza room UUID (was src/utils/warRoom.ts, deleted with the Eliza detach in
// phase 36a). publishSignal is a no-op under stubRuntime (no getRoom), kept for parity.
const WAR_ROOM_ID = "00000000-0000-0000-0000-000000000001";
import { postWarRoomMessage } from "../services/WarRoomService.ts";
import { priceActionService } from "../services/PriceActionService.ts";
import { PAMetrics } from "../types/priceAction.ts";
import { getPaNoBarsVetoPct, getPaMinBars, getPaVetoNoBars, getPaMaxPeakDropPct, getPaBirdeyeOhlcv } from "../utils/env.ts";

// PHASE 38A — strategy attribution (locked: every BUY persists a real strategy_id).
// Measured at 37c close: this file's executeBuy call shipped the 5-arg form, so
// the optional strategyId (TradeExecutionService.ts:679) reached addPosition as
// `undefined` for EVERY committee buy — operator backlog measured 1601/5447
// positions unattributed. The watchlist row carries NO recipe provenance (measured:
// watched_tokens has no strategy column; recipes gate the separate mig_edge watcher
// path), so the committee path attributes to a named anchor strategy.
// The recipe is a real row in recipes.db, imported via the web UI from
// artifacts/examples/committee_v1.recipe.json — NOT auto-inserted at boot
// (locked: recipes.db gitignored; fresh db = dark desk; never magic-trade).
// Its exits are EMPTY, so PositionManagerService falls back to env exits
// exactly as `undefined` did: attribution changes zero exit behavior.
// 40a replaces this anchor with per-recipe EvaluationPlans.
// Exported so fixtures assert the shipped value (DEV-PROCESS v1.2).
export const COMMITTEE_STRATEGY_ID = "recipe:committee_v1";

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

      const synthesis = synthesizeCommitteeSignals(candidate, paMetrics);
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
        strategy_id: COMMITTEE_STRATEGY_ID,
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
        const buyResult = await tradeExecutionService.executeBuy(
          candidate.mint_address,
          candidate.symbol,
          synthesis.convictionScore,
          "Committee Consensus",
          synthesis.reasons.join("; "),
          COMMITTEE_STRATEGY_ID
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

// Candle gates apply to sources that return real OHLCV bars (birdeye, gmgn).
// Dex source has no bar count — it uses priceChange.m5 as proxy.
function isBarsSource(source: string | null): boolean {
  return source === "birdeye" || source === "gmgn";
}

function synthesizeCommitteeSignals(candidate: any, paMetrics?: PAMetrics | null) {
  const reasons: string[] = [];

  // Existing hard vetoes
  if (candidate.beta_mint_disabled === 0) {
    return { decision: "PRUNE", convictionScore: 0, reasons: ["HARD VETO: Mint authority active"] };
  }
  if (candidate.beta_freeze_disabled === 0) {
    return { decision: "PRUNE", convictionScore: 0, reasons: ["HARD VETO: Freeze authority active"] };
  }

  const alphaScore = candidate.alpha_narrative_score ?? candidate.narrative_score ?? 0.5;
  const alphaConf = candidate.alpha_confidence ?? 0.5;
  const alphaOrganicity = candidate.alpha_organicity_score ?? 0.5;

  const betaScore = candidate.beta_security_score ?? 0.5;
  const betaConf = candidate.beta_confidence ?? 0.5;

  if (alphaOrganicity < 0.35) {
    return { decision: "PRUNE", convictionScore: 0, reasons: [`HARD VETO: Artificial/Bot volume (Organicity: ${alphaOrganicity})`] };
  }

  // Price Action hard vetoes (dex fallback: only buy/sell ratio, no EMA/overext)
  if (paMetrics) {
    const source = paMetrics.source;
    const minBars = getPaMinBars();

    // Phase 12I2: min-bars → DEFER (bars sources only; dex has no bar count)
    if (isBarsSource(source ?? null) && paMetrics.features && paMetrics.features.barCount < minBars) {
      return {
        decision: "DEFER",
        convictionScore: 0,
        reasons: [`DEFER (PA): bars ${paMetrics.features.barCount} < ${minBars}`]
      };
    }

    // Phase 14B: no-bars on dex source — retry via DEFER when Birdeye is on
    if (getPaVetoNoBars() && source === "dex") {
      if (getPaBirdeyeOhlcv()) {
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
    if (paMetrics.distanceFromPeakPct <= getPaMaxPeakDropPct()) {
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
    if (source === "dex" && paMetrics.distanceFromPeakPct <= getPaNoBarsVetoPct()) {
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

  const convictionScore = 0.45 * (alphaScore * alphaConf) + 0.55 * (betaScore * betaConf);

  reasons.push(`Alpha: ${alphaScore.toFixed(2)} (Conf: ${alphaConf.toFixed(2)})`);
  reasons.push(`Beta: ${betaScore.toFixed(2)} (Conf: ${betaConf.toFixed(2)})`);

  // Apply PA boost: ideal entry zone (bars sources only; requires real peak distance)
  let finalScore = convictionScore;
  if (paMetrics && isBarsSource(paMetrics.source ?? null)
      && paMetrics.distanceFromPeakPct >= -28 && paMetrics.distanceFromPeakPct <= -12
      && paMetrics.buySellRatio5m > 1.3 && paMetrics.vwapRatio >= 0.95 && paMetrics.vwapRatio <= 1.10) {
    finalScore = Math.min(0.95, finalScore + 0.10);
    reasons.push("BUY BOOST (PA): Ideal dip entry zone (+0.10 conviction)");
  }

  if (finalScore >= 0.72) return { decision: "BUY", convictionScore: finalScore, reasons };
  if (finalScore >= 0.48) return { decision: "DEFER", convictionScore: finalScore, reasons };
  return { decision: "PRUNE", convictionScore: finalScore, reasons };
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

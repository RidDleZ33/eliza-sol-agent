// 40C: pure dex-pair → PAMetrics mapper home — the 11a3 function extracted
// VERBATIM from src/services/PriceActionService.ts, following the 40b
// policy.ts / 40c heuristic.ts precedent (extract verbatim, the service
// re-exports so pre-existing import sites — src/services/dex-pa-fallback.
// test.ts — resolve unchanged).
//
// Why a separate module: the tape replay (src/tape/replayFacts.ts) must
// build PA snapshots through the SHIPPED mapper without loading the desk
// config stack. PriceActionService transitively constructs the
// WatchlistService singleton, which OPENS THE OPERATOR WATCHLIST DB
// READ-WRITE and runs migrateSchema at import — measured at 40c open: the
// tape worker printed `[WATCHLIST][migrateSchema] trades journal table
// ready`. That breaks the 40b operator-db discipline (the replay facts
// reader opens the store READONLY; nothing else may hold it RW). PAMetrics
// is a type-only import here, so this module carries zero desk runtime.
import type { PAMetrics } from "../../types/priceAction.ts";

// DexScreener pair shape (subset used by PA) — moved with the mapper;
// PriceActionService re-imports this type from here.
export interface DexPair {
  chainId: string;
  pairAddress?: string;
  dexId?: string;
  baseToken: { address: string; symbol?: string };
  quoteToken: { address: string };
  priceUsd?: string;
  priceChange?: {
    m5?: number;
    h1?: number;
    h6?: number;
    h24?: number;
  };
  txns?: {
    m5?: { buys?: number; sells?: number };
    h1?: { buys?: number; sells?: number };
    h24?: { buys?: number; sells?: number };
  };
  volume?: {
    m5?: number;
    h1?: number;
    h24?: number;
  };
  liquidity?: { usd?: number };
  pairCreatedAt?: number;
}

/**
 * Map a DexScreener pair object to PAMetrics (fallback when Birdeye is off).
 * Pure function — no network, no DB.
 */
export function mapDexPairToMetrics(pair: DexPair): PAMetrics | null {
  const priceUsd = parseFloat(pair.priceUsd ?? "0");
  if (!priceUsd || priceUsd <= 0) {
    return null;
  }

  // Buy/sell ratio from txns.m5 (field is txns, not txs)
  const buys = pair.txns?.m5?.buys ?? 0;
  const sells = pair.txns?.m5?.sells ?? 0;
  const buySellRatio5m = sells > 0 ? buys / sells : 999;

  // Distance from peak: use priceChange.m5 as proxy
  const priceChangeM5 = pair.priceChange?.m5 ?? 0;

  // EMA trend: unknown on dex fallback
  const emaTrend: "NEUTRAL" = "NEUTRAL";

  // Overextended: only if priceChange.m5 > 25%
  const isOverextended = typeof priceChangeM5 === "number" && priceChangeM5 > 25;

  return {
    currentPriceUsd: priceUsd,
    vwapUsd: priceUsd, // synthetic
    vwapRatio: 1, // synthetic
    buySellRatio5m,
    distanceFromPeakPct: priceChangeM5,
    emaTrend,
    isOverextended,
    source: "dex",
    features: null,
    interval: null,
  };
}

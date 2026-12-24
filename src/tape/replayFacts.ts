// 40C: tape-facts backfill — replay conviction coverage was ~18% (40b
// review: no_facts 123/207 clocks live-measured). The desk evaluated 16,477
// mints; the tape mints ~600/day, and 82% of tape clocks reference tokens
// the desk NEVER inserted, so the 40b arbiter had no conviction inputs to
// replay for them.
//
// This module re-scores those mints OFFLINE from data already in the tape:
// the gmgn migration payload (raw_json — contract/tax/holder/social fields
// 100% present per the 37a-1 census and re-verified at 40c open) plus the
// market_ticks row AT the entry moment. No network, no clock, no LLM, no
// dotenv-pulling desk service singletons.
//
// ONE-formula-home rule (40b) extended to the INGREDIENTS: every component
// below is computed by the SHIPPED desk function, not a re-implementation:
//   - PA snapshot:    mapDexPairToMetrics (pure export of
//                     PriceActionService — exactly what the desk's dex
//                     fallback path produces from a pair object).
//   - alpha verdict:  alphaEvaluateNarrative (pure export since 37c). The
//                     module is imported by name, NOT via the evaluators/
//                     barrel: its transitive imports (WatchlistService,
//                     SocialEvaluatorService) are dotenv-bound singletons
//                     that would snapshot the operator .env into the tape
//                     process. The formula itself is pure (37c-verified:
//                     no clock, no random, no network).
//   - beta verdict:   VERBATIM transcription of BetaContractEvaluator's
//                     three-ladder branches (PASS 0.95 / FAIL(conf 1.0) /
//                     DISSENT 0.60-0.40). DEVIATION 40c (a): that verdict
//                     lives inside a 172-line async network loop (fetches +
//                     war-room + watchlist writes) with no pure seam to
//                     import; mid-phase refactoring of a desk hot-path
//                     evaluator is the 36a gamma-buyer class of risk. The
//                     transcription is pinned to the source literals by a
//                     source-contract test; a drift between the two fails
//                     that fixture.
//
// Truthfulness of the reconstruction (recorded, not hidden):
//   - DEVIATION 40c (d) — derived rows replay in PA-UNAVAILABLE mode
//     (pa = null), the shipped policy's explicit third input (policy.ts
//     "PA unavailable" branch — what the live desk itself hits when every
//     PA provider fails). Measured at 40c open: feeding the dex-mapped
//     snapshot instead made EVERY derived clock terminate in
//     `HARD VETO (PA): no bars` (source=dex + replay bundle
//     vetoNoBars=true/birdeyeOhlcv=false = the strict live posture) —
//     119/119 derived PRUNE in the 6h window, every buy/defer still came
//     from desk-facts rows. The tape has no OHLCV bars source (the live
//     desk reads gmgn klines over the network, PA_GMGN_OHLCV=true); an
//     aggregator from tick cadence to candle gates is its own phase (open
//     thread). The real tape signal that DOES matter — the 5m buy/sell
//     ratio — still rides into the arbiter via the alpha buy-pressure term
//     (deriveAlphaFacts reads the entry tick's tx counts), so the verdicts
//     discriminate plans instead of collapsing into one prune bucket.
//     deriveReplayPA stays exported: it pins the measured dex-snapshot
//     shape the bar-assembly follow-up will generalize.
//
// 40D BAR-ASSEMBLY DECISION RECORD — option (b) shipped (gate-light +
// coverage audit); option (a) (aggregate market_ticks into bars -> the
// shipped metricsFromBars -> real candle gates) REJECTED by measurement.
// 6h window, 157 post-gate clocks, READONLY, pre-patch, 2026-12-24:
//   - Tick cadence is ample (median 20.6s; 94% of post-entry windows reach
//     >= 21 distinct 1m buckets), BUT the entry gate has no past: the clock
//     IS the pumpswap pair creation and entry = clock + delay (default 5m),
//     so the only pre-entry data is those 5 minutes. 0/156 clocks reach 21
//     bars (107 have <= 5, 49 have <= 10). EVERY honest-window clock
//     terminates in `min-bars DEFER` before a single real EMA/peak/VWAP gate
//     fires — option (a) adds no candle signal at the gate moment; it
//     converts the 40c verdict spread into one uniform defer bucket and
//     zeroes the buys. (The arm where candle gates DO discriminate used
//     POST-entry bars = future data at the decision moment: 0 BUY / 33 DEFER
//     / 124 PRUNE vs the status quo's 2 BUY / 155 PRUNE. Lookahead is not
//     evidence.)
//   - This is honest against live behavior: fresh pairs genuinely lack 21
//     bars at clock+5m, and the live desk survives that via its DEFER->retry
//     loop (eval_count < 2, gmgn klines) that single-shot replay cannot
//     model. Replay audits the entry decision at the gate moment; it is not
//     a re-trade with hindsight.
//   - Therefore derived rows stay PA-unavailable (pa = null) and the WEAKER
//     INPUT SET IS AUDITED, not hidden: backtest.ts partitions every
//     arbiter verdict by PA input class — arbiter.pa_modes {bars, snapshot,
//     none}; derived rows are always `none`. A sweep point whose verdicts
//     ran PA-blind says so in its own audit object (coverage conservation:
//     bars + snapshot + none == buy + defer + prune).
//   - Re-open condition: bar-assembly earns its keep if the entry delay
//     grows past ~21 bar-periods (5m x 21 = ~105m; entry_delay_sec is
//     already sweepable), or replay grows a multi-pass retry loop.
//   - alpha: the tape has no Twitter evidence, so twitterQueried=true +
//     tweetVolume1h=0 — a QUERIED zero is the shipped scorer's evidence of
//     quiet (FAIL path), the honest encoding for "no chatter signal", never
//     the dark-unknown DISSENT (which would credit 0.50 neutral chatter the
//     tape cannot observe). The 8C social-unknown branch (DISSENT 0.35/0.25
//     /0.20) is mirrored for no-platform + .pump mints: that branch reads
//     NO telemetry numbers at all, so tape blindness cannot skew it. DEVIATION
//     40c (b): the live 8C gate is `!twitterQueried`; replay cannot know
//     whether a bearer was dark, so the mirror keys on the payload's own
//     twitter/telegram/website fields + the mint suffix. botLikelihoodScore
//     and cashtagSpamRatio have NO tape analog: they enter as the shipped
//     service's neutral init (0.0, 0.0 = "no farm evidence"), NOT invented
//     values. isDexBoosted rides dexscr_boost_fee > 0 — the same promoted-
//     visibility discount, from the payload field that measures it.
//   - beta: the tape payload carries renounced_mint / renounced_freeze_account
//     ("1"/"0" strings) = the SAME facts the desk's on-chain read produces
//     (mintAuthority/freezeAuthority === null). rugcheckScore has NO tape
//     analog (the live desk calls the RugCheck API); it enters as 0 = "no
//     score penalties", the fail-open direction for the PASS numerator. The
//     liquidity floor rides the payload's own `liquidity` (gmgn pool USD)
//     against the PA_THRESHOLDS-adjacent default floor 10000 — DEVIATION
//     40c (c): the live floor is plane/env MIN_LIQUIDITY_USD (operator value
//     10000 measured at .env); replay hardcodes the declared default because
//     pulling the desk config stack into the tape process is what 40b's
//     paT-bundle pattern exists to avoid. top10ConcentrationPct rides
//     top_10_holder_rate * 100 (the > 25 threshold is a literal in both the
//     desk report builder and here).

import { mapDexPairToMetrics } from "../services/priceAction/dexPairMetrics.ts";
import { alphaEvaluateNarrative } from "../alpha/heuristic.ts";
import type { ReplayFacts } from "./backtest.ts";

// Neutral telemetry init copied from SocialEvaluatorService.evaluateToken's
// own defaults (0.0/0.0/1.0/1.0/[]) — "no evidence", not "evidence of good".
const ALPHA_NEUTRAL_TELEMETRY = {
  hasSocialLinks: false,
  socialPlatforms: [] as string[],
  isDexBoosted: false,
  buySellRatio5m: 1.0,
  txAcceleration5mVs1h: 1.0,
  tweetVolume1h: 0,
  twitterQueried: true, // queried-zero = quiet evidence; dark would credit 0.50 unknown
  botLikelihoodScore: 0.0,
  cashtagSpamRatio: 0.0,
  rawTextSamples: [] as string[],
  dexMiss: undefined,
};

// beta ladder literals (BetaContractEvaluator.ts:41-70 measured at 40c open)
// + ContractForensicsService PASS gates (:60, :80-86). Source-pinned by
// tests/tape-facts-backfill-40c.test.ts — drift fails the fixture.
const BETA = {
  PASS_CONF: 0.95,
  RUG_DIVISOR: 2000, // securityScore = max(0, 1 - rugcheckScore/2000)
  DISSENT_CONF: 0.60,
  DISSENT_SCORE: 0.40,
  FAIL_CONF: 1.0,
  TOP10_MAX_PCT: 25,
  MIN_LIQ_USD: 10000, // declared MIN_LIQUIDITY_USD default (deviation (c))
} as const;

export interface ReplayGateTick {
  price_usd: number;
  observed_at_ms: number;
  liq_usd: number | null;
  tx_5m_buys: number | null;
  tx_5m_sells: number | null;
  pair_created_at_ms: number | null;
}

const numOr = (v: unknown, d: number): number =>
  typeof v === "number" && Number.isFinite(v) ? v : d;

function asRenounced(v: unknown): boolean {
  // gmgn payload sends "1"/"0" strings (measured 40c open); tolerate real
  // booleans/numbers from fixtures. Anything else = not renounced (fail
  // closed toward the hard veto, matching the desk's on-chain === null read
  // which fails closed when the RPC field is missing).
  return v === "1" || v === true || v === 1;
}

/**
 * Beta verdict from the gmgn migration payload — the shipped evaluator's
 * three branches, inputs swapped from RPC/RugCheck to payload fields.
 * Pure. Returns the ReplayFacts beta columns.
 */
export function deriveBetaFacts(payload: any): {
  beta_mint_disabled: number;
  beta_freeze_disabled: number;
  beta_security_score: number;
  beta_confidence: number;
} {
  const mintDisabled = asRenounced(payload?.renounced_mint);
  const freezeDisabled = asRenounced(payload?.renounced_freeze_account);
  const top10Pct = numOr(payload?.top_10_holder_rate, 0) * 100;
  const liqUsd = numOr(payload?.liquidity, 0);

  // Ladder order matches the evaluator: PASS requires the full forensics
  // PASS gate (authorities revoked + top10 <= 25 + liquidity >= floor);
  // active authorities FAIL at conf 1.0; everything else DISSENTS.
  const forensicsPass =
    mintDisabled && freezeDisabled && top10Pct <= BETA.TOP10_MAX_PCT && liqUsd >= BETA.MIN_LIQ_USD;
  if (forensicsPass) {
    return {
      beta_mint_disabled: 1,
      beta_freeze_disabled: 1,
      beta_security_score: Math.max(0, 1 - 0 / BETA.RUG_DIVISOR), // rugcheckScore: no tape analog -> 0 penalties
      beta_confidence: BETA.PASS_CONF,
    };
  }
  if (!mintDisabled || !freezeDisabled) {
    return {
      beta_mint_disabled: mintDisabled ? 1 : 0,
      beta_freeze_disabled: freezeDisabled ? 1 : 0,
      beta_security_score: 0.0,
      beta_confidence: BETA.FAIL_CONF,
    };
  }
  return {
    beta_mint_disabled: 1,
    beta_freeze_disabled: 1,
    beta_security_score: BETA.DISSENT_SCORE,
    beta_confidence: BETA.DISSENT_CONF,
  };
}

/**
 * Alpha verdict via the SHIPPED 37c scorer over tape-derived telemetry.
 * Pure. Returns the ReplayFacts alpha columns.
 */
export function deriveAlphaFacts(payload: any, tick: ReplayGateTick): {
  alpha_narrative_score: number;
  alpha_confidence: number;
  alpha_organicity_score: number;
} {
  const buys = numOr(tick?.tx_5m_buys, 0);
  const sells = numOr(tick?.tx_5m_sells, 0);
  const buySellRatio5m = sells > 0 ? buys / sells : buys > 0 ? 2.0 : 1.0;

  // Platform breadth from the payload's own link fields (the desk derives
  // platforms from dexscreener info.socials/websites; the migration payload
  // carries twitter/telegram/website directly).
  const platforms: string[] = [];
  if (String(payload?.twitter ?? "").trim()) platforms.push("twitter");
  if (String(payload?.telegram ?? "").trim()) platforms.push("telegram");
  if (String(payload?.website ?? "").trim()) platforms.push("website");

  // 8C mirror (deviation (b)): no links + .pump mint -> the shipped loop's
  // social-unknown DISSENT values verbatim (narrative 0.25, organicity 0.20,
  // conf 0.35). That branch reads no telemetry numbers, so the tape's
  // Twitter blindness cannot skew it.
  const address = String(payload?.address ?? "");
  const socialUnknown = platforms.length === 0 && address.toLowerCase().endsWith("pump");
  if (socialUnknown) {
    return { alpha_narrative_score: 0.25, alpha_confidence: 0.35, alpha_organicity_score: 0.2 };
  }

  const telemetry = {
    ...ALPHA_NEUTRAL_TELEMETRY,
    mintAddress: address,
    symbol: String(payload?.symbol ?? ""),
    hasSocialLinks: platforms.length > 0,
    socialPlatforms: platforms,
    isDexBoosted: numOr(payload?.dexscr_boost_fee, 0) > 0,
    buySellRatio5m,
    // txAcceleration5mVs1h stays neutral 1.0: the tape tick's 5m/1h windows
    // are different clocks of activity, not a comparable ratio — inventing
    // one is out of bounds. The shipped scorer's accel term then reads the
    // baseline (0.20 * min(1, 3)/3 = 0.0667 narrative contribution).
  };

  // token shape: the scorer reads only symbol + mint_address.
  const verdict = alphaEvaluateNarrative(
    { symbol: telemetry.symbol, mint_address: telemetry.mintAddress },
    telemetry as any
  );
  // Storage parity with the live loop: DEFER verdicts are NOT persisted
  // (evaluateAlphaNarrative calls deferToken, leaving the alpha columns
  // NULL — the arbiter's presence check then renormalizes alpha out).
  // PASS/FAIL/DISSENT all store, so they yield the numeric triple.
  if (verdict.decision === "DEFER") {
    return {
      alpha_narrative_score: null,
      alpha_confidence: null,
      alpha_organicity_score: null,
    };
  }
  return {
    alpha_narrative_score: verdict.narrativeScore,
    alpha_confidence: verdict.confidenceRatio,
    alpha_organicity_score: verdict.organicityScore,
  };
}

/**
 * PA snapshot at the gate moment via the shipped dex mapper — the desk's
 * OWN fallback posture (isBarsSource("dex") = false: no candle gates, no
 * dip boost; buySell + peak-distance + m5-crime-veto gates still fire).
 * price_usd <= 0 -> null (mapDexPairToMetrics's fail-closed), which the
 * arbiter reads as "PA unavailable" exactly like a live fetch failure.
 */
export function deriveReplayPA(tick: ReplayGateTick): any | null {
  const mapped = mapDexPairToMetrics({
    chainId: "solana",
    pairAddress: undefined,
    dexId: "tape",
    baseToken: { address: "" },
    quoteToken: { address: "" },
    priceUsd: String(tick?.price_usd ?? 0),
    // No m5 price-change column on the tape tick: the mapper's own convention
    // reads priceChange.m5 absent -> 0 (no peak-drop / overextension signal).
    // Conservative by construction, not tuned: the B/S veto and the
    // dex-crash veto below it still fire from REAL tx counts.
    txns: {
      m5: {
        buys: tick?.tx_5m_buys ?? undefined,
        sells: tick?.tx_5m_sells ?? undefined,
      },
    },
    pairCreatedAt: tick?.pair_created_at_ms ?? undefined,
  } as any);
  return mapped;
}

/**
 * The full offline facts row for one tape clock. Pure; input = parsed
 * migration payload + the entry-tick row the backtest already loaded.
 * `eval_count` = 0 (replay never retried; DEFER-retry counting belongs to
 * the live desk). `pa` = null by deviation (d): PA-unavailable mode — the
 * tape cannot reconstruct the live desk's bars source, and the dex-mapped
 * alternative PRUNEs 100% of derived rows on the strict replay bundle
 * (measured at 40c open).
 */
export function deriveReplayFacts(
  payload: any,
  _tick: ReplayGateTick
): ReplayFacts {
  return {
    ...deriveBetaFacts(payload),
    ...deriveAlphaFacts(payload, _tick),
    eval_count: 0,
    pa: null,
  };
}

// --- source-pinned drift guards (read by the fixture, not by the engine) ---
export const BETA_LADDER = BETA;

import { z } from "zod";
import * as dotenv from "dotenv";
dotenv.config();

// Exported so tests can assert DECLARED defaults against a bare {} parse;
// `env` below is a post-dotenv snapshot and therefore operator-dependent.
export const EnvSchema = z.object({
  OPENAI_BASE_URL: z.string().optional(),
  OLLAMA_BASE_URL: z.string().default(process.env.OPENAI_BASE_URL || process.env.OPENAI_API_URL || "http://arceus:11434/v1"),
  OLLAMA_API_KEY: z.string().default(process.env.OPENAI_API_KEY || "ollama"),
  MODEL_NAME: z.string().default(process.env.LARGE_OPENAI_MODEL || "qwen2.5:3b"),
  ELIZAOS_WEB_PORT: z.string().default("8007"),
  RPC_URL: z.string().default("https://api.mainnet-beta.solana.com"),
  JITO_URL: z.string().default("https://mainnet.block-engine.jito.wtf/api/v1/bundles"),
  JITO_AUTH_KEYPAIR: z.string().optional(),
  JUPITER_API_KEY: z.string().optional(),
  TWITTER_API_KEY: z.string().optional(),
  TWITTER_API_SECRET: z.string().optional(),
  TELEGRAM_BOT_TOKEN: z.string().optional(),
  TELEGRAM_ADMIN_CHAT_ID: z.string().optional(),
  GAMMA_PRIVATE_KEY: z.string().optional(),
  SOLANA_PRIVATE_KEY: z.string().optional(),
  MAX_TRADE_SIZE_SOL: z.string().default("0.5"),
  MAX_DEPLOYED_SOL: z.string().default("2.0"),
  MAX_DAILY_LOSS_SOL: z.string().default("0.5"),
  KILL_SWITCH: z.string().optional(),
  SLIPPAGE_BPS: z.string().default("50"),
  DRY_RUN: z.string().optional(),
  SHARED_ROOM: z.string().default("ai-committee-war-room"),
  MAX_TRENDING_TOKENS: z.string().default("10"),
  MAX_TOP_TRADERS: z.string().default("15"),
  BIRDEYE_API_KEY: z.string().optional(),
  INGESTION_INTERVAL_MS: z.string().default("60000"),
  INGEST_DEXSCREENER_LATEST: z.string().default("false"),
  INGEST_DEXSCREENER_TRENDING: z.string().default("false"),
  INGEST_DEXSCREENER_TRENDING_PERIOD: z.string().default("1h"),
  INGEST_DEXSCREENER_TRENDING_BULLISH: z.string().default("false"),
  INGEST_BIRDEYE_TRENDING: z.string().default("true"),
  INGEST_BIRDEYE_NEW_LISTING: z.string().default("true"),
  INGEST_BIRDEYE_TOP_TRADERS: z.string().default("false"),
  INGEST_PHANTOM: z.string().default("false"),
  INGEST_DEXSCREENER_CHAIN: z.string().default("solana"),
  INGEST_DEXSCREENER_BOOSTS: z.string().default("false"),
  INGEST_DEXSCREENER_PROFILES: z.string().default("false"),
  INGEST_DEXSCREENER_PROFILES_MAX_AGE_H: z.string().default("6"),
  INGEST_WALLET_FACTS: z.string().default("false"),
  SOCIAL_BIRDEYE_LINKS: z.string().default("false"),
  PA_BIRDEYE_OHLCV: z.string().default("false"),
  PA_GMGN_OHLCV: z.string().default("false"),
  GMGN_API_KEY: z.string().optional(),
  PA_BAR_AGE_SPLIT_MIN: z.string().default("90"),
  PA_NO_BARS_VETO_PCT: z.string().default("-25"),
  PA_MIN_BARS: z.string().default("21"),
  PA_VETO_NO_BARS: z.string().default("true"),
  PA_MAX_PEAK_DROP_PCT: z.string().default("-40"),
  PA_VWAP_DEFER_RATIO: z.string().default("0"),
  TWITTER_BEARER_TOKEN: z.string().optional(),
  // 39d-4 (item 4): WALLET_MIRROR_INTERVAL_MS schema field deleted with its
  // key + service. A stale .env row (the operator's line 45) is IGNORED by
  // zod's default object behavior — boot unchanged, value simply unread.
  MIN_LIQUIDITY_USD: z.string().default("10000"),
  MAX_TOP10_CONCENTRATION_PCT: z.string().default("25"),
  JITO_SELL: z.string().default("false"),
  JITO_TIP_LAMPORTS: z.string().default("100000"),
  PRIORITY_FEE_MAX_LAMPORTS: z.string().default("500000"),
  MAX_CONCURRENT_POSITIONS: z.string().default("3"),
  DRY_RUN_MODE: z.string().optional(),
  TAKE_PROFIT_PCT: z.string().default("50"),
  STOP_LOSS_PCT: z.string().default("15"),
  EXIT_ATR_K: z.string().default("1.5"),
  TRAILING_STOP_PCT: z.string().default("10"),
  STALE_POSITION_MINUTES: z.string().default("30"),
  EXIT_CLOCK_SEC: z.string().default("0"),
  POOL_DROP_PCT: z.string().default("30"),
  POSITION_CHECK_INTERVAL_MS: z.string().default("5000"),
  TAPE_RETAIN_DAYS: z.string().default("14"),
  TAPE_KEEPALIVE_HOURS: z.string().default("1"),
  TAPE_DECISIONS: z.string().default("false"),
  CLOCK_SEC_MIG_EDGE: z.string().optional(),
  // 39f item 2: STALL_SEC was read by getStallSec() but NEVER declared, so
  // zod stripped it and env.STALL_SEC was always undefined -> NaN -> the 45s
  // fallback (the operator's .env STALL_SEC=0 was silently ignored). Declaring
  // it makes the operator's explicit value actually reach the getter.
  STALL_SEC: z.string().optional(),
});

export const env = EnvSchema.parse(process.env);

export function isTruthyFlag(val: string | undefined): boolean {
  return val === "true" || val === "1";
}

/**
 * 39d-1: RECIPES_ENABLED seed. The measured footgun: launcher .env lines
 * spell truth as `true` while the legacy boot gate demanded exactly `"1"`,
 * so the desk silently booted DARK. The seed accepts BOTH spellings (plus
 * `1` via isTruthyFlag); the persisted UI value wins at boot via
 * ConfigService.init(); the hot flip is 39d-3's reconciler. Pure so
 * fixtures can pin the spellings without touching process.env.
 * (isTruthyFlag already accepts both "true" and "1" — that IS the split
 * fixed here; the legacy gate was `raw === "1"` only.)
 */
export function seedRecipesEnabled(raw: string | undefined): boolean {
  return isTruthyFlag(raw);
}

/**
 * 39d-1: dry-run SEED mapper (locked precedence table, user 2026-12-11).
 *
 * This is the FIRST-RUN seed only — after ConfigService.init() loads a
 * persisted `DRY_RUN_MODE` row, the cache is the single truth and this
 * function is no longer consulted on the hot path. It replaced the phase-0C
 * memoized `isDryRun()` ceiling (which made the UI/tg live toggle one-way:
 * env DRY_RUN=true force-dry-ran forever, both directions unreachable).
 *
 * Locked rules (do not reopen):
 *   - either flag truthy                    -> PAPER (fail closed)
 *   - both present and both explicitly falsy -> LIVE
 *   - either missing / unparsable            -> PAPER (a fresh boot can
 *     NEVER come up live by accident)
 *   - both present and disagree              -> PAPER + loud seed-time
 *     warning (kept from 0C; the warning is no longer a lifetime lock)
 *
 * Pure over the raw string pair so fixtures can pin all four cases without
 * touching the process.env snapshot.
 */
export function seedDryRunMode(
  rawDryRun: string | undefined,
  rawDryRunMode: string | undefined
): boolean {
  if (rawDryRun === undefined || rawDryRunMode === undefined) return true;

  const truthy = (v: string) => v === "true" || v === "1";
  const falsy = (v: string) => v === "false" || v === "0";

  // Anything we cannot parse cleanly -> PAPER.
  if (!(truthy(rawDryRun) || falsy(rawDryRun))) return true;
  if (!(truthy(rawDryRunMode) || falsy(rawDryRunMode))) return true;

  if (truthy(rawDryRun) || truthy(rawDryRunMode)) {
    if (truthy(rawDryRun) !== truthy(rawDryRunMode)) {
      console.error(
        "[risk] seed warning: DRY_RUN and DRY_RUN_MODE disagree; seeding PAPER (persisted DRY_RUN_MODE wins afterwards)."
      );
    }
    return true;
  }

  // Both explicitly false -> LIVE seed.
  return false;
}

/**
 * Legacy env-only check (phase 0C). As of 39d-1 this is the seed-time
 * expression ONLY: every hot-path consumer (TES, PMS, CrashRecovery, app,
 * tg, MEW, interlock, risk) reads the ConfigService cache, so this can no
 * longer act as a ceiling. Non-memoized: it is a pure read of the parse-time
 * snapshot, cheap and honest.
 */
export function isDryRun(): boolean {
  return seedDryRunMode(process.env.DRY_RUN, process.env.DRY_RUN_MODE);
}

export function getMaxTradeSizeSol(): number {
  return parseFloat(env.MAX_TRADE_SIZE_SOL);
}

export function getMaxDeployedSol(): number {
  return parseFloat(env.MAX_DEPLOYED_SOL);
}

export function getMaxDailyLossSol(): number {
  return parseFloat(env.MAX_DAILY_LOSS_SOL);
}

export function getKillSwitch(): boolean {
  return env.KILL_SWITCH === "true" || env.KILL_SWITCH === "1";
}

export function getSlippageBps(): number {
  return parseInt(env.SLIPPAGE_BPS);
}

export function getMaxTrendingTokens(): number {
  return parseInt(env.MAX_TRENDING_TOKENS);
}

export function getMaxTopTraders(): number {
  return parseInt(env.MAX_TOP_TRADERS);
}

export function getBirdeyeApiKey(): string | undefined {
  return env.BIRDEYE_API_KEY;
}

export function getIngestionInterval(): number {
  return parseInt(env.INGESTION_INTERVAL_MS);
}

export function getTwitterBearerToken(): string | undefined {
  return env.TWITTER_BEARER_TOKEN;
}

// 39d-4 (item 4): getWalletMirrorInterval deleted — zero callers after the
// key + WalletMirrorService went away (grep-verified in
// tests/hot-config-39d4.test.ts; re-add WITH a consumer).

export function getRugcheckApiUrl(): string {
  return env.RUGCHECK_API_URL;
}

export function getMinLiquidityUsd(): number {
  return parseInt(env.MIN_LIQUIDITY_USD);
}

export function getMaxTop10ConcentrationPct(): number {
  return parseInt(env.MAX_TOP10_CONCENTRATION_PCT);
}

export function getJitoSell(): boolean {
  return env.JITO_SELL === "true" || env.JITO_SELL === "1";
}

export function getJitoTipLamports(): number {
  return parseInt(env.JITO_TIP_LAMPORTS);
}

export function getPriorityFeeMaxLamports(): number {
  const raw = parseInt(env.PRIORITY_FEE_MAX_LAMPORTS, 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 500000;
}

export function getMaxConcurrentPositions(): number {
  return parseInt(env.MAX_CONCURRENT_POSITIONS);
}

export function getSolanaPrivateKey(): string | undefined {
  return env.SOLANA_PRIVATE_KEY;
}

export function getSolanaRpcUrl(): string {
  return process.env.SOLANA_RPC_URL || env.RPC_URL;
}

export function getTakeProfitPct(): number {
  return parseFloat(env.TAKE_PROFIT_PCT);
}

export function getStopLossPct(): number {
  return parseFloat(env.STOP_LOSS_PCT);
}

export function getTrailingStopPct(): number {
  return parseFloat(env.TRAILING_STOP_PCT);
}

export function getStalePositionMinutes(): number {
  return parseInt(env.STALE_POSITION_MINUTES);
}

export function getExitAtrK(): number {
  return parseFloat(env.EXIT_ATR_K);
}

export function getPositionCheckIntervalMs(): number {
  return parseInt(env.POSITION_CHECK_INTERVAL_MS);
}

export function getExitClockSec(): number {
  return parseInt(env.EXIT_CLOCK_SEC);
}

export function getPoolDropPct(): number {
  return parseFloat(env.POOL_DROP_PCT);
}

export function getClockSecMigEdge(): number | null {
  if (env.CLOCK_SEC_MIG_EDGE === undefined) return null;
  const v = parseInt(env.CLOCK_SEC_MIG_EDGE);
  return Number.isFinite(v) && v > 0 ? v : null;
}

// --- Ingestion source flags (phase 6A) ---

function isTruthy(val: string | undefined): boolean {
  return val === "true" || val === "1";
}

export function ingestFlag(name: string): boolean {
  const map: Record<string, string | undefined> = {
    INGEST_DEXSCREENER_LATEST: env.INGEST_DEXSCREENER_LATEST,
    INGEST_DEXSCREENER_TRENDING: env.INGEST_DEXSCREENER_TRENDING,
    INGEST_DEXSCREENER_TRENDING_BULLISH: env.INGEST_DEXSCREENER_TRENDING_BULLISH,
    INGEST_BIRDEYE_TRENDING: env.INGEST_BIRDEYE_TRENDING,
    INGEST_BIRDEYE_NEW_LISTING: env.INGEST_BIRDEYE_NEW_LISTING,
    INGEST_BIRDEYE_TOP_TRADERS: env.INGEST_BIRDEYE_TOP_TRADERS,
    INGEST_PHANTOM: env.INGEST_PHANTOM,
    INGEST_DEXSCREENER_BOOSTS: env.INGEST_DEXSCREENER_BOOSTS,
    INGEST_DEXSCREENER_PROFILES: env.INGEST_DEXSCREENER_PROFILES,
    INGEST_WALLET_FACTS: env.INGEST_WALLET_FACTS,
  };
  return isTruthy(map[name]);
}

export function getDexscreenerTrendingPeriod(): "5m" | "1h" | "6h" | "24h" {
  const p = env.INGEST_DEXSCREENER_TRENDING_PERIOD;
  if (p === "5m" || p === "1h" || p === "6h" || p === "24h") return p;
  return "1h";
}

export function getDexscreenerChain(): string {
  return env.INGEST_DEXSCREENER_CHAIN;
}

// Phase 9A: Birdeye overview for social links is expensive, opt-in
export function getSocialBirdeyeLinks(): boolean {
  return env.SOCIAL_BIRDEYE_LINKS === "true" || env.SOCIAL_BIRDEYE_LINKS === "1";
}

// Phase 11A3: Birdeye OHLCV for PA is opt-in (CU cost on young mints)
export function getPaBirdeyeOhlcv(): boolean {
  return env.PA_BIRDEYE_OHLCV === "true" || env.PA_BIRDEYE_OHLCV === "1";
}

// Phase 14E: GMGN kline OHLCV for PA is opt-in (no API key, saves Birdeye CU)
export function getPaGmgnOhlcv(): boolean {
  return env.PA_GMGN_OHLCV === "true" || env.PA_GMGN_OHLCV === "1";
}

// Phase 14F: GMGN OpenAPI kline key (optional)
export function getGmgnApiKey(): string | undefined {
  return env.GMGN_API_KEY;
}

// Phase 12D: bar-size split age (minutes). Under this: 1m bars; at/over: 5m bars.
export function getPaBarAgeSplitMin(): number {
  const raw = parseInt(env.PA_BAR_AGE_SPLIT_MIN, 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 90;
}

// Phase 12D: no-bars 5m-change hard veto threshold (pct, negative).
export function getPaNoBarsVetoPct(): number {
  const raw = parseFloat(env.PA_NO_BARS_VETO_PCT);
  return Number.isFinite(raw) ? raw : -25;
}

// Phase 12I: minimum bars for PA to be considered live.
export function getPaMinBars(): number {
  const raw = parseInt(env.PA_MIN_BARS, 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 21;
}

// Phase 12I: block BUY when no bars (source=dex or missing stack).
export function getPaVetoNoBars(): boolean {
  return env.PA_VETO_NO_BARS === "true" || env.PA_VETO_NO_BARS === "1";
}

// Phase 14C: VWAP ratio overextended defer threshold. 0 disables the ratio defer.
export function getPaVwapDeferRatio(): number {
  const raw = parseFloat(env.PA_VWAP_DEFER_RATIO);
  return Number.isFinite(raw) ? raw : 0;
}

// Phase 12I: peak-drop hard veto threshold (pct, negative).
export function getPaMaxPeakDropPct(): number {
  const raw = parseFloat(env.PA_MAX_PEAK_DROP_PCT);
  return Number.isFinite(raw) ? raw : -40;
}

// Phase 12E: DexScreener profiles max pair age in hours
export function getDexscreenerProfilesMaxAgeH(): number {
  const raw = parseInt(env.INGEST_DEXSCREENER_PROFILES_MAX_AGE_H, 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 6;
}

// Phase 15D: tape file retention in days
export function getTapeRetainDays(): number {
  const raw = parseInt(env.TAPE_RETAIN_DAYS, 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 14;
}

// Phase 15F: persist Gamma decisions to tape
export function getTapeDecisions(): boolean {
  return env.TAPE_DECISIONS === "true" || env.TAPE_DECISIONS === "1";
}

// Phase 22A: tape keepalive window in hours (default 1)
export function getTapeKeepaliveHours(): number {
  const raw = parseFloat(env.TAPE_KEEPALIVE_HOURS);
  return Number.isFinite(raw) && raw > 0 ? raw : 1;
}

// Phase 23D: stall exit — sell if no new high for this many seconds
export function getStallSec(): number {
  const raw = parseFloat(env.STALL_SEC);
  if (raw === 0) return 0; // explicitly off
  return Number.isFinite(raw) && raw > 0 ? raw : 45;
}

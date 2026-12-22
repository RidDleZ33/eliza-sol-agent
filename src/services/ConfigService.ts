import { watchlistService } from "./WatchlistService.ts";
// 39a: `logger` was referenced at :407/:448/:453 with NO binding in this
// module (utils/logger.ts is dead/unimported). Every set()/setString() threw
// or swallowed ReferenceError AFTER the cache+DB mutation had landed. Bound
// to the live LoggerService (same one app.ts/index.ts use). Cycle note:
// LoggerService -> ConfigService already exists; all cross-module reads here
// are call-time, never eval-time, so the cycle resolves cleanly.
import { logger } from "./LoggerService.ts";
import { EventEmitter } from "events";
import { z } from "zod";
import {
  getMaxTrendingTokens,
  getMaxTopTraders,
  getIngestionInterval,
  getMaxTradeSizeSol,
  getSlippageBps,
  getJitoTipLamports,
  getMaxConcurrentPositions,
  // 39e item 1: seeds for the MAX_DEPLOYED_SOL / MAX_DAILY_LOSS_SOL
  // descriptors (env snapshot = the fresh-plane default).
  getMaxDeployedSol,
  getMaxDailyLossSol,
  getTakeProfitPct,
  getStopLossPct,
  getTrailingStopPct,
  getStalePositionMinutes,
  getPositionCheckIntervalMs,
  getRugcheckApiUrl,
  getMinLiquidityUsd,
  // 39d-4: getWalletMirrorInterval import removed with its key (item 4:
  // WALLET_MIRROR_INTERVAL_MS had ZERO engine readers — the 39a fake-
  // verdict class. The .env row stays harmless (schema default).)
  getExitAtrK,
  getPoolDropPct,
  getStallSec,
  getExitClockSec,
  seedDryRunMode,
  isTruthyFlag,
  getKillSwitch,
  getSolanaRpcUrl
} from "../utils/env.ts";

export type ConfigKey =
  | "MAX_TRENDING_TOKENS"
  | "MAX_TOP_TRADERS"
  | "INGESTION_INTERVAL_MS"
  | "MIN_LIQUIDITY_USD"
  // 39d-4 (item 4): WALLET_MIRROR_INTERVAL_MS DELETED — WalletMirrorService
  // has zero importers (measured: only self-references + its own
  // `walletMirrorService(null)` export, and the Eliza runtime that would
  // have driven it was detached in 36a). Knob without an engine; the tg
  // line that printed it as if live is gone too. Re-add WITH a consumer.
  // 39d-2: repointed dead-input targets + absorbed llm_* keys. The five
  // 39a orphans (MIN_TRADER_PNL_USD, MIN_NARRATIVE_SCORE, ALPHA_EVAL_
  // INTERVAL_MS, RUGCHECK_MAX_SCORE, MAX_TOP10_CONCENTRATION_PCT) were
  // DELETED from the plane (user decision 2026-12-11: zero consumers;
  // re-wire only with a consumer).
  | "EXIT_CLOCK_SEC"
  | "RUGCHECK_API_URL"
  | "LLM_BASE_URL"
  | "LLM_MODEL"
  | "MAX_TRADE_SIZE_SOL"
  | "SLIPPAGE_BPS"
  | "JITO_TIP_LAMPORTS"
  | "MAX_CONCURRENT_POSITIONS"
  // 39e item 1 (the 39a rows (b) 39b/39d left behind): MAX_DEPLOYED_SOL and
  // MAX_DAILY_LOSS_SOL join the plane — live readers in risk.ts, web-wired
  // via the /settings repoint, seeded from the env snapshot so boot is
  // byte-identical (39d-3 (a) discipline).
  | "MAX_DEPLOYED_SOL"
  | "MAX_DAILY_LOSS_SOL"
  | "DRY_RUN_MODE"
  | "TAKE_PROFIT_PCT"
  | "STOP_LOSS_PCT"
  | "EXIT_ATR_K"
  | "TRAILING_STOP_PCT"
  | "STALE_POSITION_MINUTES"
  | "POSITION_CHECK_INTERVAL_MS"
  // 39f item 1: POOL_DROP_PCT joins the plane (the 39a census measured
  // ConfigService hits 0 — env-only while every sibling exit knob is a key);
  // PMS:240 now reads getNumberSafe(KEY, env) per check, HOT.
  | "POOL_DROP_PCT"
  // 39f item 2: STALL_SEC joins the plane. Declared in EnvSchema FIRST, so
  // the seed honors the operator's .env value (the pre-39f bug: zod stripped
  // the key, getStallSec() always fell back to 45s).
  | "STALL_SEC"
  | "LOG_LEVEL"
  | "LOG_LEVEL_INGESTION"
  | "LOG_LEVEL_EXECUTION"
  | "LOG_LEVEL_POSITIONS"
  | "LOG_LEVEL_TELEGRAM"
  | "LOG_LEVEL_WATCHLIST"
  | "LOG_LEVEL_FORENSICS"
  | "LOG_LEVEL_SOCIAL"
  | "LOG_LEVEL_CIRCUIT_BREAKER"
  | "LOG_LEVEL_CONFIG"
  | "LOG_LEVEL_CRASH_RECOVERY"
  | "LOG_LEVEL_DEX"
  | "INGEST_DEXSCREENER_LATEST"
  | "INGEST_DEXSCREENER_TRENDING"
  | "INGEST_DEXSCREENER_TRENDING_BULLISH"
  | "INGEST_BIRDEYE_TRENDING"
  | "INGEST_BIRDEYE_NEW_LISTING"
  | "INGEST_BIRDEYE_TOP_TRADERS"
  | "INGEST_PHANTOM"
  // 39d-4 (item 2): feed-flag PARITY — the three flags the reconciler could
  // never hot-flip (no key = no plane row = no event) join the plane, and
  // INGEST_DEXSCREENER_TRENDING_BULLISH (key since 39d-3 but unwritable —
  // absent from FEED_FLAGS) becomes writable. All four now writable via
  // /setup/feeds AND hot via ConfigReconciler (the flagSeed discipline
  // below keeps boot identical: env wins, then the engine's OWN registry
  // default — which for these three equals the zod schema default).
  | "INGEST_MIGRATION_EDGE"
  | "INGEST_DEXSCREENER_BOOSTS"
  | "INGEST_DEXSCREENER_PROFILES"
  // 39d-1: config-plane foundation keys
  | "RECIPES_ENABLED"
  | "KILL_SWITCH"
  // 39d-3: connection-plane keys. WEB_TOKEN joins the SECRET class (hot
  // middleware read; .env is the bootstrap fallback until a plane row
  // exists — lockout-safe by construction). SOLANA_RPC_URL is a plain URL
  // (hot for per-call Connection builders; boot-cached daemons pick it up
  // at their next restart — honest, see /setup/connection).
  | "WEB_TOKEN"
  | "SOLANA_RPC_URL"
  // 39d-1: secret CLASS — declared now; values stay in env until /setup
  // (user-locked 2026-12-11 "Keep in env until /setup exists"). 39d-2 adds
  // the write path; the redaction machinery ships in the same slice as the
  // persisted-override precedence so secrets are safe BEFORE they are storable.
  | "GMGN_API_KEY"
  | "BIRDEYE_API_KEY"
  | "OPENAI_API_KEY"
  | "TELEGRAM_BOT_TOKEN"
  | "SOLANA_PRIVATE_KEY";

interface ConfigEntry {
  key: ConfigKey;
  value: string;
  category: string;
  description: string;
  defaultValue: string;
  validate?: (value: string) => boolean;
  /** 39d-1 secret class: value NEVER appears in log lines, NEVER is
   * carried on the configUpdated event, and GET surfaces "set"/"" only. */
  secret?: boolean;
}

// Log level config entries
const LOG_LEVEL_CATEGORIES = [
  "INGESTION", "EXECUTION", "POSITIONS", "TELEGRAM", "WATCHLIST",
  "FORENSICS", "SOCIAL", "CIRCUIT_BREAKER", "CONFIG", "CRASH_RECOVERY", "DEX"
];

const LOG_LEVEL_ENTRIES: ConfigEntry[] = [
  {
    key: "LOG_LEVEL",
    value: "INFO",
    category: "LOGGING",
    description: "Global log level (DEBUG, INFO, WARN, ERROR, SILENT)",
    defaultValue: "INFO"
  }
];

for (const cat of LOG_LEVEL_CATEGORIES) {
  LOG_LEVEL_ENTRIES.push({
    key: `LOG_LEVEL_${cat}` as any,
    value: "INFO",
    category: "LOGGING",
    description: `Log level for ${cat.toLowerCase()} (overrides global)`,
    defaultValue: "INFO"
  });
}

// 39d-3: INGEST_* seeds resolve the .env snapshot first, then the ENGINE's
// own registry default (the SOURCE_REGISTRY spec.defaults), so the plane
// never invents a third opinion. Measured live at the first post-39d-3
// boot: the descriptors below hardcoded defaults that DISAGREED with the
// registry (ds_latest "true" vs spec "false"; phantom/birdeye_trending
// likewise), so promoting the plane to authority flipped three feeds ON
// that the operator runs OFF. Same boot-identical discipline as
// SOLANA_RPC_URL and the secret class: the plane owns a value only once a
// row exists.
const flagSeed = (name: string, registryDefault: string): string =>
  (isTruthyFlag(process.env[name] ?? registryDefault) ? "true" : "false");

const DEFAULT_CONFIG: ConfigEntry[] = [
  ...LOG_LEVEL_ENTRIES,
  // Ingestion & Watchlist (Modules 1 & 2)
  {
    key: "MAX_TRENDING_TOKENS",
    value: "",
    category: "INGESTION",
    description: "Maximum number of trending tokens to track",
    defaultValue: String(getMaxTrendingTokens()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 0 && parseInt(v) <= 50
  },
  {
    key: "MAX_TOP_TRADERS",
    value: "",
    category: "INGESTION",
    description: "Maximum number of top traders to track",
    defaultValue: String(getMaxTopTraders()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 0 && parseInt(v) <= 50
  },
  {
    key: "INGESTION_INTERVAL_MS",
    value: "",
    category: "INGESTION",
    description: "How often to check for new trending tokens (ms)",
    defaultValue: String(getIngestionInterval()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 10000
  },
  // 39d-2: MIN_TRADER_PNL_USD / MIN_NARRATIVE_SCORE / ALPHA_EVAL_INTERVAL_MS
  // / RUGCHECK_MAX_SCORE deleted here (39a orphans, user decision — see
  // ConfigKey comment). Beta Forensics & Wallet Mirroring (Module 4).
  // 39d-2: RUGCHECK_API_URL joins the plane so the /setup wizard can show
  // + edit it (the engine reader ContractForensics stays boot-order env
  // until 39d-3 — honest RESTART PENDING badge); plain URL, NOT a secret.
  {
    key: "RUGCHECK_API_URL",
    value: "",
    category: "FORENSICS",
    description: "RugCheck API endpoint for contract forensics",
    defaultValue: getRugcheckApiUrl()
  },
  {
    key: "MIN_LIQUIDITY_USD",
    value: "",
    category: "FORENSICS",
    description: "Minimum required liquidity (USD)",
    defaultValue: String(getMinLiquidityUsd()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0
  },
  // 39d-2: MAX_TOP10_CONCENTRATION_PCT deleted (39a orphan — top10 lives
  // in recipe gates since 37a-2).
  // 39d-4 (item 4): WALLET_MIRROR_INTERVAL_MS descriptor deleted — see the
  // ConfigKey-union comment for the measurement.

  // Gamma Execution & Risk Guardrails (Module 5)
  {
    key: "MAX_TRADE_SIZE_SOL",
    value: "",
    category: "RISK",
    description: "Maximum trade size per buy (SOL)",
    defaultValue: String(getMaxTradeSizeSol()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0
  },
  {
    key: "SLIPPAGE_BPS",
    value: "",
    category: "RISK",
    description: "Maximum slippage tolerance (basis points)",
    defaultValue: String(getSlippageBps()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 0 && parseInt(v) <= 500
  },
  {
    key: "JITO_TIP_LAMPORTS",
    value: "",
    category: "RISK",
    description: "Jito tip for transaction prioritization (lamports)",
    defaultValue: String(getJitoTipLamports()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) >= 0
  },
  {
    key: "MAX_CONCURRENT_POSITIONS",
    value: "",
    category: "RISK",
    description: "Maximum number of open positions at once",
    defaultValue: String(getMaxConcurrentPositions()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 0 && parseInt(v) <= 20
  },
  // 39e item 1: env-seeded (String(getter)) like every other numeric — the
  // fresh-plane default EQUALS the env value under the operator's .env, so
  // promoting these to plane authority changed NOTHING at boot (39d-3 (a):
  // enumerate every existing authority first; no plane-invented opinion).
  {
    key: "MAX_DEPLOYED_SOL",
    value: "",
    category: "RISK",
    description: "Maximum total SOL deployed across open positions",
    defaultValue: String(getMaxDeployedSol()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 0
  },
  {
    key: "MAX_DAILY_LOSS_SOL",
    value: "",
    category: "RISK",
    description: "Session realized-PnL halt threshold (SOL)",
    defaultValue: String(getMaxDailyLossSol()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 0
  },
  {
    key: "DRY_RUN_MODE",
    value: "",
    category: "RISK",
    description: "If true, simulate trades without executing on-chain",
    // 39d-1: env is the fail-closed FIRST-RUN seed only (user-locked).
    // A persisted row loaded by init() wins afterwards, both directions.
    defaultValue: seedDryRunMode(process.env.DRY_RUN, process.env.DRY_RUN_MODE) ? "true" : "false",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "RECIPES_ENABLED",
    value: "",
    category: "RUN_MODE",
    description: "Load and evaluate enabled recipes at boot (38c scoping rules apply)",
    // Footgun split (39d): the legacy boot gate read `process.env.RECIPES_ENABLED
    // === "1"` while operators type `true` in .env. The seed accepts BOTH
    // truthy spellings; the persisted UI value wins at boot; the HOT flip
    // (start/stop watchers without restart) is 39d-3.
    defaultValue: isTruthyFlag(process.env.RECIPES_ENABLED) || process.env.RECIPES_ENABLED === "true" ? "true" : "false",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "KILL_SWITCH",
    value: "",
    category: "RUN_MODE",
    description: "Halt all buys immediately (hot read in risk.ts; env KILL_SWITCH stays as fail-safe OR)",
    defaultValue: getKillSwitch() ? "true" : "false",
    validate: (v) => v === "true" || v === "false"
  },
  // 39d-3: WEB_TOKEN on the plane (secret class — redaction machinery is
  // already shipped, so storing is safe). Seed = the .env snapshot, so a
  // fresh plane row can never disagree-with-nothing: until an explicit
  // /setup/connection write, the effective token is exactly the boot token
  // (lockout-safe, 39d-3 prompt). Empty default = fallback chain stands.
  {
    key: "WEB_TOKEN",
    value: "",
    category: "SECRETS",
    description: "Web API bearer token (hot; .env is the bootstrap fallback until written here)",
    // Empty default, same discipline as the other four secret-class keys:
    // the plane owns the value only once a row exists; effectiveWebToken()
    // resolves the .env bootstrap fallback at read time. (A cache-seeded
    // env value would mislabel the /setup source contract as "plane" with
    // no persisted row — measured in the 39d-3 fixture.)
    defaultValue: "",
    secret: true
  },
  // 39d-3: the RPC endpoint joins the plane (plain URL, NOT a secret —
  // the host already renders unmasked on /desk + /setup). Seed = .env's
  // effective URL (explicit SOLANA_RPC_URL, else the RPC_URL schema
  // default) so boot behavior is byte-identical until a write lands.
  {
    key: "SOLANA_RPC_URL",
    value: "",
    category: "CONNECTION",
    description: "Solana RPC endpoint (hot for per-call consumers; boot-cached daemons apply it at their next restart)",
    defaultValue: process.env.SOLANA_RPC_URL || process.env.RPC_URL || "",
    // Empty = "plane does not own it" (effectiveSolRpcUrl falls back to
    // env) — so the clear path must validate, same discipline as the
    // zod schema below.
    validate: (v) => v === "" || /^https?:\/\//.test(v)
  },
  // 39d-1 secret CLASS (flags only — operator values stay in .env until
  // /setup ships in 39d-2; defaults are EMPTY on purpose so nothing moves).
  {
    key: "GMGN_API_KEY",
    value: "",
    category: "SECRETS",
    description: "GMGN OpenAPI key (write-only; masked on read)",
    defaultValue: "",
    secret: true
  },
  {
    key: "BIRDEYE_API_KEY",
    value: "",
    category: "SECRETS",
    description: "Birdeye API key (write-only; masked on read)",
    defaultValue: "",
    secret: true
  },
  {
    key: "OPENAI_API_KEY",
    value: "",
    category: "SECRETS",
    description: "OpenAI-compatible LLM API key (write-only; masked on read)",
    defaultValue: "",
    secret: true
  },
  {
    key: "TELEGRAM_BOT_TOKEN",
    value: "",
    category: "SECRETS",
    description: "Telegram bot token (write-only; masked on read)",
    defaultValue: "",
    secret: true
  },
  {
    key: "SOLANA_PRIVATE_KEY",
    value: "",
    category: "SECRETS",
    description: "House wallet private key (write-only; masked on read)",
    defaultValue: "",
    secret: true
  },

  // Position Manager & Exits (Module 6)
  {
    key: "TAKE_PROFIT_PCT",
    value: "",
    category: "EXITS",
    description: "Auto-sell when profit reaches this percentage",
    defaultValue: String(getTakeProfitPct()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0
  },
  {
    key: "STOP_LOSS_PCT",
    value: "",
    category: "EXITS",
    description: "Auto-sell when loss reaches this percentage (legacy, overridden by vol stop)",
    defaultValue: String(getStopLossPct()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 1 && parseFloat(v) <= 90
  },
  {
    key: "EXIT_ATR_K",
    value: "",
    category: "EXITS",
    description: "ATR multiplier for volatility stop: stop_pct = clamp(k * hv, 8%, 25%)",
    defaultValue: String(getExitAtrK()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0 && parseFloat(v) <= 5
  },
  {
    key: "TRAILING_STOP_PCT",
    value: "",
    category: "EXITS",
    description: "Trailing stop distance below peak (%)",
    defaultValue: String(getTrailingStopPct()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0 && parseFloat(v) <= 50
  },
  {
    key: "STALE_POSITION_MINUTES",
    value: "",
    category: "EXITS",
    description: "Exit stagnant positions after this many minutes",
    defaultValue: String(getStalePositionMinutes()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 5
  },
  {
    key: "POSITION_CHECK_INTERVAL_MS",
    value: "",
    category: "EXITS",
    description: "How often to check position prices for exits (ms)",
    defaultValue: String(getPositionCheckIntervalMs()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 1000
  },
  // 39f item 1: the last env-only exit knob joins the plane; PMS reads it
  // via getNumberSafe per check (HOT), env snapshot as fail-safe fallback.
  {
    key: "POOL_DROP_PCT",
    value: "",
    category: "EXITS",
    description: "Fast-rug exit: sell when pool quote SOL drops this % below entry (0 = off; overridden by recipe exits)",
    defaultValue: String(getPoolDropPct()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 0 && parseFloat(v) <= 100
  },
  // 39f item 2: stall window joins the plane (0 = off). Seed is the SHIPPED
  // getter output, so the fresh-plane default is the effective value the
  // engine used before this key existed (45 on a stripped .env, 0 when the
  // operator declared 0 after the schema fix).
  {
    key: "STALL_SEC",
    value: "",
    category: "EXITS",
    description: "Stall exit for untagged positions: sell if no new high for this many seconds (0 = off)",
    defaultValue: String(getStallSec()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 0
  },
  // 39d-2: the real key behind the settings.db `default_clock_sec` dead
  // input (39a table A EXIT_CLOCK_SEC row — engine read PMS:124 was env
  // getter; now cache with env fallback).
  {
    key: "EXIT_CLOCK_SEC",
    value: "",
    category: "EXITS",
    description: "Global exit clock: close positions older than this (seconds; 0 = off, recipe clock overrides)",
    defaultValue: String(getExitClockSec()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) >= 0
  },

  // 39d-2: absorbed llm_* store (locked Decision: "Config is the control
  // plane"). Seeded from the env LLM defaults (NOT from settings.db —
  // migrateLlmSettings() copies the operator rows once, with per-item
  // user consent honored by the plane-wins precedence rule). LLM_BASE_URL
  // / LLM_MODEL are read per-request by web/ai.ts → genuinely HOT.
  {
    key: "LLM_BASE_URL",
    value: "",
    category: "LLM",
    description: "OpenAI-compatible endpoint for the recipe/backtest assistant",
    defaultValue: process.env.OPENAI_BASE_URL || process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1"
  },
  {
    key: "LLM_MODEL",
    value: "",
    category: "LLM",
    description: "Model name for the recipe/backtest assistant",
    defaultValue: process.env.MODEL_NAME || process.env.LARGE_OPENAI_MODEL || "Qwen2.5:3b"
  },

  // Ingestion source flags (phase 6A)
  {
    key: "INGEST_DEXSCREENER_LATEST",
    value: "",
    category: "INGESTION",
    description: "Enable DexScreener latest launches board",
    defaultValue: flagSeed("INGEST_DEXSCREENER_LATEST", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_DEXSCREENER_TRENDING",
    value: "",
    category: "INGESTION",
    description: "Enable DexScreener trending (undocumented endpoint)",
    defaultValue: flagSeed("INGEST_DEXSCREENER_TRENDING", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_DEXSCREENER_TRENDING_BULLISH",
    value: "",
    category: "INGESTION",
    description: "Use DexScreener /tokens/trending-bullish/v1",
    defaultValue: flagSeed("INGEST_DEXSCREENER_TRENDING_BULLISH", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_BIRDEYE_TRENDING",
    value: "",
    category: "INGESTION",
    description: "Enable Birdeye trending token ingestion",
    defaultValue: flagSeed("INGEST_BIRDEYE_TRENDING", "true"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_BIRDEYE_NEW_LISTING",
    value: "",
    category: "INGESTION",
    description: "Enable Birdeye new listing ingestion (replaces dead Dex latest)",
    defaultValue: flagSeed("INGEST_BIRDEYE_NEW_LISTING", "true"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_BIRDEYE_TOP_TRADERS",
    value: "",
    category: "INGESTION",
    description: "Enable Birdeye top traders ingestion",
    defaultValue: flagSeed("INGEST_BIRDEYE_TOP_TRADERS", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_PHANTOM",
    value: "",
    category: "INGESTION",
    description: "Enable Phantom explore trending (parked in 6A)",
    defaultValue: flagSeed("INGEST_PHANTOM", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  // 39d-4 (item 2): parity trio. flagSeed registry defaults copied from
  // each watcher's spec.defaults (MigrationEdgeWatcher.ts:526,
  // DexScreenerBoostsWatcher.ts:225, DexScreenerProfilesWatcher.ts:211 —
  // all "false", identical to the zod schema defaults in env.ts:43-44,526),
  // so promoting these keys to plane authority flips NOTHING at boot.
  {
    key: "INGEST_MIGRATION_EDGE",
    value: "",
    category: "INGESTION",
    description: "Enable the migration-edge watcher (candidate feed since 40a prep)",
    defaultValue: flagSeed("INGEST_MIGRATION_EDGE", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_DEXSCREENER_BOOSTS",
    value: "",
    category: "INGESTION",
    description: "Enable DexScreener token-boosts watcher",
    defaultValue: flagSeed("INGEST_DEXSCREENER_BOOSTS", "false"),
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_DEXSCREENER_PROFILES",
    value: "",
    category: "INGESTION",
    description: "Enable DexScreener enhanced-profiles watcher",
    defaultValue: flagSeed("INGEST_DEXSCREENER_PROFILES", "false"),
    validate: (v) => v === "true" || v === "false"
  }
];

export class ConfigService {
  private cache: Map<ConfigKey, string>;
  private emitter = new EventEmitter();
  private _initialized = false;
  /** 39d-1: db injection seam (the pattern the 38c architect review
   * endorsed: constructor-level, durable, no mock.module ordering
   * fragility). Defaults to the live watchlist db; fixtures inject a temp
   * `config_settings` db and never touch the operator plane. */
  private _getDb: () => any;

  constructor(getDb?: () => any) {
    this.cache = new Map();
    this._getDb = getDb ?? (() => watchlistService.getDb());
    this.loadDefaults();
  }

  private loadDefaults() {
    for (const entry of DEFAULT_CONFIG) {
      this.cache.set(entry.key, entry.defaultValue);
    }
  }

  /**
   * 39d-1: the persisted-override boot load (plan row 39d-1 item 1; kills
   * the 39a "the persistence is a lie" finding — config_settings rows were
   * written by set() but NEVER re-read, so every restart silently reverted
   * to env defaults).
   *
   * Precedence (locked): env default (loadDefaults, seed semantics) THEN a
   * persisted config_settings row WINS — with typed validation: a persisted
   * row that fails its key's validator is skipped with a loud warn, never
   * silently trusted; unknown/stale rows are counted and ignored. Idempotent.
   *
   * MUST be awaited in index.ts before any consumer reads the cache. Safe
   * on a bare app import (tests): if the DB read throws, defaults stand.
   * Reloadable: every call re-reads and re-applies persisted rows (call
   * again only when you WANT in-process flips overwritten by the plane).
   *
   * Locked precedence addendum (user 2026-12-11): if NO persisted
   * DRY_RUN_MODE row exists, the env-seeded choice is PERSISTED on first
   * load, so the first explicit operator flip afterwards starts from a row
   * and a fresh db can never drift into LIVE silently.
   */
  async init(): Promise<void> {
    this._initialized = true;

    let rows: { key: string; value: string | null }[] = [];
    let db: any = null;
    try {
      db = this._getDb();
      rows = db.prepare("SELECT key, value FROM config_settings").all() as any;
    } catch (e: any) {
      logger.warn("CONFIG", "ConfigService", "persisted config load failed; running on env defaults", { error: e.message });
      return;
    }

    const byKey = new Map(DEFAULT_CONFIG.map((e) => [e.key as string, e]));
    let applied = 0;
    let stale = 0;
    let rejected = 0;

    for (const row of rows) {
      const entry = byKey.get(row.key);
      if (!entry || row.value === null) {
        stale++;
        continue;
      }
      // Typed coercion gate: same validator set() would have enforced.
      // A corrupt/legacy row must not poison a good boot.
      if (entry.validate && !entry.validate(row.value)) {
        rejected++;
        logger.warn("CONFIG", "ConfigService", `persisted row for ${row.key} failed validation; keeping env default`, {
          persisted: entry.secret ? "[redacted]" : row.value,
          default: entry.secret ? "[redacted]" : entry.defaultValue
        });
        continue;
      }
      this.cache.set(entry.key as ConfigKey, row.value);
      applied++;
    }

    // Persist the env-seeded dry-run choice when the plane has no row yet
    // ("seed from env, then persist the seeded choice" — locked table).
    try {
      const hasDryRunRow = rows.some((r) => r.key === "DRY_RUN_MODE" && r.value !== null);
      if (!hasDryRunRow) {
        db.prepare(`
          INSERT OR REPLACE INTO config_settings (key, value, category, description, updated_at)
          VALUES (?, ?, 'RISK', 'If true, simulate trades without executing on-chain', CURRENT_TIMESTAMP)
        `).run("DRY_RUN_MODE", this.cache.get("DRY_RUN_MODE") ?? "true");
        logger.info("CONFIG", "ConfigService", "no persisted DRY_RUN_MODE row; persisted the env-seeded choice", {
          seeded: this.cache.get("DRY_RUN_MODE")
        });
      }
    } catch (e: any) {
      logger.warn("CONFIG", "ConfigService", "failed to persist seeded DRY_RUN_MODE; continuing", { error: e.message });
    }

    logger.info("CONFIG", "ConfigService", "persisted config loaded (overrides env defaults)", {
      rows: rows.length,
      applied,
      stale,
      rejected
    });
  }

  /** Whether a key belongs to the secret class (39d-1). */
  isSecret(key: string): boolean {
    return DEFAULT_CONFIG.some((e) => e.key === key && e.secret === true);
  }

  /** Surface-safe view of a value for ANY log line, event payload, or GET
   * body: secret values render "set"/"" and nothing else. */
  displayValue(key: string, value: string): string {
    if (!this.isSecret(key)) return value;
    return value ? "set" : "";
  }

  /**
   * Get a configuration value. Returns cached value for microsecond access.
   */
  get(key: ConfigKey): string {
    const value = this.cache.get(key);
    if (value === undefined) {
      throw new Error(`Configuration key not found: ${key}`);
    }
    return value;
  }

  /**
   * Get a numeric configuration value.
   */
  getNumber(key: ConfigKey): number {
    const value = this.get(key);
    const num = parseFloat(value);
    if (isNaN(num)) {
      throw new Error(`Configuration value for ${key} is not a number: ${value}`);
    }
    return num;
  }

  /**
   * Get a boolean configuration value.
   */
  getBoolean(key: ConfigKey): boolean {
    return this.get(key).toLowerCase() === "true";
  }

  /**
   * Get a string configuration value.
   */
  getString(key: ConfigKey): string {
    return this.get(key);
  }

  /**
   * Set a string configuration value without numeric validation.
   * Used for log levels and other free-form string values.
   */
  setString(key: ConfigKey, value: string): void {
    this.cache.set(key, value);
    // Persist to DB
    try {
      const db = this._getDb();
      db.prepare(`
        INSERT OR REPLACE INTO config_settings (key, value, category, description, updated_at)
        VALUES (?, ?, 'LOGGING', 'Log level', CURRENT_TIMESTAMP)
      `).run(key, value);
    } catch (e) {
      logger.error("CONFIG", "ConfigService", `Failed to persist config ${key}`, { error: e.message });
    }
    // 39d-1 secret class: the event never carries a secret value.
    this.emitter.emit("configUpdated", { key, value: this.displayValue(key, value) });
  }

  /**
   * Set a configuration value. Updates DB, cache, and emits change event.
   */
  async set(key: ConfigKey, value: any): Promise<void> {
    const entry = DEFAULT_CONFIG.find(e => e.key === key);
    if (!entry) {
      throw new Error(`Unknown configuration key: ${key}`);
    }

    const strValue = String(value);

    // Validate if validator exists
    if (entry.validate && !entry.validate(strValue)) {
      throw new Error(`Invalid value for ${key}: ${strValue}. Validator failed.`);
    }

    // Validate and coerce with Zod schema
    try {
      const schema = this.getSchemaFor(key);
      const validatedValue = schema.parse(strValue);
      this.cache.set(key, String(validatedValue));
    } catch (e) {
      if (e instanceof z.ZodError) {
        throw new Error(`Invalid value for ${key}: ${e.errors[0].message}`);
      }
      throw e;
    }

    // Persist to DB
    try {
      const db = this._getDb();
      db.prepare(`
        INSERT OR REPLACE INTO config_settings (key, value, category, description, updated_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      `).run(key, strValue, entry.category, entry.description);
    } catch (e) {
      logger.error("CONFIG", "ConfigService", `Failed to persist config ${key}`, { error: e.message });
    }

    // Emit change event + success log — 39d-1 secret class: a secret value
    // goes to NEITHER (the `Updated K = V` line was the measured leak vector
    // for operator log-paste/screenshots; the row in the DB is the value's
    // only resting place, per the locked Decisions entry).
    const display = this.displayValue(key, strValue);
    this.emitter.emit("configUpdated", { key, value: display });
    logger.info("CONFIG", "ConfigService", `Updated ${key} = ${display}`);
  }

  /**
   * Toggle a boolean configuration value.
   */
  async toggle(key: ConfigKey): Promise<void> {
    const current = this.getBoolean(key);
    await this.set(key, !current);
  }

  /**
   * Subscribe to configuration changes.
   */
  on(key: "configUpdated", callback: (event: { key: ConfigKey, value: string }) => void) {
    this.emitter.on(key, callback);
  }

  /**
   * 39d-1 hot read for the run-mode switches (KILL_SWITCH first; risk.ts).
   * getBoolean THROWS on an unknown key, which is the wrong failure mode
   * for a kill switch: a config-plane read failure must never open the
   * gate. On any read failure here we fall back to the env getter, so the
   * env KILL_SWITCH=1 posture keeps halting even if the cache breaks.
   */
  getBooleanSafe(key: ConfigKey, fallback: boolean): boolean {
    try {
      return this.getBoolean(key);
    } catch {
      return fallback;
    }
  }

  /**
   * 39d-2: numeric sibling of getBooleanSafe. The repointed engine readers
   * (risk.maxTradeSizeSol, PMS exit clock, watcher cadences) must never
   * crash a money or poll path on a config-plane read failure — on any
   * miss/NaN they fall back to the env snapshot, i.e. the pre-39d-2
   * behavior, which is the correct fail-safe direction.
   */
  getNumberSafe(key: ConfigKey, fallback: number): number {
    try {
      return this.getNumber(key);
    } catch {
      return fallback;
    }
  }

  /**
   * 39d-3: THE effective Solana RPC URL — plane value when non-empty,
   * otherwise the .env bootstrap fallback (explicit SOLANA_RPC_URL, then
   * the RPC_URL schema default). Locked plane-over-env precedence (39d
   * Decisions: "Config is the control plane; .env is bootstrap-only").
   * Empty string only when NEITHER side carries an endpoint.
   */
  effectiveSolRpcUrl(): string {
    try {
      const plane = this.getString("SOLANA_RPC_URL");
      if (plane) return plane;
    } catch {}
    return process.env.SOLANA_RPC_URL || process.env.RPC_URL || "";
  }

  /**
   * 39d-3: effective WEB_TOKEN — plane wins; .env is the bootstrap
   * fallback. With NO plane row the result is exactly `process.env.WEB_TOKEN`
   * (middleware byte-identical to the pre-39d-3 boot snapshot read), and a
   * WRONG write only replaces the token the operator just typed — they
   * already hold it, so the write can never lock the only browser on the
   * box out without their knowledge (the 39d-3 lockout-safety rule).
   */
  effectiveWebToken(): string {
    try {
      const plane = this.getString("WEB_TOKEN");
      if (plane) return plane;
    } catch {}
    return process.env.WEB_TOKEN || "";
  }

  /**
   * 39d-3: shared plane-over-env secret getter (GMGN/BIRDEYE class).
   * Plane row wins once an explicit /setup write exists; the env snapshot
   * is the bootstrap fallback. Call-time read => hot for any consumer that
   * re-reads per use (the 39d-2 locked rule: nothing is COPIED plane→env
   * or env→plane — the reader resolves the effective value instead).
   */
  effectiveSecret(key: ConfigKey, envName?: string): string {
    try {
      const plane = this.getString(key);
      if (plane) return plane;
    } catch {}
    return process.env[envName ?? key] || "";
  }

  /**
   * 39d-2: absorb the legacy settings.db llm_* store into the plane
   * (locked Decision: "Config is the control plane; .env is bootstrap-
   * only"; user decision 2026-12-11: MIGRATE the operator rows).
   *
   * Idempotent + plane-wins: a mapped key migrates ONLY when the plane has
   * no persisted row for it. After the first run the plane row exists and
   * wins forever; settings.db keeps its rows untouched (append-only
   * discipline — deprecate, do not delete) and becomes zero-reader for
   * llm_* once ai.ts reads the plane.
   *
   * Mapping: llm_base_url → LLM_BASE_URL, llm_model → LLM_MODEL,
   * llm_api_key → OPENAI_API_KEY (secret class — the value moves only with
   * this explicit migration, honoring the per-item user YES; it is written
   * via SQL directly, NEVER through a log line, and the summary reports
   * migrated keys only). Legacy reader is injectable so fixtures never
   * touch the operator settings.db.
   */
  async migrateLlmSettings(
    getLegacy?: (key: string) => string | null
  ): Promise<{ migrated: string[]; skipped: string[] }> {
    const readLegacy = getLegacy ?? ((k: string) => {
      // Lazy require: keeps the SettingsService singleton (and its
      // better-sqlite3 handle) out of every ConfigService import graph
      // until a boot actually migrates.
      const { getSetting } = require("./SettingsService.ts");
      return getSetting(k);
    });
    const MAP: { legacy: string; plane: ConfigKey }[] = [
      { legacy: "llm_base_url", plane: "LLM_BASE_URL" },
      { legacy: "llm_model", plane: "LLM_MODEL" },
      { legacy: "llm_api_key", plane: "OPENAI_API_KEY" },
    ];
    const migrated: string[] = [];
    const skipped: string[] = [];
    let db: any = null;
    try {
      db = this._getDb();
    } catch (e: any) {
      logger.warn("CONFIG", "ConfigService", "llm absorb skipped: plane unavailable", { error: e.message });
      return { migrated, skipped: MAP.map((m) => m.plane) };
    }
    for (const { legacy, plane } of MAP) {
      let legacyVal: string | null = null;
      try {
        legacyVal = readLegacy(legacy);
      } catch {
        legacyVal = null;
      }
      if (legacyVal === null || legacyVal === "") {
        skipped.push(plane);
        continue;
      }
      try {
        const row = db.prepare("SELECT value FROM config_settings WHERE key = ?").get(plane) as any;
        if (row && row.value !== null && row.value !== "") {
          // Plane already owns this knob — plane wins, no clobber.
          skipped.push(plane);
          continue;
        }
        const entry = DEFAULT_CONFIG.find((e) => e.key === plane);
        db.prepare(`
          INSERT OR REPLACE INTO config_settings (key, value, category, description, updated_at)
          VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
        `).run(plane, legacyVal, entry?.category ?? "LLM", entry?.description ?? `absorbed from settings.db ${legacy}`);
        this.cache.set(plane, legacyVal);
        migrated.push(plane);
      } catch (e: any) {
        logger.warn("CONFIG", "ConfigService", `llm absorb failed for ${plane}`, { error: e.message });
        skipped.push(plane);
      }
    }
    if (migrated.length) {
      // Keys only — never values (OPENAI_API_KEY may be in the set).
      logger.info("CONFIG", "ConfigService", "settings.db llm_* absorbed into the plane (plane wins from now on)", {
        migrated,
        skipped
      });
    }
    return { migrated, skipped };
  }

  private getSchemaFor(key: ConfigKey): z.ZodTypeAny {
    switch (key) {
      // Ingestion & Watchlist
      case "MAX_TRENDING_TOKENS":
        return z.coerce.number().int().min(1).max(50);
      case "MAX_TOP_TRADERS":
        return z.coerce.number().int().min(1).max(50);
      case "INGESTION_INTERVAL_MS":
        return z.coerce.number().int().min(10000);
      // 39d-2: the orphan cases (MIN_TRADER_PNL_USD / MIN_NARRATIVE_SCORE /
      // ALPHA_EVAL_INTERVAL_MS / RUGCHECK_MAX_SCORE / MAX_TOP10_..._PCT)
      // went away with their keys.
      // Beta Forensics (39d-4: WALLET_MIRROR_INTERVAL_MS case deleted with
      // its key — item 4, knob-without-engine)
      case "MIN_LIQUIDITY_USD":
        return z.coerce.number().min(0);

      // Gamma Execution & Risk Guardrails
      case "MAX_TRADE_SIZE_SOL":
        return z.coerce.number().min(0);
      case "SLIPPAGE_BPS":
        return z.coerce.number().int().min(1).max(500);
      case "JITO_TIP_LAMPORTS":
        return z.coerce.number().int().min(0);
      case "MAX_CONCURRENT_POSITIONS":
        return z.coerce.number().int().min(1).max(20);
      // 39e item 1: explicit despite the z.string() fallthrough — the
      // numeric caps deserve the coercion + floor, not a free-form string.
      case "MAX_DEPLOYED_SOL":
      case "MAX_DAILY_LOSS_SOL":
        return z.coerce.number().min(0);
      case "DRY_RUN_MODE":
        return z.enum(["true", "false"]);
      case "RECIPES_ENABLED":
      case "KILL_SWITCH":
        return z.enum(["true", "false"]);

      // Position Manager & Exits
      case "TAKE_PROFIT_PCT":
        return z.coerce.number().min(0);
      case "STOP_LOSS_PCT":
        return z.coerce.number().min(1).max(90);
      case "EXIT_ATR_K":
        return z.coerce.number().min(0.5).max(5);
      case "TRAILING_STOP_PCT":
        return z.coerce.number().min(0).max(50);
      case "STALE_POSITION_MINUTES":
        return z.coerce.number().int().min(5);
      case "POSITION_CHECK_INTERVAL_MS":
        return z.coerce.number().int().min(1000);
      // 39f: exit knobs deserve explicit numeric coercion + floors, not the
      // free-form string fallthrough (39e discipline).
      case "POOL_DROP_PCT":
      case "STALL_SEC":
        return z.coerce.number().min(0);
      case "EXIT_CLOCK_SEC":
        return z.coerce.number().int().min(0);
      case "RUGCHECK_API_URL":
        // 39d-2: plain URL key — must parse as http(s), never blank.
        return z.string().min(1).refine((v) => /^https?:\/\//.test(v), { message: "must be an http(s) URL" });
      // 39d-3: the RPC endpoint rides the same URL discipline as RugCheck
      // (entry-level validate() additionally keeps init() from re-injecting
      // a corrupt persisted row; the empty seed never hits a validator).
      case "SOLANA_RPC_URL":
        return z.string().refine((v) => v === "" || /^https?:\/\//.test(v), { message: "must be an http(s) URL" });

      // Log levels
      case "LOG_LEVEL":
        return z.enum(["DEBUG", "INFO", "WARN", "ERROR", "SILENT"]);
    }

    // Default for LOG_LEVEL_* categories
    if (key.startsWith("LOG_LEVEL_")) {
      return z.enum(["DEBUG", "INFO", "WARN", "ERROR", "SILENT"]);
    }

    return z.string();
  }

  getAll(): Map<string, { key: ConfigKey, value: string, description: string, secret?: boolean }[]> {
    const grouped = new Map<string, { key: ConfigKey, value: string, description: string, secret?: boolean }[]>();

    for (const entry of DEFAULT_CONFIG) {
      if (!grouped.has(entry.category)) {
        grouped.set(entry.category, []);
      }
      const raw = this.cache.get(entry.key) || entry.defaultValue;
      grouped.get(entry.category)!.push({
        key: entry.key,
        // 39d-1: GET-mask — secret values surface "set"/"" here too; the
        // Telegram /config dashboard (getAll's only consumer) copies these
        // values straight into chat.
        value: this.displayValue(entry.key, raw),
        description: entry.description,
        ...(entry.secret ? { secret: true } : {})
      });
    }

    return grouped;
  }
}

// 39d-1: class is exported (see `export class` above) — fixtures build
// FRESH instances with an injected temp db to pin boot precedence + the
// secret class without mutating the operator plane (38c lesson:
// constructor-level seam beats mock.module ordering fragility).
export const configService = new ConfigService();
export default configService;
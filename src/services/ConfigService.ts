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
  getTakeProfitPct,
  getStopLossPct,
  getTrailingStopPct,
  getStalePositionMinutes,
  getPositionCheckIntervalMs,
  getRugcheckApiUrl,
  getMinLiquidityUsd,
  getMaxTop10ConcentrationPct,
  getWalletMirrorInterval,
  getExitAtrK,
  isDryRun
} from "../utils/env.ts";

export type ConfigKey =
  | "MAX_TRENDING_TOKENS"
  | "MAX_TOP_TRADERS"
  | "INGESTION_INTERVAL_MS"
  | "MIN_TRADER_PNL_USD"
  | "MIN_NARRATIVE_SCORE"
  | "ALPHA_EVAL_INTERVAL_MS"
  | "RUGCHECK_MAX_SCORE"
  | "MIN_LIQUIDITY_USD"
  | "MAX_TOP10_CONCENTRATION_PCT"
  | "WALLET_MIRROR_INTERVAL_MS"
  | "MAX_TRADE_SIZE_SOL"
  | "SLIPPAGE_BPS"
  | "JITO_TIP_LAMPORTS"
  | "MAX_CONCURRENT_POSITIONS"
  | "DRY_RUN_MODE"
  | "TAKE_PROFIT_PCT"
  | "STOP_LOSS_PCT"
  | "EXIT_ATR_K"
  | "TRAILING_STOP_PCT"
  | "STALE_POSITION_MINUTES"
  | "POSITION_CHECK_INTERVAL_MS"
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
  | "INGEST_PHANTOM";

interface ConfigEntry {
  key: ConfigKey;
  value: string;
  category: string;
  description: string;
  defaultValue: string;
  validate?: (value: string) => boolean;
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
  {
    key: "MIN_TRADER_PNL_USD",
    value: "",
    category: "INGESTION",
    description: "Minimum 7-day PnL for top trader inclusion (USD)",
    defaultValue: "1000",
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 0
  },

  // Alpha Social Evaluator (Module 3)
  {
    key: "MIN_NARRATIVE_SCORE",
    value: "",
    category: "EVALUATOR",
    description: "Minimum narrative score to pass evaluation (0-1)",
    defaultValue: "0.75",
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) >= 0 && parseFloat(v) <= 1
  },
  {
    key: "ALPHA_EVAL_INTERVAL_MS",
    value: "",
    category: "EVALUATOR",
    description: "How often Alpha evaluates narrative signals (ms)",
    defaultValue: "180000",
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 10000
  },

  // Beta Forensics & Wallet Mirroring (Module 4)
  {
    key: "RUGCHECK_MAX_SCORE",
    value: "",
    category: "FORENSICS",
    description: "Maximum RugCheck score to pass evaluation",
    defaultValue: "15",
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) >= 0 && parseInt(v) <= 100
  },
  {
    key: "MIN_LIQUIDITY_USD",
    value: "",
    category: "FORENSICS",
    description: "Minimum required liquidity (USD)",
    defaultValue: String(getMinLiquidityUsd()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0
  },
  {
    key: "MAX_TOP10_CONCENTRATION_PCT",
    value: "",
    category: "FORENSICS",
    description: "Maximum top 10 holder concentration (%)",
    defaultValue: String(getMaxTop10ConcentrationPct()),
    validate: (v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0 && parseFloat(v) <= 100
  },
  {
    key: "WALLET_MIRROR_INTERVAL_MS",
    value: "",
    category: "FORENSICS",
    description: "How often to mirror top trader wallets (ms)",
    defaultValue: String(getWalletMirrorInterval()),
    validate: (v) => !isNaN(parseInt(v)) && parseInt(v) > 10000
  },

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
  {
    key: "DRY_RUN_MODE",
    value: "",
    category: "RISK",
    description: "If true, simulate trades without executing on-chain",
    defaultValue: isDryRun() ? "true" : "false",
    validate: (v) => v === "true" || v === "false"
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

  // Ingestion source flags (phase 6A)
  {
    key: "INGEST_DEXSCREENER_LATEST",
    value: "",
    category: "INGESTION",
    description: "Enable DexScreener latest launches board",
    defaultValue: "true",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_DEXSCREENER_TRENDING",
    value: "",
    category: "INGESTION",
    description: "Enable DexScreener trending (undocumented endpoint)",
    defaultValue: "false",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_DEXSCREENER_TRENDING_BULLISH",
    value: "",
    category: "INGESTION",
    description: "Use DexScreener /tokens/trending-bullish/v1",
    defaultValue: "false",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_BIRDEYE_TRENDING",
    value: "",
    category: "INGESTION",
    description: "Enable Birdeye trending token ingestion",
    defaultValue: "true",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_BIRDEYE_NEW_LISTING",
    value: "",
    category: "INGESTION",
    description: "Enable Birdeye new listing ingestion (replaces dead Dex latest)",
    defaultValue: "true",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_BIRDEYE_TOP_TRADERS",
    value: "",
    category: "INGESTION",
    description: "Enable Birdeye top traders ingestion",
    defaultValue: "false",
    validate: (v) => v === "true" || v === "false"
  },
  {
    key: "INGEST_PHANTOM",
    value: "",
    category: "INGESTION",
    description: "Enable Phantom explore trending (parked in 6A)",
    defaultValue: "false",
    validate: (v) => v === "true" || v === "false"
  }
];

class ConfigService {
  private cache: Map<ConfigKey, string>;
  private emitter = new EventEmitter();

  constructor() {
    this.cache = new Map();
    this.loadDefaults();
  }

  private loadDefaults() {
    for (const entry of DEFAULT_CONFIG) {
      this.cache.set(entry.key, entry.defaultValue);
    }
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
      const db = watchlistService.getDb();
      db.prepare(`
        INSERT OR REPLACE INTO config_settings (key, value, category, description, updated_at)
        VALUES (?, ?, 'LOGGING', 'Log level', CURRENT_TIMESTAMP)
      `).run(key, value);
    } catch (e) {
      logger.error("CONFIG", "ConfigService", `Failed to persist config ${key}`, { error: e.message });
    }
    this.emitter.emit("configUpdated", { key, value });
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
      const db = watchlistService.getDb();
      db.prepare(`
        INSERT OR REPLACE INTO config_settings (key, value, category, description, updated_at)
        VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
      `).run(key, strValue, entry.category, entry.description);
    } catch (e) {
      logger.error("CONFIG", "ConfigService", `Failed to persist config ${key}`, { error: e.message });
    }

    // Emit change event
    this.emitter.emit("configUpdated", { key, value: strValue });
    logger.info("CONFIG", "ConfigService", `Updated ${key} = ${strValue}`);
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

  private getSchemaFor(key: ConfigKey): z.ZodTypeAny {
    switch (key) {
      // Ingestion & Watchlist
      case "MAX_TRENDING_TOKENS":
        return z.coerce.number().int().min(1).max(50);
      case "MAX_TOP_TRADERS":
        return z.coerce.number().int().min(1).max(50);
      case "INGESTION_INTERVAL_MS":
        return z.coerce.number().int().min(10000);
      case "MIN_TRADER_PNL_USD":
        return z.coerce.number().min(0);

      // Alpha Social Evaluator
      case "MIN_NARRATIVE_SCORE":
        return z.coerce.number().min(0).max(1);
      case "ALPHA_EVAL_INTERVAL_MS":
        return z.coerce.number().int().min(10000);

      // Beta Forensics & Wallet Mirroring
      case "RUGCHECK_MAX_SCORE":
        return z.coerce.number().int().min(0).max(100);
      case "MIN_LIQUIDITY_USD":
        return z.coerce.number().min(0);
      case "MAX_TOP10_CONCENTRATION_PCT":
        return z.coerce.number().min(0).max(100);
      case "WALLET_MIRROR_INTERVAL_MS":
        return z.coerce.number().int().min(10000);

      // Gamma Execution & Risk Guardrails
      case "MAX_TRADE_SIZE_SOL":
        return z.coerce.number().min(0);
      case "SLIPPAGE_BPS":
        return z.coerce.number().int().min(1).max(500);
      case "JITO_TIP_LAMPORTS":
        return z.coerce.number().int().min(0);
      case "MAX_CONCURRENT_POSITIONS":
        return z.coerce.number().int().min(1).max(20);
      case "DRY_RUN_MODE":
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

  getAll(): Map<string, { key: ConfigKey, value: string, description: string }[]> {
    const grouped = new Map<string, { key: ConfigKey, value: string, description: string }[]>();

    for (const entry of DEFAULT_CONFIG) {
      if (!grouped.has(entry.category)) {
        grouped.set(entry.category, []);
      }
      grouped.get(entry.category)!.push({
        key: entry.key,
        value: this.cache.get(entry.key) || entry.defaultValue,
        description: entry.description
      });
    }

    return grouped;
  }
}

export const configService = new ConfigService();
export default configService;
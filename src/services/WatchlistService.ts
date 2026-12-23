import Database from "better-sqlite3";
import type { BetaVerdict } from "../evaluators/BetaContractEvaluator.ts";
import { join, dirname } from "path";
import { existsSync, mkdirSync } from "fs";
import {
  getMaxTrendingTokens,
  getMaxTopTraders,
  // 39d-1: isDryRun() function import dropped — the one mode read
  // (getDashboardMetrics) uses the persisted cache; the getOpenPositions /
  // hasPosition parameter named isDryRun is just a boolean arg.
} from "../utils/env.ts";
import { logger } from "./LoggerService.ts";
import { configService } from "./ConfigService.ts";
import { aggregateBook } from "./TradeBookService.ts";


export interface WatchedToken {
  mint_address: string;
  symbol: string;
  narrative_score: number;
  volume_24h: number;
  added_by_agent: string;
  added_at: string;
  last_updated: string;
}

export interface WatchedTokenInput {
  mint_address: string;
  symbol: string;
  narrative_score: number;
  volume_24h: number;
  added_by_agent: string;
}

export interface WatchedTrader {
  wallet_address: string;
  label: string;
  win_rate_7d: number;
  pnl_7d_usd: number;
  added_by_agent: string;
  added_at: string;
  last_updated: string;
}

export interface WatchedTraderInput {
  wallet_address: string;
  label: string;
  win_rate_7d: number;
  pnl_7d_usd: number;
  added_by_agent: string;
}

export interface JournalEntry {
  position_id?: number;
  mint_address: string;
  symbol: string;
  event_type: "BUY_INTENT" | "BUY_EXECUTED" | "BUY_FAILED" | "STOP_LOSS_UPDATED" | "SELL_EXECUTED" | "PRUNED";
  price_usd?: number;
  amount_sol?: number;
  conviction_score?: number;
  reason?: string;
  tx_signature?: string;
}

export interface PositionMetric {
  id: number;
  mint_address: string;
  symbol: string;
  amount_sol: number;
  entry_price_usd: number;
  peak_price_usd: number;
  current_price_usd: number;
  unrealized_pnl_sol: number;
  unrealized_pnl_pct: number;
  drop_from_peak_pct: number;
  trailing_stop_level_usd: number;
  trailing_tier: string;
  entered_at: string;
  buy_tx_signature: string;
  source: string | null;
}

export interface DashboardMetrics {
  portfolio: {
    active_positions_count: number;
    max_positions: number;
    total_sol_deployed: number;
    unrealized_pnl_sol: number;
    realized_pnl_usd: number;
    win_rate_pct: number;
    total_trades_closed: number;
  };
  positions: PositionMetric[];
  pipeline: {
    // 40A: plan-driven entry queue + draining legacy alpha queue (both named).
    pending_eval: number;
    pending_alpha: number;
    alpha_passed: number;
    beta_passed: number;
    evaluating: number;
  };
  recent_journal: any[];
}

// 40A (38b recipes/db.ts precedent): optional path override so fixtures
// drive the SHIPPED schema-migration + queue-selector code against a temp db.
// Production sets nothing and keeps the .eliza path. Read once at import —
// set the env before importing (a `?tag` fresh import re-executes the module).
const DB_PATH = process.env.WATCHLIST_DB_PATH || join(__dirname, "../../.eliza/watchlist.db");

class WatchlistService {
  private db: Database.Database;
  // 39f item 1 (repoint class): caps followed a constructor-cached env read,
  // so the plane row fed ONLY the tg card and a UI change never bit. The
  // fields are now accessors re-reading the plane cache per call (HOT), env
  // snapshot as fail-safe.
  private get maxTokens(): number {
    return configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens());
  }
  private get maxTraders(): number {
    return configService.getNumberSafe("MAX_TOP_TRADERS", getMaxTopTraders());
  }

  constructor() {
    const dbDir = join(__dirname, "../../.eliza");
    if (!existsSync(dbDir)) {
      mkdirSync(dbDir, { recursive: true });
    }

    this.db = new Database(DB_PATH);
    this.db.pragma("journal_mode = WAL");
    this.db.pragma("foreign_keys = ON");
    this.initializeSchema();
    this.migrateSchema();
  }

  private migrateSchema() {
    try {
      const columns = this.db.prepare("PRAGMA table_info(watched_tokens)").all() as any[];
      const columnNames = new Set(columns.map(c => c.name));

      if (!columnNames.has('alpha_decision')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_decision TEXT");
        console.log("[WATCHLIST][migrateSchema] Added alpha_decision column");
      }
      if (!columnNames.has('alpha_confidence')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_confidence REAL");
        console.log("[WATCHLIST][migrateSchema] Added alpha_confidence column");
      }
      if (!columnNames.has('alpha_narrative_score')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_narrative_score REAL");
        console.log("[WATCHLIST][migrateSchema] Added alpha_narrative_score column");
      }
      if (!columnNames.has('alpha_organicity_score')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_organicity_score REAL");
        console.log("[WATCHLIST][migrateSchema] Added alpha_organicity_score column");
      }
      if (!columnNames.has('alpha_category')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_category TEXT");
        console.log("[WATCHLIST][migrateSchema] Added alpha_category column");
      }
      if (!columnNames.has('alpha_reasoning')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_reasoning TEXT");
      }
      if (!columnNames.has('beta_decision')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_decision TEXT");
      }
      if (!columnNames.has('beta_confidence')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_confidence REAL");
      }
      if (!columnNames.has('beta_security_score')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_security_score REAL");
      }
      if (!columnNames.has('beta_mint_disabled')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_mint_disabled INTEGER DEFAULT 0");
      }
      if (!columnNames.has('beta_freeze_disabled')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_freeze_disabled INTEGER DEFAULT 0");
      }
      if (!columnNames.has('beta_reasons')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_reasons TEXT");
      }
      if (!columnNames.has('alpha_used_fallback')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN alpha_used_fallback INTEGER DEFAULT 0");
      }

      // Phase 2A: trades journal table (append-only tape of attempts)
      try {
        this.db.exec(`
          CREATE TABLE IF NOT EXISTS trades (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            client_order_id TEXT UNIQUE,
            mint TEXT NOT NULL,
            symbol TEXT,
            side TEXT NOT NULL,
            mode TEXT NOT NULL,
            qty_raw TEXT,
            sol_in REAL,
            sol_out REAL,
            px_quote REAL,
            px_mark REAL,
            tx_sig TEXT,
            status TEXT NOT NULL,
            reason TEXT,
            created_at INTEGER NOT NULL
          )
        `);
        console.log("[WATCHLIST][migrateSchema] trades journal table ready");
      } catch (e: any) {
        console.warn(`[WATCHLIST][migrateSchema] trades table creation failed: ${e.message}`);
      }

      // Position price tracking columns
      const positionColumns = this.db.prepare("PRAGMA table_info(positions)").all() as any[];
      const positionColumnNames = new Set(positionColumns.map(c => c.name));

      if (!positionColumnNames.has('current_price_usd')) {
        this.db.exec("ALTER TABLE positions ADD COLUMN current_price_usd REAL DEFAULT 0");
        console.log("[WATCHLIST][migrateSchema] Added current_price_usd column to positions");
      }
      if (!positionColumnNames.has('unrealized_pnl_usd')) {
        this.db.exec("ALTER TABLE positions ADD COLUMN unrealized_pnl_usd REAL DEFAULT 0");
        console.log("[WATCHLIST][migrateSchema] Added unrealized_pnl_usd column to positions");
      }
      if (!positionColumnNames.has('unrealized_pnl_pct')) {
        this.db.exec("ALTER TABLE positions ADD COLUMN unrealized_pnl_pct REAL DEFAULT 0");
        console.log("[WATCHLIST][migrateSchema] Added unrealized_pnl_pct column to positions");
      }
      if (!positionColumnNames.has('last_updated')) {
        this.db.exec("ALTER TABLE positions ADD COLUMN last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP");
        console.log("[WATCHLIST][migrateSchema] Added last_updated column to positions");
      }
      if (!positionColumnNames.has('strategy_id')) {
        this.db.exec("ALTER TABLE positions ADD COLUMN strategy_id TEXT DEFAULT NULL");
        console.log("[WATCHLIST][migrateSchema] Added strategy_id column to positions");
      }

      // Phase 3C: add beta_top10_pct column to watched_tokens
      const watchedColumns = this.db.prepare("PRAGMA table_info(watched_tokens)").all() as any[];
      const watchedColumnNames = new Set(watchedColumns.map(c => c.name));
      if (!watchedColumnNames.has('beta_top10_pct')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN beta_top10_pct REAL DEFAULT 0");
        console.log("[WATCHLIST][migrateSchema] Added beta_top10_pct column to watched_tokens");
      }
      if (!watchedColumnNames.has('gamma_last_decision')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_decision TEXT");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_decision column");
      }
      if (!watchedColumnNames.has('gamma_last_conviction')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_conviction REAL");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_conviction column");
      }
      if (!watchedColumnNames.has('gamma_last_reasons')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_reasons TEXT");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_reasons column");
      }
      if (!watchedColumnNames.has('gamma_last_pa_json')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_pa_json TEXT");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_pa_json column");
      }
      if (!watchedColumnNames.has('gamma_last_hv')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_hv REAL");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_hv column");
      }
      if (!watchedColumnNames.has('gamma_last_regime')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_regime TEXT");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_regime column");
      }
      if (!watchedColumnNames.has('gamma_last_at')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN gamma_last_at INTEGER");
        console.log("[WATCHLIST][migrateSchema] Added gamma_last_at column");
      }
      if (!watchedColumnNames.has('dex_pair_json')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN dex_pair_json TEXT");
        console.log("[WATCHLIST][migrateSchema] Added dex_pair_json column");
      }
      if (!watchedColumnNames.has('dex_pair_at')) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN dex_pair_at INTEGER");
        console.log("[WATCHLIST][migrateSchema] Added dex_pair_at column");
      }

      // Phase 24I: fee_sol column on trades
      try {
        const tradesColumns = this.db.prepare("PRAGMA table_info(trades)").all() as any[];
        const tradesColumnNames = new Set(tradesColumns.map(c => c.name));
        if (!tradesColumnNames.has('fee_sol')) {
          this.db.exec("ALTER TABLE trades ADD COLUMN fee_sol REAL");
          console.log("[WATCHLIST][migrateSchema] Added fee_sol column to trades");
        }
      } catch (e: any) {
        console.warn(`[WATCHLIST][migrateSchema] fee_sol column migration failed: ${e.message}`);
      }
    } catch (e: any) {
      console.error(`[WATCHLIST][migrateSchema] Migration failed: ${e.message}`);
    }
  }

  private initializeSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS watched_tokens (
        mint_address TEXT PRIMARY KEY,
        symbol TEXT NOT NULL,
        narrative_score REAL DEFAULT 0.5,
        volume_24h REAL,
        status TEXT DEFAULT 'PENDING_ALPHA',
        eval_count INTEGER DEFAULT 0,
        next_eval_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        prune_reason TEXT,
        added_by_agent TEXT,
        added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS watched_traders (
        wallet_address TEXT PRIMARY KEY,
        label TEXT,
        win_rate_7d REAL,
        pnl_7d_usd REAL,
        added_by_agent TEXT,
        added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS positions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        mint_address TEXT NOT NULL,
        symbol TEXT,
        buy_tx_signature TEXT,
        sell_tx_signature TEXT,
        entry_price_usd REAL DEFAULT 0,
        exit_price_usd REAL DEFAULT 0,
        realized_pnl_usd REAL DEFAULT 0,
        amount_sol REAL DEFAULT 0,
        strategy_id TEXT DEFAULT NULL,
        status TEXT DEFAULT 'OPEN',
        peak_price_usd REAL DEFAULT 0,
        entered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        closed_at TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS config_settings (
        key TEXT PRIMARY KEY,
        value TEXT,
        category TEXT,
        description TEXT,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );

      CREATE TABLE IF NOT EXISTS trade_journal (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        position_id INTEGER,
        mint_address TEXT NOT NULL,
        symbol TEXT NOT NULL,
        event_type TEXT NOT NULL,
        price_usd REAL DEFAULT 0,
        amount_sol REAL DEFAULT 0,
        conviction_score REAL DEFAULT 0,
        reason TEXT,
        tx_signature TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // 40A: the candidate's EvaluationPlan is frozen at FEED time (plan_json),
    // so a mid-pipeline recipe edit cannot change the policy a candidate was
    // admitted under. PRAGMA-guarded additive ALTER (38b decisions.ts pattern);
    // NULL = no plan = the committee_v1 fallback posture (locked).
    try {
      const cols = new Set(
        (this.db.prepare("PRAGMA table_info(watched_tokens)").all() as any[]).map(
          (c: any) => c.name
        )
      );
      if (!cols.has("plan_json")) {
        this.db.exec("ALTER TABLE watched_tokens ADD COLUMN plan_json TEXT;");
        console.log("[WATCHLIST][migrateSchema] Added plan_json column to watched_tokens");
      }
    } catch (e: any) {
      console.warn(`[WATCHLIST][migrateSchema] plan_json column migration failed: ${e.message}`);
    }
  }

  // Token Methods
  async getWatchedTokens(): Promise<WatchedToken[]> {
    return this.db
      .prepare("SELECT * FROM watched_tokens ORDER BY narrative_score DESC")
      .all() as WatchedToken[];
  }

  /**
   * Insert a newly discovered token into the watchlist ONLY if not already tracked.
   * This is the unbiased discovery entry point for the Ingestion Manager.
   */
  async addDiscoveredToken(mintAddress: string, symbol: string, volume24h: number, source?: string): Promise<boolean> {
    try {
      const existing = this.db
        .prepare("SELECT mint_address FROM watched_tokens WHERE mint_address = ?")
        .get(mintAddress);

      if (existing) {
        // Already tracked - just update volume but preserve all state
        this.db
          .prepare("UPDATE watched_tokens SET volume_24h = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?")
          .run(volume24h, mintAddress);
        return false;
      }

      const addedBy = source || "ingestion_manager";
      // 40A (locked "one entry door"): new entries land in PENDING_EVAL —
      // plan-driven, beta-first. Legacy PENDING_ALPHA rows keep moving
      // through the queue selectors, which accept both vocabularies.
      this.db
        .prepare(
          "INSERT INTO watched_tokens (mint_address, symbol, narrative_score, volume_24h, status, added_by_agent) VALUES (?, ?, 0.5, ?, 'PENDING_EVAL', ?)"
        )
        .run(mintAddress, symbol, volume24h, addedBy);

      logger.info("WATCHLIST", "addDiscoveredToken", "New token discovered", { mint: mintAddress, symbol, volume24h, addedBy });
      return true;
    } catch (e) {
      logger.error("WATCHLIST", "addDiscoveredToken", "Failed to add token", { mint: mintAddress, error: e.message });
      return false;
    }
  }

  /**
   * 40A: freeze the matched recipe's EvaluationPlan onto a candidate at feed
   * time (called by the mig_edge watcher after a passing recipe match).
   * NULL plan = committee_v1 fallback posture (locked).
   */
  async setCandidatePlan(mintAddress: string, plan: any): Promise<void> {
    this.db
      .prepare("UPDATE watched_tokens SET plan_json = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?")
      .run(plan ? JSON.stringify(plan) : null, mintAddress);
  }

  /**
   * Get tokens ready for Alpha narrative evaluation.
   * 40A: alpha is an OPTIONAL recipe ingredient — rows whose frozen plan
   * excludes alpha are skipped here (gamma renormalizes weights and skips
   * the organicity veto for them). PENDING_EVAL is the new entry state;
   * PENDING_ALPHA stays accepted for legacy rows; DEFERRED honors Alpha's
   * own future eval times. datetime() compares ISO vs SQLite timestamps.
   */
  async getTokensForAlphaEvaluation(): Promise<WatchedToken[]> {
    // BETA_PASSED joins the status set for the beta-FIRST order: a plan with
    // alpha ON must still score a row after beta ran (it sat at BETA_PASSED
    // with alpha_decision NULL). Scored rows drain via the alpha_decision
    // constraint; DEFERRED re-scores each cycle (pre-40a re-eval loop kept).
    return this.db
      .prepare(`SELECT * FROM watched_tokens WHERE status IN ('PENDING_EVAL', 'PENDING_ALPHA', 'DEFERRED', 'BETA_PASSED')
        AND (plan_json IS NULL OR COALESCE(json_extract(plan_json, '$.alpha'), 1) = 1)
        AND (alpha_decision IS NULL OR status IN ('PENDING_ALPHA', 'DEFERRED'))
        AND datetime(next_eval_at) <= datetime('now')`)
      .all() as WatchedToken[];
  }

  /**
   * Update a token's Alpha narrative evaluation verdict.
   */
  async updateTokenAlphaVerdict(
    mintAddress: string,
    verdict: {
      decision: string;
      confidenceRatio: number;
      narrativeScore: number;
      organicityScore: number;
      narrativeCategory: string;
      reasoning: string;
      used_fallback: boolean;
    }
  ): Promise<void> {
    // PASS and DISSENT both proceed to Beta; only FAIL blocks it
    const status = (verdict.decision === 'PASS' || verdict.decision === 'DISSENT') ? 'ALPHA_PASSED' : 'ALPHA_FAILED';

    const stmt = this.db.prepare(
      "UPDATE watched_tokens SET status = ?, narrative_score = ?, alpha_decision = ?, alpha_confidence = ?, alpha_narrative_score = ?, alpha_organicity_score = ?, alpha_category = ?, alpha_reasoning = ?, alpha_used_fallback = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?"
    );
    stmt.run(
      status,
      verdict.narrativeScore,
      verdict.decision,
      verdict.confidenceRatio,
      verdict.narrativeScore,
      verdict.organicityScore,
      verdict.narrativeCategory,
      verdict.reasoning,
      verdict.used_fallback ? 1 : 0,
      mintAddress
    );

    logger.info("WATCHLIST", "updateTokenAlphaVerdict", "Alpha verdict stored", {
      mint: mintAddress,
      decision: verdict.decision,
      confidence: verdict.confidenceRatio,
      narrative: verdict.narrativeScore,
      organicity: verdict.organicityScore,
      category: verdict.narrativeCategory,
      reasoning: verdict.reasoning
    });
  }

  /**
   * 40A (locked pipeline order: gates -> beta -> alpha -> gamma): Beta runs
   * FIRST on pending candidates. Rows whose frozen plan disables beta skip
   * forensics (honeypot risk knowingly accepted by the author). Alpha-
   * passed rows still drain here so the legacy vocabulary finishes moving.
   */
  async getTokensForBetaEvaluation(): Promise<WatchedToken[]> {
    // beta_decision IS NULL preserves the once-per-row forensics budget (a
    // DEFERRED re-entry rescores alpha, not beta). ALPHA_FAILED joins the
    // status set: alpha FAIL is a SCORE, not a gate (gamma sole arbiter) —
    // pre-40a, an alpha that landed before beta on the same tick blocked
    // forensics entirely; 40a's order-independent pipeline must not race.
    return this.db
      .prepare(`SELECT * FROM watched_tokens WHERE status IN ('PENDING_EVAL', 'ALPHA_PASSED', 'ALPHA_FAILED', 'DEFERRED')
        AND (plan_json IS NULL OR COALESCE(json_extract(plan_json, '$.beta'), 1) = 1)
        AND beta_decision IS NULL
        AND datetime(next_eval_at) <= datetime('now')`)
      .all() as WatchedToken[];
  }

    /**
   * Get candidate tokens that have completed both Alpha and Beta evaluations,
   * regardless of binary status, for Gamma committee consensus synthesis.
   */
  async getTokensForGammaConsensus(): Promise<WatchedToken[]> {
    // 40A: each stage is done when its ingredient produced a verdict OR the
    // recipe's frozen plan excludes it (alpha-conditional, beta-conditional).
    // A beta verdict, when present, must be PASS/DISSENT — BETA_FAILED rows
    // stay terminal (the beta ingredient's own hard vetoes). ALPHA_FAILED is
    // no longer terminal: alpha is a score, not a gate — gamma is the sole
    // arbiter (locked), and renormalization handles the weak/absent side.
    return this.db
      .prepare(`
        SELECT * FROM watched_tokens
        WHERE (COALESCE(json_extract(plan_json, '$.beta'), 1) = 0 OR beta_decision IN ('PASS', 'DISSENT'))
          AND (COALESCE(json_extract(plan_json, '$.alpha'), 1) = 0 OR alpha_decision IS NOT NULL)
          AND (
            -- ALPHA_FAILED joins the eligible statuses: alpha is a SCORE, not
            -- a gate (gamma sole arbiter). DEFERRED joins too: when the plan
            -- excludes the scorers, no other queue drains the retry — the
            -- B/A clauses above still gate each stage, so a legacy DEFERRED
            -- row (alpha pending) stays out until alpha scores it.
            status IN ('BETA_PASSED', 'ALPHA_PASSED', 'PENDING_EVAL', 'ALPHA_FAILED', 'DEFERRED')
          )
          AND datetime(next_eval_at) <= datetime('now')
      `)
      .all() as WatchedToken[];
  }


  /**
   * Get tokens that have passed both Alpha narrative and Beta contract evaluation.
   * These are the only tokens eligible for trading by Gamma.
   */
  async getTokensForTrading(): Promise<WatchedToken[]> {
    return this.db
      .prepare("SELECT * FROM watched_tokens WHERE status = 'BETA_PASSED'")
      .all() as WatchedToken[];
  }

  /**
   * Update a token's status in the state machine.
   */
  /**
   * Store Beta contract forensics verdict for a token.
   */
  async updateTokenBetaVerdict(mintAddress: string, verdict: BetaVerdict): Promise<void> {
    const status = (verdict.decision === 'PASS' || verdict.decision === 'DISSENT') ? 'BETA_PASSED' : 'BETA_FAILED';

    const stmt = this.db.prepare(
      "UPDATE watched_tokens SET status = ?, beta_decision = ?, beta_confidence = ?, beta_security_score = ?, beta_mint_disabled = ?, beta_freeze_disabled = ?, beta_reasons = ?, beta_top10_pct = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?"
    );
    stmt.run(
      status,
      verdict.decision,
      verdict.confidenceRatio,
      verdict.securityScore,
      verdict.isMintDisabled ? 1 : 0,
      verdict.isFreezeDisabled ? 1 : 0,
      verdict.reasons.join("; "),
      verdict.top10ConcentrationPct,
      mintAddress
    );

    logger.info("WATCHLIST", "updateTokenBetaVerdict", "Beta verdict stored", {
      mint: mintAddress,
      decision: verdict.decision,
      confidence: verdict.confidenceRatio,
      securityScore: verdict.securityScore,
      mintDisabled: verdict.isMintDisabled,
      freezeDisabled: verdict.isFreezeDisabled,
      top10ConcentrationPct: verdict.top10ConcentrationPct,
      reasons: verdict.reasons.join("; ")
    });
  }

  async updateTokenStatus(mintAddress: string, status: string, score?: number, pruneReason?: string): Promise<void> {
    const stmt = this.db.prepare(
      "UPDATE watched_tokens SET status = ?, narrative_score = COALESCE(?, narrative_score), prune_reason = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?"
    );
    stmt.run(status, score, pruneReason, mintAddress);

    logger.info("WATCHLIST", "updateTokenStatus", "Token status updated", { mint: mintAddress, status, score, pruneReason });
  }

  /**
   * Defer a token for re-evaluation after a delay.
   * This allows Alpha to intentionally set future evaluation times.
   */
  async deferToken(mintAddress: string, delayMinutes: number): Promise<void> {
    const nextEval = new Date(Date.now() + delayMinutes * 60 * 1000).toISOString();
    const stmt = this.db.prepare(
      "UPDATE watched_tokens SET status = 'DEFERRED', eval_count = eval_count + 1, next_eval_at = ? WHERE mint_address = ?"
    );
    stmt.run(nextEval, mintAddress);

    logger.info("WATCHLIST", "deferToken", "Token deferred", { mint: mintAddress, delayMinutes, nextEval });
  }

  /**
   * Phase 2A: append-only trades journal row. Used for dry-run PAPER entries and
   * live FILLED/FAILED entries with tx sigs.
   */
  async logTradeRow(trade: {
    clientOrderId: string;
    mint: string;
    symbol: string;
    side: "BUY" | "SELL";
    mode: "DRY_RUN" | "LIVE";
    qtyRaw?: string;
    solIn?: number;
    solOut?: number;
    feeSol?: number;
    pxQuote?: number;
    pxMark?: number;
    txSig?: string;
    status: "QUOTED" | "FILLED" | "FAILED" | "PAPER" | "CLOSED_EXTERNALLY";
    reason?: string;
  }): Promise<number> {
    try {
      const stmt = this.db.prepare(`
        INSERT INTO trades
          (client_order_id, mint, symbol, side, mode, qty_raw, sol_in, sol_out,
           fee_sol, px_quote, px_mark, tx_sig, status, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        trade.clientOrderId,
        trade.mint,
        trade.symbol,
        trade.side,
        trade.mode,
        trade.qtyRaw ?? null,
        trade.solIn ?? null,
        trade.solOut ?? null,
        trade.feeSol ?? null,
        trade.pxQuote ?? null,
        trade.pxMark ?? null,
        trade.txSig ?? null,
        trade.status,
        trade.reason ?? null,
        Date.now()
      );

      // Phase 2C: notify moved to TradeExecutionService to break circular import.
      // WatchlistService no longer imports TelegramAdminBot.

      return result.lastInsertRowid as number;
    } catch (e: any) {
      logger.error("WATCHLIST", "logTradeRow", "Failed to write trade row", {
        clientOrderId: trade.clientOrderId,
        status: trade.status,
        error: e.message,
      });
      return -1;
    }
  }

  /**
   * Phase 2A: helper for later Telegram admin use.
   */
  listRecentTrades(limit = 20): any[] {
    return this.db
      .prepare("SELECT * FROM trades ORDER BY created_at DESC LIMIT ?")
      .all(limit);
  }

  /**
   * Phase 32E: most recent trade (any side) for a mint, or null.
   */
  getMostRecentTradeForMint(mint: string): any | null {
    const row = this.db
      .prepare("SELECT created_at FROM trades WHERE mint = ? ORDER BY created_at DESC LIMIT 1")
      .get(mint);
    return row ?? null;
  }

  /**
   * Phase 2C: filtered blotter query.
   */
  /**
   * Phase 11A: Save last Gamma consensus snapshot for a token.
   */
  async saveGammaSnapshot(
    mint: string,
    decision: string,
    conviction: number,
    reasons: string[],
    pa: object | null,
    hv: number | null,
    regime: string | null
  ): Promise<void> {
    try {
      const stmt = this.db.prepare(`
        UPDATE watched_tokens SET
          gamma_last_decision = ?,
          gamma_last_conviction = ?,
          gamma_last_reasons = ?,
          gamma_last_pa_json = ?,
          gamma_last_hv = ?,
          gamma_last_regime = ?,
          gamma_last_at = ?
        WHERE mint_address = ?
      `);
      stmt.run(
        decision,
        conviction,
        reasons.join("; "),
        pa ? JSON.stringify(pa) : null,
        hv,
        regime,
        Date.now(),
        mint
      );
    } catch (e: any) {
      logger.error("WATCHLIST", "saveGammaSnapshot", "Failed to save gamma snapshot", {
        mint,
        error: e.message,
      });
    }
  }

  /**
   * Phase 11A: Get last Gamma consensus snapshot for a token.
   */
  getGammaSnapshot(mint: string): any | null {
    try {
      const row = this.db
        .prepare(`
          SELECT symbol,
            gamma_last_decision AS decision,
            gamma_last_conviction AS conviction,
            gamma_last_reasons AS reasons,
            gamma_last_pa_json AS pa_json,
            gamma_last_hv AS hv,
            gamma_last_regime AS regime,
            gamma_last_at AS at
          FROM watched_tokens
          WHERE mint_address = ?
        `)
        .get(mint);
      if (!row) return null;
      let pa = null;
      if (row.pa_json) {
        try {
          pa = JSON.parse(row.pa_json);
        } catch (e) {
          // bad JSON, treat as null
        }
      }
      return {
        symbol: row.symbol,
        decision: row.decision,
        conviction: row.conviction,
        reasons: row.reasons,
        pa,
        hv: row.hv,
        regime: row.regime,
        at: row.at,
      };
    } catch (e: any) {
      logger.error("WATCHLIST", "getGammaSnapshot", "Failed to get gamma snapshot", {
        mint,
        error: e.message,
      });
      return null;
    }
  }

  /**
   * Phase 11A3: Save slim Dex pair JSON for a mint (PA cache).
   * Only stores fields needed for PA mapping, not the full Dex dump.
   */
  saveDexPair(mint: string, pair: any): void {
    try {
      // Slim: only PA-relevant fields
      const slim = {
        chainId: pair.chainId,
        dexId: pair.dexId,
        pairAddress: pair.pairAddress,
        priceUsd: pair.priceUsd,
        txns: { m5: pair.txns?.m5 },
        volume: { m5: pair.volume?.m5 },
        priceChange: {
          m5: pair.priceChange?.m5,
          h1: pair.priceChange?.h1,
          h6: pair.priceChange?.h6,
          h24: pair.priceChange?.h24,
        },
        pairCreatedAt: pair.pairCreatedAt,
        liquidity: { usd: pair.liquidity?.usd },
        baseToken: { symbol: pair.baseToken?.symbol, address: pair.baseToken?.address },
      };
      const stmt = this.db.prepare(
        "UPDATE watched_tokens SET dex_pair_json = ?, dex_pair_at = ? WHERE mint_address = ?"
      );
      stmt.run(JSON.stringify(slim), Date.now(), mint);
    } catch (e: any) {
      logger.debug("WATCHLIST", "saveDexPair", "Failed to save dex pair", {
        mint,
        error: e.message,
      });
    }
  }

  /**
   * Phase 11A3: Get stored Dex pair for a mint (PA cache).
   */
  getDexPair(mint: string): { pair: any; at: number } | null {
    try {
      const row = this.db
        .prepare(
          "SELECT dex_pair_json, dex_pair_at FROM watched_tokens WHERE mint_address = ?"
        )
        .get(mint);
      if (!row || !row.dex_pair_json) return null;
      return {
        pair: JSON.parse(row.dex_pair_json),
        at: row.dex_pair_at,
      };
    } catch (e: any) {
      logger.debug("WATCHLIST", "getDexPair", "Failed to get dex pair", {
        mint,
        error: e.message,
      });
      return null;
    }
  }

  /**
   * Phase 18B: Get the source (added_by_agent) for a mint from the watchlist.
   * Used by PositionManager to determine per-source exit clock overrides.
   */
  getAddedByAgent(mint: string): string | null {
    try {
      const row = this.db
        .prepare(
          "SELECT added_by_agent FROM watched_tokens WHERE mint_address = ?"
        )
        .get(mint);
      return row ? row.added_by_agent : null;
    } catch (e: any) {
      logger.debug("WATCHLIST", "getAddedByAgent", "Failed to get added_by_agent", {
        mint,
        error: e.message,
      });
      return null;
    }
  }

  /**
   * Phase 11A: List recent gamma snapshots for /gamma command.
   */
  listGammaSnapshots(limit = 8): any[] {
    try {
      const rows = this.db
        .prepare(`
          SELECT symbol, mint_address,
            gamma_last_decision AS decision,
            gamma_last_conviction AS conviction,
            gamma_last_pa_json AS pa_json,
            gamma_last_hv AS hv,
            gamma_last_regime AS regime,
            gamma_last_at AS at
          FROM watched_tokens
          WHERE gamma_last_at IS NOT NULL
          ORDER BY gamma_last_at DESC
          LIMIT ?
        `)
        .all(limit);
      // Parse pa_json for each row
      return rows.map(row => {
        let pa = null;
        if (row.pa_json) {
          try {
            pa = JSON.parse(row.pa_json);
          } catch (e) {
            // bad JSON, treat as null
          }
        }
        return {
          ...row,
          pa,
        };
      });
    } catch (e: any) {
      logger.error("WATCHLIST", "listGammaSnapshots", "Failed to list gamma snapshots", {
        error: e.message,
      });
      return [];
    }
  }

  listTrades(opts?: { mint?: string; side?: string; mode?: string; status?: string; limit?: number }): any[] {
    let sql = "SELECT * FROM trades WHERE 1=1";
    const params: any[] = [];
    if (opts?.mint) { sql += " AND mint = ?"; params.push(opts.mint); }
    if (opts?.side) { sql += " AND side = ?"; params.push(opts.side); }
    if (opts?.mode) { sql += " AND mode = ?"; params.push(opts.mode); }
    if (opts?.status) { sql += " AND status = ?"; params.push(opts.status); }
    sql += " ORDER BY created_at DESC LIMIT ?";
    params.push(opts?.limit ?? 10);
    return this.db.prepare(sql).all(...params);
  }

  /**
   * Phase 2C: status histogram for blotter.
   */
  countTradesByStatus(): { PAPER: number; FILLED: number; FAILED: number; QUOTED: number } {
    const rows = this.db.prepare("SELECT status, COUNT(*) as cnt FROM trades GROUP BY status").all();
    const out = { PAPER: 0, FILLED: 0, FAILED: 0, QUOTED: 0 };
    for (const r of rows) {
      if (r.status in out) out[r.status] = r.cnt;
    }
    return out;
  }

  /**
   * Phase 2C: total SOL across OPEN positions.
   */
  openExposureSol(): number {
    const row = this.db.prepare("SELECT COALESCE(SUM(amount_sol),0) as total FROM positions WHERE status='OPEN'").get();
    return row.total;
  }

  /**
   * Log an audit event to the trade journal
   */
  async logTradeJournal(entry: JournalEntry): Promise<void> {
    try {
      this.db
        .prepare(
          "INSERT INTO trade_journal (position_id, mint_address, symbol, event_type, price_usd, amount_sol, conviction_score, reason, tx_signature) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
        )
        .run(
          entry.position_id || null,
          entry.mint_address,
          entry.symbol,
          entry.event_type,
          entry.price_usd || 0,
          entry.amount_sol || 0,
          entry.conviction_score || 0,
          entry.reason || "",
          entry.tx_signature || ""
        );
    } catch (e: any) {
      logger.error("WATCHLIST", "logTradeJournal", "Failed to write journal entry", { error: e.message });
    }
  }

  /**
   * Complete view of all trade states, open positions, candidate pipeline, and journal audit history.
   */
  async getCompleteTradeState(): Promise<any> {
    const openPositions = this.db.prepare("SELECT * FROM positions WHERE status = 'OPEN'").all();
    const closedPositions = this.db.prepare("SELECT * FROM positions WHERE status = 'CLOSED' ORDER BY closed_at DESC LIMIT 20").all();
    const recentJournal = this.db.prepare("SELECT * FROM trade_journal ORDER BY created_at DESC LIMIT 50").all();
    // 40A: PENDING_EVAL joins — post-40a rows enter at the new door and
    // would otherwise be invisible to the complete-trade-state view.
    const pendingCandidates = this.db.prepare("SELECT * FROM watched_tokens WHERE status IN ('PENDING_ALPHA', 'PENDING_EVAL', 'ALPHA_PASSED', 'BETA_PASSED', 'DEFERRED')").all();

    return {
      activePositionsCount: openPositions.length,
      openPositions,
      closedPositions,
      pendingCandidatesCount: pendingCandidates.length,
      pendingCandidates,
      journalAuditTrail: recentJournal,
    };
  }

  async addToken(token: WatchedTokenInput): Promise<boolean> {
    const count = this.db
      .prepare("SELECT COUNT(*) as count FROM watched_tokens")
      .get() as { count: number };

    if (count.count >= this.maxTokens) {
      this.pruneLowestToken();
    }

    try {
      this.db
        .prepare(
          "INSERT INTO watched_tokens (mint_address, symbol, narrative_score, volume_24h, added_by_agent, added_at, last_updated) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        .run(
          token.mint_address,
          token.symbol,
          token.narrative_score,
          token.volume_24h,
          token.added_by_agent
        );
      return true;
    } catch (e) {
      logger.error("WATCHLIST", "WatchlistService", "Failed to add token", { mint: token.mint_address, error: e.message });
      return false;
    }
  }

  async updateTokenScore(mint: string, score: number): Promise<void> {
    this.db
      .prepare(
        "UPDATE watched_tokens SET narrative_score = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?"
      )
      .run(score, mint);
  }

  async removeToken(mint: string): Promise<void> {
    this.db
      .prepare("DELETE FROM watched_tokens WHERE mint_address = ?")
      .run(mint);
  }

  private pruneLowestToken() {
    const lowest = this.db
      .prepare(
        "SELECT mint_address FROM watched_tokens ORDER BY narrative_score ASC, added_at ASC LIMIT 1"
      )
      .get();

    if (lowest) {
      logger.info("WATCHLIST", "WatchlistService", "Pruning lowest-scoring token", { mint: lowest.mint_address });
      this.db
        .prepare("DELETE FROM watched_tokens WHERE mint_address = ?")
        .run(lowest.mint_address);
    }
  }

  // Trader Methods
  async getWatchedTraders(): Promise<WatchedTrader[]> {
    return this.db
      .prepare("SELECT * FROM watched_traders ORDER BY win_rate_7d DESC")
      .all() as WatchedTrader[];
  }

  async addTrader(trader: WatchedTraderInput): Promise<boolean> {
    const count = this.db
      .prepare("SELECT COUNT(*) as count FROM watched_traders")
      .get() as { count: number };

    if (count.count >= this.maxTraders) {
      this.pruneLowestTrader();
    }

    try {
      this.db
        .prepare(
          "INSERT INTO watched_traders (wallet_address, label, win_rate_7d, pnl_7d_usd, added_by_agent, added_at, last_updated) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)"
        )
        .run(
          trader.wallet_address,
          trader.label,
          trader.win_rate_7d,
          trader.pnl_7d_usd,
          trader.added_by_agent
        );
      return true;
    } catch (e) {
      logger.error("WATCHLIST", "WatchlistService", "Failed to add trader", { wallet: trader.wallet_address, error: e.message });
      return false;
    }
  }

  async removeTrader(wallet: string): Promise<void> {
    this.db
      .prepare("DELETE FROM watched_traders WHERE wallet_address = ?")
      .run(wallet);
  }

  private pruneLowestTrader() {
    const lowest = this.db
      .prepare(
        "SELECT wallet_address FROM watched_traders ORDER BY win_rate_7d ASC, pnl_7d_usd ASC, added_at ASC LIMIT 1"
      )
      .get();

    if (lowest) {
      logger.info("WATCHLIST", "WatchlistService", "Pruning lowest-performing trader", { wallet: lowest.wallet_address });
      this.db
        .prepare("DELETE FROM watched_traders WHERE wallet_address = ?")
        .run(lowest.wallet_address);
    }
  }

  // Position Methods
  // Phase 2A: risk.ts calls getActivePositions(); provide as alias for getOpenPositions().
  async getActivePositions(isDryRun?: boolean): Promise<any[]> {
    return this.getOpenPositions(isDryRun);
  }

  getActivePositionsCount(isDryRun?: boolean): number {
    if (isDryRun === true) {
      const row = this.db
        .prepare("SELECT COUNT(*) as count FROM positions WHERE status = 'OPEN' AND buy_tx_signature LIKE 'DRY_RUN_BUY_%'")
        .get();
      return row.count;
    }
    if (isDryRun === false) {
      const row = this.db
        .prepare("SELECT COUNT(*) as count FROM positions WHERE status = 'OPEN' AND buy_tx_signature NOT LIKE 'DRY_RUN_%'")
        .get();
      return row.count;
    }
    // All open positions when mode is omitted
    const row = this.db
      .prepare("SELECT COUNT(*) as count FROM positions WHERE status = 'OPEN'")
      .get();
    return row.count;
  }

  async getOpenPositions(isDryRun?: boolean): Promise<any[]> {
    if (isDryRun === true) {
      // Only return dry run positions (tx signatures start with DRY_RUN_BUY_)
      return this.db
        .prepare("SELECT * FROM positions WHERE status = 'OPEN' AND buy_tx_signature LIKE 'DRY_RUN_BUY_%'")
        .all();
    }
    if (isDryRun === false) {
      // Only return live positions (tx signatures do NOT start with DRY_RUN_)
      return this.db
        .prepare("SELECT * FROM positions WHERE status = 'OPEN' AND buy_tx_signature NOT LIKE 'DRY_RUN_%'")
        .all();
    }
    // Return all open positions
    return this.db
      .prepare("SELECT * FROM positions WHERE status = 'OPEN'")
      .all();
  }

  async addPosition(mintAddress: string, symbol: string, buyTxSignature: string, entryPriceUsd: number, amountSol: number, strategyId?: string) {
    this.db
      .prepare(
        "INSERT INTO positions (mint_address, symbol, buy_tx_signature, entry_price_usd, amount_sol, strategy_id, status, entered_at) VALUES (?, ?, ?, ?, ?, ?, 'OPEN', CURRENT_TIMESTAMP)"
      )
      .run(mintAddress, symbol, buyTxSignature, entryPriceUsd, amountSol, strategyId);
  }

  async updatePositionStatus(mintAddress: string, status: string, exitPriceUsd?: number, realizedPnl?: number, sellTxSignature?: string) {
    this.db
      .prepare(
        "UPDATE positions SET status = ?, exit_price_usd = COALESCE(?, exit_price_usd), realized_pnl_usd = COALESCE(?, realized_pnl_usd), sell_tx_signature = COALESCE(?, sell_tx_signature), closed_at = ? WHERE mint_address = ? AND status = 'OPEN'"
      )
      .run(status, exitPriceUsd, realizedPnl, sellTxSignature, new Date().toISOString(), mintAddress);
  }

  async closePosition(mintAddress: string, sellTxSignature: string) {
    await this.updatePositionStatus(mintAddress, "CLOSED", undefined, undefined, sellTxSignature);
  }

  async updatePeakPrice(mintAddress: string, peakPriceUsd: number) {
    this.db
      .prepare("UPDATE positions SET peak_price_usd = ? WHERE mint_address = ?")
      .run(peakPriceUsd, mintAddress);
  }

  async updatePositionPrice(
    mintAddress: string,
    currentPriceUsd: number,
    unrealizedPnlUsd: number,
    unrealizedPnlPct: number
  ) {
    this.db
      .prepare(
        "UPDATE positions SET current_price_usd = ?, unrealized_pnl_usd = ?, unrealized_pnl_pct = ?, last_updated = CURRENT_TIMESTAMP WHERE mint_address = ?"
      )
      .run(currentPriceUsd, unrealizedPnlUsd, unrealizedPnlPct, mintAddress);
  }

  async removePosition(mintAddress: string) {
    this.db
      .prepare("DELETE FROM positions WHERE mint_address = ?")
      .run(mintAddress);
  }

  async hasPosition(mintAddress: string, isDryRun?: boolean): Promise<boolean> {
    if (isDryRun === true) {
      const result = this.db
        .prepare("SELECT COUNT(*) as count FROM positions WHERE mint_address = ? AND status = 'OPEN' AND buy_tx_signature LIKE 'DRY_RUN_BUY_%'")
        .get(mintAddress);
      return result.count > 0;
    }
    if (isDryRun === false) {
      const result = this.db
        .prepare("SELECT COUNT(*) as count FROM positions WHERE mint_address = ? AND status = 'OPEN' AND buy_tx_signature NOT LIKE 'DRY_RUN_%'")
        .get(mintAddress);
      return result.count > 0;
    }
    // Any open row when mode is omitted
    const result = this.db
      .prepare("SELECT COUNT(*) as count FROM positions WHERE mint_address = ? AND status = 'OPEN'")
      .get(mintAddress);
    return result.count > 0;
  }

  /**
   * Generates comprehensive metrics for Telegram Admin Dashboard
   */
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    // 39d-1: metrics follow the persisted cache (single source).
    const openPositions = await this.getOpenPositions(configService.getBoolean("DRY_RUN_MODE"));
    const recentJournal = this.db.prepare("SELECT * FROM trade_journal ORDER BY created_at DESC LIMIT 5").all() as any[];

    // Pipeline counts
    const counts = this.db.prepare(`
      SELECT status, COUNT(*) as count
      FROM watched_tokens
      GROUP BY status
    `).all() as { status: string; count: number }[];

    const countMap: Record<string, number> = {};
    counts.forEach(c => countMap[c.status] = c.count);

    // Calculate Realized Stats from book trips (not positions table)
    let totalRealizedPnlSol = 0;
    let winningTrips = 0;
    let totalTrips = 0;
    try {
      const book = aggregateBook(null);
      totalTrips = book.trips.length;
      for (const trip of book.trips) {
        totalRealizedPnlSol += trip.net_sol;
        if (trip.pnl_sol > 0) winningTrips++;
      }
    } catch (e) {
      logger.warn("WATCHLIST", "getDashboardMetrics", "aggregateBook failed, defaulting to zero realized");
    }
    const winRatePct = totalTrips > 0 ? (winningTrips / totalTrips) * 100 : 0;

    // Calculate Active Positions & Live Unrealized PnL
    let totalSolDeployed = 0;
    let totalUnrealizedPnlUsd = 0;
    const positionMetrics: PositionMetric[] = [];

    for (const pos of openPositions) {
      totalSolDeployed += pos.amount_sol || 0;

      // Phase 18C: resolve source for this position
      let source: string | null = null;
      if (pos.added_by_agent) {
        source = pos.added_by_agent;
      } else {
        try {
          const wrow = this.db
            .prepare("SELECT added_by_agent FROM watched_tokens WHERE mint_address = ?")
            .get(pos.mint_address);
          if (wrow) source = wrow.added_by_agent;
        } catch (_) {
          // ignore lookup failure
        }
      }

      // Use cached current price from position updates
      let currentPrice = pos.current_price_usd || pos.entry_price_usd || 0;

      const entryPrice = pos.entry_price_usd || currentPrice;
      const peakPrice = Math.max(pos.peak_price_usd || entryPrice, currentPrice);

      const pnlPct = entryPrice > 0 ? ((currentPrice - entryPrice) / entryPrice) * 100 : 0;
      const pnlSol = entryPrice > 0 ? pos.amount_sol * ((currentPrice - entryPrice) / entryPrice) : 0;
      totalUnrealizedPnlUsd += pnlSol;

      const dropFromPeakPct = peakPrice > 0 ? ((peakPrice - currentPrice) / peakPrice) * 100 : 0;

      // Determine Dynamic Trailing Stop Level & Active Tier
      let stopPriceUsd = entryPrice * 0.88; // Hard -12% Stop
      let trailingTier = "HARD_STOP (-12%)";

      if (pnlPct >= 100) {
        stopPriceUsd = peakPrice * 0.90; // Dynamic -10% from peak
        trailingTier = "TIER_3 (+100% / Trail -10%)";
      } else if (pnlPct >= 50) {
        stopPriceUsd = peakPrice * 0.85; // Dynamic -15% from peak
        trailingTier = "TIER_2 (+50% / Trail -15%)";
      } else if (pnlPct >= 25) {
        stopPriceUsd = entryPrice * 1.02; // Breakeven +2%
        trailingTier = "TIER_1 (Breakeven +2%)";
      }

      positionMetrics.push({
        id: pos.id,
        mint_address: pos.mint_address,
        symbol: pos.symbol,
        amount_sol: pos.amount_sol,
        entry_price_usd: entryPrice,
        peak_price_usd: peakPrice,
        current_price_usd: currentPrice,
        unrealized_pnl_sol: pnlSol,
        unrealized_pnl_pct: pnlPct,
        drop_from_peak_pct: dropFromPeakPct,
        trailing_stop_level_usd: stopPriceUsd,
        trailing_tier: trailingTier,
        entered_at: pos.entered_at,
        buy_tx_signature: pos.buy_tx_signature || "N/A",
        source: source,
      });
    }

    const maxPositions = configService.getNumber("MAX_CONCURRENT_POSITIONS");

    return {
      portfolio: {
        active_positions_count: openPositions.length,
        max_positions: maxPositions,
        total_sol_deployed: parseFloat(totalSolDeployed.toFixed(3)),
        unrealized_pnl_sol: parseFloat(totalUnrealizedPnlUsd.toFixed(4)),
        realized_pnl_usd: parseFloat(totalRealizedPnlSol.toFixed(4)),
        win_rate_pct: parseFloat(winRatePct.toFixed(1)),
        total_trades_closed: totalTrips,
      },
      positions: positionMetrics,
      pipeline: {
        // 40A: pending_eval is the plan-driven entry queue (beta-first);
        // pending_alpha drains as legacy rows finish (kept honest, not zeroed).
        pending_eval: countMap["PENDING_EVAL"] || 0,
        pending_alpha: countMap["PENDING_ALPHA"] || 0,
        alpha_passed: countMap["ALPHA_PASSED"] || 0,
        beta_passed: countMap["BETA_PASSED"] || 0,
        evaluating: countMap["GAMMA_EVALUATING"] || 0,
      },
      recent_journal: recentJournal,
    };
  }

  getDb(): Database.Database {
    return this.db;
  }

  close() {
    this.db.close();
  }
}

export const watchlistService = new WatchlistService();

export default watchlistService;
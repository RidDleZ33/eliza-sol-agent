// Market recorder schema — v1
// Matches RECORDER_SCHEMA.md exactly. Do not deviate.
// Append-only. Two clocks. Full raw payload. No UPDATEs.

export const SCHEMA_VERSION = 1;

export function createSchema(db: any): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_meta (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS ingest_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      started_at TEXT NOT NULL,
      started_at_ms INTEGER NOT NULL,
      hostname TEXT,
      git_sha TEXT,
      schema_version INTEGER NOT NULL,
      config_json TEXT,
      stopped_at TEXT
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS market_ticks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingest_run_id INTEGER NOT NULL,
      schema_version INTEGER NOT NULL,
      observed_at TEXT NOT NULL,
      observed_at_ms INTEGER NOT NULL,
      source TEXT NOT NULL,
      source_endpoint TEXT,
      chain_id TEXT NOT NULL DEFAULT 'solana',
      mint TEXT NOT NULL,
      quote_mint TEXT,
      pair_address TEXT NOT NULL,
      dex_id TEXT,
      symbol TEXT,
      name TEXT,
      price_usd REAL,
      price_native REAL,
      liq_usd REAL,
      liq_base REAL,
      liq_quote REAL,
      fdv_usd REAL,
      mcap_usd REAL,
      vol_5m_usd REAL,
      vol_1h_usd REAL,
      vol_6h_usd REAL,
      vol_24h_usd REAL,
      tx_5m_buys INTEGER,
      tx_5m_sells INTEGER,
      tx_1h_buys INTEGER,
      tx_1h_sells INTEGER,
      tx_24h_buys INTEGER,
      tx_24h_sells INTEGER,
      change_5m_pct REAL,
      change_1h_pct REAL,
      change_6h_pct REAL,
      change_24h_pct REAL,
      pair_created_at TEXT,
      pair_created_at_ms INTEGER,
      boost_active INTEGER DEFAULT 0,
      has_socials INTEGER DEFAULT 0,
      socials_json TEXT,
      sol_usd REAL,
      universe_hint TEXT,
      raw_json TEXT,
      raw_sha256 TEXT,
      FOREIGN KEY (ingest_run_id) REFERENCES ingest_runs(id)
    );
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_ticks_obs ON market_ticks(observed_at_ms);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ticks_mint_obs ON market_ticks(mint, observed_at_ms);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ticks_pair_obs ON market_ticks(pair_address, observed_at_ms);`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_ticks_source_obs ON market_ticks(source, observed_at_ms);`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS discovery_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingest_run_id INTEGER NOT NULL,
      schema_version INTEGER NOT NULL,
      observed_at TEXT NOT NULL,
      observed_at_ms INTEGER NOT NULL,
      event_type TEXT NOT NULL,
      source TEXT,
      mint TEXT NOT NULL,
      quote_mint TEXT,
      pair_address TEXT,
      dex_id TEXT,
      pair_created_at_ms INTEGER,
      extra_json TEXT,
      tick_id INTEGER,
      FOREIGN KEY (ingest_run_id) REFERENCES ingest_runs(id),
      FOREIGN KEY (tick_id) REFERENCES market_ticks(id)
    );
  `);

  db.exec(`CREATE INDEX IF NOT EXISTS idx_discovery_type_mint ON discovery_events(event_type, mint, pair_address, observed_at_ms);`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS watch_set_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingest_run_id INTEGER NOT NULL,
      schema_version INTEGER NOT NULL,
      observed_at TEXT NOT NULL,
      observed_at_ms INTEGER NOT NULL,
      mint TEXT NOT NULL,
      pair_address TEXT,
      facts_json TEXT,
      watch_set_json TEXT,
      flow_1h_json TEXT,
      source TEXT,
      raw_json TEXT,
      facts_partial INTEGER DEFAULT 0,
      FOREIGN KEY (ingest_run_id) REFERENCES ingest_runs(id)
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS sol_marks (
      observed_at_ms INTEGER PRIMARY KEY,
      sol_usd REAL NOT NULL,
      source TEXT
    );
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS recorder_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      observed_at_ms INTEGER NOT NULL,
      source TEXT,
      kind TEXT,
      message TEXT,
      extra_json TEXT
    );
  `);

  // Phase 15B: decisions table. Stale-comment fix (38A): Gamma writes this
  // table since 15F via src/tape/decisions.ts — the harness is not the writer.
  // 38A: source/conviction/strategy_id arrive via ensureDecisionsTable's
  // additive ALTERs (decisions.ts); this CREATE carries the up-to-date shape
  // for freshly created day files. Existing rows are never UPDATEd.
  db.exec(`CREATE TABLE IF NOT EXISTS decisions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mint TEXT NOT NULL,
      observed_at TEXT NOT NULL,
      observed_at_ms INTEGER NOT NULL,
      decision TEXT NOT NULL,
      reason TEXT,
      bar_count INTEGER,
      interval TEXT,
      vwap_ratio REAL,
      peak_pct REAL,
      ema TEXT,
      buy_sell TEXT,
      liq_usd REAL,
      pair_age_min INTEGER,
      strategy_id TEXT
    );`);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_decisions_mint_obs ON decisions(mint, observed_at_ms);`);
  // 38A: PnL/decision joins by strategy (evidence layer)
  db.exec(`CREATE INDEX IF NOT EXISTS idx_decisions_strategy ON decisions(strategy_id, observed_at_ms);`);

  // Phase 15B2: persist keepalive set across restarts
  db.exec(`
    CREATE TABLE IF NOT EXISTS keepalive_mints (
      mint TEXT PRIMARY KEY,
      last_seen_at_ms INTEGER NOT NULL
    );
  `);

  // Phase 17A: pumpswap migrations table
  db.exec(`
    CREATE TABLE IF NOT EXISTS migrations (
      mint TEXT PRIMARY KEY,
      pair_address TEXT,
      dex_id TEXT,
      quote_mint TEXT,
      observed_at TEXT,
      observed_at_ms INTEGER,
      pair_created_at_ms INTEGER,
      price_usd REAL,
      liq_usd REAL,
      mcap_usd REAL,
      fdv_usd REAL,
      tx_5m_buys INTEGER,
      tx_5m_sells INTEGER,
      vol_5m_usd REAL,
      raw_json TEXT,
      top_holder_sol REAL,
      pool_sol REAL,
      nuke_ratio REAL,
      unique_buyers_5m INTEGER,
      same_slot_buyers INTEGER,
      top_holder_pct REAL,
      top_holder_tag TEXT,
      top5_sol REAL,
      top5_ratio REAL
    );
  `);

  // Phase 15B: wallet_facts table (empty until later slice fills it)
  db.exec(`
    CREATE TABLE IF NOT EXISTS wallet_facts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mint TEXT NOT NULL,
      observed_at TEXT NOT NULL,
      observed_at_ms INTEGER NOT NULL,
      lp_slot INTEGER,
      fresh_wallets_same_slot INTEGER,
      top10_pct REAL,
      dispersed_supply_pct REAL
    );
  `);
  db.exec(`CREATE INDEX IF NOT EXISTS idx_wallet_facts_mint_obs ON wallet_facts(mint, observed_at_ms);`);
}

// Add Phase 19A columns to existing DBs that predate them
export function ensurePhase19Columns(db: any): void {
  const cols = [
    { name: "top_holder_sol", type: "REAL" },
    { name: "pool_sol", type: "REAL" },
    { name: "nuke_ratio", type: "REAL" },
    { name: "unique_buyers_5m", type: "INTEGER" },
    { name: "same_slot_buyers", type: "INTEGER" },
    { name: "top_holder_pct", type: "REAL" },
    { name: "top_holder_tag", type: "TEXT" },
    { name: "top5_sol", type: "REAL" },
    { name: "top5_ratio", type: "REAL" },
  ];

  // Check existing columns via PRAGMA table_info
  const info = db.prepare("PRAGMA table_info(migrations)").all();
  const existing = new Set<string>();
  for (const row of info) {
    existing.add(row.name);
  }

  for (const col of cols) {
    if (existing.has(col.name)) {
      continue;
    }
    db.exec(`ALTER TABLE migrations ADD COLUMN ${col.name} ${col.type};`);
  }
}

export function seedSchemaMeta(db: any): void {
  db.exec(`INSERT OR IGNORE INTO schema_meta (key, value) VALUES ('tape_schema_version', '1');`);
}

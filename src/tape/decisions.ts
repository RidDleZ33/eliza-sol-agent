// Phase 15F/15F2: write Gamma decisions to tape (fire-and-forget)
// Gated by TAPE_DECISIONS=true. Opens its own connection; never blocks evaluator.
// Insert is scheduled via setTimeout(0) so the call returns immediately.

import { existsSync } from "fs";
import { dayFilePath } from "./filelist";
import { getTapeDecisions } from "../utils/env";

const Database = require("better-sqlite3");

let logOnce = false;

function log(msg: string) {
  if (!logOnce) {
    console.log(`[tape:decisions] ${msg}`);
    logOnce = true;
  }
}

export interface DecisionInput {
  mint: string;
  observed_at_ms: number;
  decision: string;
  reason: string;
  conviction: number;
  source?: string | null;
  bar_count?: number | null;
  interval?: string | null;
  vwap_ratio?: number | null;
  peak_pct?: number | null;
  ema?: string | null;
  buy_sell?: number | null;
  liq_usd?: number | null;
  pair_age_min?: number | null;
  // 38A (additive, never UPDATEs existing rows): strategy that authored this
  // decision. Committee rows carry the committee anchor id (38a decision);
  // watcher-side authors are retired by 40a.
  strategy_id?: string | null;
}

// Ensure the decisions table exists and carries every known column.
// Additive-only evolution: never rewrites rows (locked tape invariant).
// 38A: `strategy_id` joins this path — the SAME shape as the phase-15F
// source/conviction additions the file already uses.
export function ensureDecisionsTable(conn: any): void {
  conn.exec(`CREATE TABLE IF NOT EXISTS decisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mint TEXT NOT NULL,
    observed_at TEXT NOT NULL,
    observed_at_ms INTEGER NOT NULL,
    decision TEXT NOT NULL,
    reason TEXT,
    source TEXT,
    conviction REAL,
    bar_count INTEGER,
    interval TEXT,
    vwap_ratio REAL,
    peak_pct REAL,
    ema TEXT,
    buy_sell REAL,
    liq_usd REAL,
    pair_age_min INTEGER,
    strategy_id TEXT
  );`);
  conn.exec(`CREATE INDEX IF NOT EXISTS idx_decisions_mint_obs ON decisions(mint, observed_at_ms);`);

  // Add missing columns for older schemas (additive ALTERs only)
  try {
    const cols = conn.prepare("PRAGMA table_info(decisions)").all();
    const names = new Set(cols.map((c: any) => c.name));
    if (!names.has("source")) conn.exec("ALTER TABLE decisions ADD COLUMN source TEXT;");
    if (!names.has("conviction")) conn.exec("ALTER TABLE decisions ADD COLUMN conviction REAL;");
    // 38A: day files created before 38A gain strategy_id without migration.
    if (!names.has("strategy_id")) conn.exec("ALTER TABLE decisions ADD COLUMN strategy_id TEXT;");
  } catch {
    // ignore pragma errors
  }

  // 38A: join index, created AFTER the ALTERs (a pre-38A table has no
  // strategy_id column until the block above adds it — creating the index
  // first throws "no such column"). IF NOT EXISTS keeps it idempotent; the
  // recorder CREATE carries it for fresh day files.
  conn.exec(`CREATE INDEX IF NOT EXISTS idx_decisions_strategy ON decisions(strategy_id, observed_at_ms);`);
}

// 38A: exported so fixtures can drive the shipped insert shape against a
// temp db (DEV-PROCESS v1.2 mapper-fixture rule) without the env gate.
export function insertDecisionRow(conn: any, dec: DecisionInput): void {
  ensureDecisionsTable(conn);

  const stmt = conn.prepare(`
    INSERT INTO decisions (
      mint, observed_at, observed_at_ms, decision, reason,
      source, conviction,
      bar_count, interval, vwap_ratio, peak_pct, ema, buy_sell, liq_usd, pair_age_min,
      strategy_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(
    dec.mint,
    new Date(dec.observed_at_ms).toISOString(),
    dec.observed_at_ms,
    dec.decision,
    dec.reason,
    dec.source ?? null,
    dec.conviction,
    dec.bar_count ?? null,
    dec.interval ?? null,
    dec.vwap_ratio ?? null,
    dec.peak_pct ?? null,
    dec.ema ?? null,
    dec.buy_sell ?? null,
    dec.liq_usd ?? null,
    dec.pair_age_min ?? null,
    dec.strategy_id ?? null
  );
}

export function writeDecision(dec: DecisionInput): void {
  if (!getTapeDecisions()) return;

  // Phase 15F2: schedule insert, return immediately
  setTimeout(() => {
    try {
      const path = dayFilePath(new Date().toISOString().slice(0, 10));
      if (!existsSync(path)) {
        log(`tape file ${path} not found; skipping decision`);
        return;
      }

      const conn = new Database(path);
      conn.pragma("journal_mode = WAL");
      conn.pragma("busy_timeout = 2000");

      insertDecisionRow(conn, dec);

      conn.close();
    } catch (e: any) {
      log(`failed to write decision for ${dec.mint}: ${e.message}`);
    }
  }, 0);
}

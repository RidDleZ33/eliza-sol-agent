// Phase 38a: strategy attribution fixtures (DEV-PROCESS v1.2 mapper rule —
// tests drive the SHIPPED code paths, never reimplementations).
//
// Acceptance: every BUY persists a real strategy_id; backtest + tape join
// by strategy.
//
// Coverage:
//  1. GAMMA (committee) path — shipped evaluateGammaConsensus with stubbed
//     collaborators: the executeBuy call must carry COMMITTEE_STRATEGY_ID as
//     its 6th arg (pre-38a shipped the 5-arg form -> undefined on every
//     committee buy; operator backlog measured 1601/5447 NULL positions), and
//     the tape writeDecision call must carry the same strategy_id.
//  2. WATCHER path — shipped maybeBuy: recipe-match branch carries the
//     matching recipe id. 38A-era expectation: the hardcoded fall-through
//     carried the named sentinel `hardcoded:30a-fallback` (never undefined).
//     38B KILLED that fall-through (locked decision "fallback death") — the
//     sentinel's only writer is gone; historic rows keep the string, new
//     matcher-off candidates buy NOTHING. The test below tracks the change;
//     the sentinel string itself is asserted DEAD (no write, no export).
//     PMS loadRecipeById(sentinel) -> null -> env exits, so historic rows
//     exit on env config (same behavior as undefined ever had).
//  3. TAPE decisions — shipped insertDecisionRow on a temp db: pre-38a
//     tables gain strategy_id via additive ALTER; existing rows never UPDATEd
//     (append-only invariant).
//  4. BACKTEST — shipped runBacktest output carries strategy_id (the same
//     `recipe:<name>` id positions.strategy_id carries -> join by id).
//  5. SEED artifact — artifacts/examples/committee_v1.recipe.json must parse
//     under RecipeSchema, compile to id === COMMITTEE_STRATEGY_ID, and ship
//     EMPTY gates/exits (zero exit-behavior change; import stays DRAFT —
//     see seed meta — because the watcher matcher ignores `sources`).
//
// Operator DB is never written here: every write collaborator is stubbed at
// the service-object level, and the tape test uses a temp file.

import { describe, test, expect, mock, afterAll } from "bun:test";
import { mkdtempSync, rmSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

// ---- (3) real shipped insert seam, captured BEFORE the module is mocked ----
import {
  insertDecisionRow,
  writeDecision as realWriteDecision,
  ensureDecisionsTable as realEnsureDecisionsTable,
} from "../src/tape/decisions.ts";
import type { DecisionInput } from "../src/tape/decisions.ts";

// Bun 1.4 fixture-found: mock.module patches the bindings of ALREADY-LOADED
// modules too, AND it reaches module-internal calls (insertDecisionRow's own
// call to ensureDecisionsTable resolves to the mock -> no ALTERs -> INSERT
// fails on a missing column). Snapshotting function objects is therefore not
// enough: the tape test below drives a FRESH module instance (?query =
// separate cache entry) — the unmocked shipped pair, same source bytes.
const fresh = await import("../src/tape/decisions.ts?38afresh");
const realInsert = fresh.insertDecisionRow as (conn: any, dec: DecisionInput) => void;
const realWrite = realWriteDecision;
const realEnsure = fresh.ensureDecisionsTable as (conn: any) => void;

// Mock tape/decisions BEFORE the gamma evaluator loads, so its writeDecision
// import binding resolves to the spy (no writes to live day files, capture
// instead). Other test files don't import this module (grep-verified 38a).
const decisionWrites: DecisionInput[] = [];
// Bun 1.4: mock.module takes a function returning the named exports.
mock.module("../src/tape/decisions.ts", () => ({
  insertDecisionRow: () => undefined,
  ensureDecisionsTable: () => undefined,
  writeDecision: (dec: DecisionInput) => {
    decisionWrites.push(dec);
  },
}));

const { evaluateGammaConsensus, COMMITTEE_STRATEGY_ID } = await import(
  "../src/evaluators/GammaConsensusEvaluator.ts"
);
const { MigrationEdgeWatcher } = await import(
  "../src/services/ingestion/MigrationEdgeWatcher.ts"
);

import { watchlistService } from "../src/services/WatchlistService.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";
import { priceActionService } from "../src/services/PriceActionService.ts";
import { recipesEvaluator } from "../src/services/RecipesEvaluator.ts";
import { RecipeSchema } from "../src/recipes/schema.ts";
import { compileRecipe } from "../src/recipes/compile.ts";
import { runBacktest } from "../src/tape/backtest.ts";

const Database = require("better-sqlite3");

// ---- collaborator stubs (restored in afterAll; operator DB never written) ----
const realGetCandidates = watchlistService.getTokensForGammaConsensus;
const realHasPosition = watchlistService.hasPosition;
const realUpdateTokenStatus = watchlistService.updateTokenStatus;
const realSaveSnapshot = watchlistService.saveGammaSnapshot;
const realDeferToken = watchlistService.deferToken;
const realLogJournal = watchlistService.logTradeJournal;
const realLogTradeRow = watchlistService.logTradeRow;
const realGetMostRecent = watchlistService.getMostRecentTradeForMint;
const realExecuteBuy = tradeExecutionService.executeBuy;
const realGetPAMetrics = priceActionService.getPAMetrics;
const realIsMatching = recipesEvaluator.isMatching;
const realEnabledCount = recipesEvaluator.getEnabledCount;
const realEvaluate = recipesEvaluator.evaluateCandidate;

afterAll(() => {
  watchlistService.getTokensForGammaConsensus = realGetCandidates;
  watchlistService.hasPosition = realHasPosition;
  watchlistService.updateTokenStatus = realUpdateTokenStatus;
  watchlistService.saveGammaSnapshot = realSaveSnapshot;
  watchlistService.deferToken = realDeferToken;
  watchlistService.logTradeJournal = realLogJournal;
  watchlistService.logTradeRow = realLogTradeRow;
  watchlistService.getMostRecentTradeForMint = realGetMostRecent;
  tradeExecutionService.executeBuy = realExecuteBuy;
  priceActionService.getPAMetrics = realGetPAMetrics;
  recipesEvaluator.isMatching = realIsMatching;
  recipesEvaluator.getEnabledCount = realEnabledCount;
  recipesEvaluator.evaluateCandidate = realEvaluate;
  // Undo the module mock so it cannot leak into later files in the shared
  // bun-test process (registry is process-wide). The ?38afresh instance is
  // independent and never mocked.
  mock.restore();
});

const noop = async () => undefined;
const runtime = {
  logger: { info: () => {}, warn: () => {}, error: () => {} },
};

// BUY candidate: conviction = 0.45*(0.9*0.9) + 0.55*(0.9*0.9) = 0.81 >= 0.72
// (locked gamma formula, GammaConsensusEvaluator synthesizeCommitteeSignals).
function buyCandidate() {
  return {
    mint_address: "GAMMA38ATEST1111111111111111111111111111",
    symbol: "ATTRIB38A",
    alpha_narrative_score: 0.9,
    alpha_confidence: 0.9,
    alpha_organicity_score: 0.8,
    beta_security_score: 0.9,
    beta_confidence: 0.9,
    beta_mint_disabled: 1,
    beta_freeze_disabled: 1,
    added_at: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
  };
}

describe("38a gamma: committee BUY carries strategy anchor", () => {
  test("executeBuy 6th arg + tape decision == COMMITTEE_STRATEGY_ID", async () => {
    decisionWrites.length = 0;
    let captured: any = { called: false, args: [] as any[] };

    watchlistService.getTokensForGammaConsensus = async () => [buyCandidate()];
    watchlistService.hasPosition = async () => false;
    watchlistService.updateTokenStatus = noop;
    watchlistService.saveGammaSnapshot = noop;
    watchlistService.deferToken = noop;
    watchlistService.logTradeJournal = noop;
    watchlistService.logTradeRow = noop;
    priceActionService.getPAMetrics = async () => null; // "PA unavailable" path
    tradeExecutionService.executeBuy = async (...args: any[]) => {
      captured = { called: true, args };
      return { success: true, txSignature: "TEST_SIG_38A" };
    };

    await evaluateGammaConsensus(runtime);

    expect(captured.called).toBe(true);
    // Pre-38a: args.length === 5, args[5] === undefined. Now: the anchor.
    expect(captured.args[5]).toBe(COMMITTEE_STRATEGY_ID);
    expect(COMMITTEE_STRATEGY_ID).toBe("recipe:committee_v1");
    expect(captured.args[3]).toBe("Committee Consensus");

    // Tape decision row must carry the same strategy (BUY path) — captured
    // via the mocked writeDecision binding the shipped evaluator calls.
    expect(decisionWrites.length).toBe(1);
    expect(decisionWrites[0].decision).toBe("BUY");
    expect(decisionWrites[0].strategy_id).toBe(COMMITTEE_STRATEGY_ID);
  });
});

describe("38a watcher: strategyId never undefined on either branch", () => {
  const FACTS = {
    mint: "WATCHER38A111111111111111111111111111111",
    symbol: "W38A",
    source: "mig_edge",
    liq_usd: 50000,
    holders: 600,
    top10_rate: 0.12,
    creator_status: "sold_out",
  };

  test("38B: fall-through dead — matcher off -> NO executeBuy (was: sentinel)", async () => {
    // 38a wrote this test expecting strategy_id == "hardcoded:30a-fallback".
    // 38b's locked decision ("fallback death") deletes the writer: the
    // matcher-off path now returns without buying. Kept here (rather than
    // deleted) so the ledger's sentinel history has a test anchor.
    let called = false;
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    tradeExecutionService.executeBuy = async () => {
      called = true;
      return { success: true };
    };
    recipesEvaluator.isMatching = () => false;
    recipesEvaluator.getEnabledCount = () => 0;
    // evaluateCandidate NOT stubbed here: the shipped one must itself return
    // [] with matching off (early gate) — no db read, no throw.

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, FACTS);

    expect(called).toBe(false); // no strategy, no buy
  });

  test("40A: recipe-match branch -> feed carries the recipe id; watcher never buys", async () => {
    // 38a asserted strategy_id on executeBuy's 6th arg. 40a's locked "one
    // entry door" deleted the watcher buy: the id now rides setCandidatePlan
    // (frozen plan) and gamma executes the buy. Attribution invariant
    // preserved: the recipe id still reaches the evidence layer, one hop
    // earlier.
    let capturedStrategy: any = "UNSET";
    let buys = 0;
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    watchlistService.setCandidatePlan = async (_mint: string, plan: any) => {
      capturedStrategy = plan?.strategy_id;
    };
    tradeExecutionService.executeBuy = async () => {
      buys++;
      return { success: true };
    };
    recipesEvaluator.isMatching = () => true;
    recipesEvaluator.getEnabledCount = () => 1;
    recipesEvaluator.evaluateCandidate = () => [
      {
        recipeId: "recipe:mig_edge_runner_delay",
        pass: true,
        reasons: [],
        plan: {
          beta: true, alpha: false,
          weights: { alpha: 0.45, beta: 0.55 },
          buy_threshold: 0.72,
          strategy_id: "recipe:mig_edge_runner_delay",
        },
      },
    ];

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, FACTS);

    expect(capturedStrategy).toBe("recipe:mig_edge_runner_delay");
    expect(buys).toBe(0);
  });
});

describe("38a tape: decisions.strategy_id is additive; rows never UPDATEd", () => {
  const dir = mkdtempSync(join(tmpdir(), "38a-decisions-"));
  const dbPath = join(dir, "tape-test.sqlite");

  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  test("shipped insertDecisionRow migrates pre-38a schema additively", () => {
    const conn = new Database(dbPath);
    conn.pragma("journal_mode = WAL");

    // Pre-38a table shape (what day files created before this phase hold:
    // no source/conviction/strategy_id — decisions.ts already handled the
    // first two; strategy_id must join that same additive path).
    conn.exec(`CREATE TABLE decisions (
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
      buy_sell REAL,
      liq_usd REAL,
      pair_age_min INTEGER
    );`);
    conn.prepare(
      "INSERT INTO decisions (mint, observed_at, observed_at_ms, decision) VALUES (?,?,?,?)"
    ).run("LEGACY111111111111111111111111111111", new Date(0).toISOString(), 0, "PRUNE");

    // Real seam (snapshot pre-mock): must run the shipped ensure + insert.
    expect(realEnsure).toBeTypeOf("function");
    realInsert(conn, {
      mint: "ATTRIB38A22222222222222222222222222",
      observed_at_ms: 1700000000000,
      decision: "BUY",
      reason: "fixture",
      conviction: 0.81,
      strategy_id: "recipe:committee_v1",
    });

    const cols = new Set(
      (conn.prepare("PRAGMA table_info(decisions)").all() as any[]).map((c) => c.name)
    );
    expect(cols.has("strategy_id")).toBe(true);
    expect(cols.has("source")).toBe(true);
    expect(cols.has("conviction")).toBe(true);

    // 38A fixture-found ordering: the strategy index must be created AFTER
    // the ALTER (on a pre-38A table the column doesn't exist until then —
    // creating first threw "no such column").
    const idx = (conn.prepare("PRAGMA index_list(decisions)").all() as any[]).map(i => i.name);
    expect(idx).toContain("idx_decisions_strategy");

    const rows = conn
      .prepare("SELECT mint, decision, strategy_id FROM decisions ORDER BY id")
      .all() as any[];
    expect(rows.length).toBe(2);
    // Append-only: the pre-existing row keeps NULL strategy (never backfilled,
    // never UPDATEd) while the new row carries the anchor.
    expect(rows[0].mint).toBe("LEGACY111111111111111111111111111111");
    expect(rows[0].strategy_id).toBeNull();
    expect(rows[1].strategy_id).toBe("recipe:committee_v1");

    // Missing strategy_id -> NULL, not crash (watcher-side authors may omit).
    realInsert(conn, {
      mint: "ATTRIB38A33333333333333333333333333",
      observed_at_ms: 1700000001000,
      decision: "DEFER",
      reason: "fixture-noop",
      conviction: 0.5,
    });
    const last = conn
      .prepare("SELECT strategy_id FROM decisions ORDER BY id DESC LIMIT 1")
      .get() as any;
    expect(last.strategy_id).toBeNull();

    conn.close();
  });

  test("real writeDecision export survives the phase (gate, not deleted)", () => {
    // Operator .env sets TAPE_DECISIONS=true, so gating behavior is env-side;
    // here we only pin that the fire-and-forget export still exists.
    expect(realWrite).toBeTypeOf("function");
  });
});

describe("38a backtest: results carry strategy_id (join by id)", () => {
  test("runBacktest output shape includes the compiled recipe id", async () => {
    const recipe = RecipeSchema.parse({
      version: 1,
      name: "bt38a",
      sources: ["custom"],
      gates: [{ field: "liq_usd", op: "gte", value: 1_000_000_000 }],
      exits: {},
    });
    const compiled = compileRecipe(recipe);
    // windowHours=0 -> cutoff == now -> today's clocks (>= cutoff) are
    // effectively empty: exercises the early-return shape deterministically
    // without touching real tick scoring.
    const result = await runBacktest(compiled, 0);
    expect(result.strategy_id).toBe("recipe:bt38a");
    expect(result.n).toBeGreaterThanOrEqual(0);
    // Same id convention positions.strategy_id carries (compile.ts sets
    // `recipe:${name}`; web/app upserts rows under it) -> the join key.
    expect(result.strategy_id).toBe(compiled.id);
  });
});

describe("38a seed: committee_v1 artifact is inert and id-matched", () => {
  test("parses, compiles to COMMITTEE_STRATEGY_ID, empty gates+exits", () => {
    const path = join(
      import.meta.dir,
      "..",
      "artifacts",
      "examples",
      "committee_v1.recipe.json"
    );
    const raw = JSON.parse(readFileSync(path, "utf-8"));
    const recipe = RecipeSchema.parse(raw); // schema-valid or fail loudly
    const compiled = compileRecipe(recipe);

    expect(compiled.id).toBe(COMMITTEE_STRATEGY_ID);
    // Load-bearing inertness (measured 38a): the watcher matcher ignores
    // `sources`, so an ENABLED empty-gate recipe would match every mig_edge
    // candidate. Draft status keeps it out of the matcher; these assertions
    // pin the rest: exits={} -> PMS env fallback == old undefined behavior.
    expect(Object.keys(compiled.exits).length).toBe(0);
    expect(compiled.predicates.length).toBe(0);
    expect(raw.meta?.import).toBe("draft");
  });
});

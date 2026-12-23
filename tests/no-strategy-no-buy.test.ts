// Phase 38b: fallback death + auto_start fixtures (DEV-PROCESS v1.2 —
// shipped paths only, operator .eliza db NEVER written: temp dbs via the
// fresh-module-import pattern from 38a, service-object stubs elsewhere).
//
// Acceptance (plan row 38b / NEXT-PROMPT required set):
//  (a) maybeBuy with the matcher OFF -> NO executeBuy call. The 30a
//      hardcoded fall-through (tradeSize 0.75, sentinel
//      `hardcoded:30a-fallback`) is dead: no strategy, no buy. Sub-case:
//      matcher on but ZERO enabled recipes (the other old fall-through
//      door) -> also no buy.
//  (b) recipe-match -> buy carries the recipe id (sentinel never written).
//  (c) auto_start migration on a PRE-migration temp db: additive,
//      PRAGMA-guarded, DEFAULT 0, existing rows keep loading.
//  (d) scoping semantics: bootAutoStart() passes requireAutoStart:true to
//      the loader (boot = enabled AND auto_start=1); startMatching()/
//      restartMatching() (explicit operator paths) use the full enabled
//      set; and the SHIPPED loader itself (fresh db.ts on a temp file)
//      filters by the flag.
//  (e) artifacts/examples/mig-edge-v1.recipe.json parses under
//      RecipeSchema, compiles, and its gate numbers equal the deleted
//      fallback constants (liq 25k-100k, holders 500, size 0.75,
//      cool-off 300s == entry_delay, exits={} == env fallback).

import { describe, test, expect, mock, afterAll } from "bun:test";
import { mkdtempSync, rmSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

// ---- (d-eval) db.ts mock BEFORE RecipesEvaluator loads; captures the ----
// ---- opts each start path passes to the loader. Restore in afterAll.     ----
type LoadOpts = { requireAutoStart?: boolean } | undefined;
const loaderCalls: LoadOpts[] = [];
// Capture the REAL db.ts exports before mocking so afterAll can re-install
// them: bun's mock.restore() does NOT unbind mock.module from modules other
// files import through this shared process (38b fixture-found — the
// recipes-evaluator tests went red until the real exports were restored).
const realDbExports = { ...(await import("../src/recipes/db.ts")) };
mock.module("../src/recipes/db.ts", () => ({
  upsertRecipe: () => undefined,
  setRecipeStatus: () => undefined,
  setRecipeAutoStart: () => undefined,
  loadRecipeById: () => null,
  hydrateCompiled: (row: any) => row,
  loadEnabledRecipes: (opts?: LoadOpts) => {
    loaderCalls.push(opts);
    return [];
  },
}));

const { RecipesEvaluator } = await import("../src/services/RecipesEvaluator.ts");
const { MigrationEdgeWatcher } = await import(
  "../src/services/ingestion/MigrationEdgeWatcher.ts"
);

import { watchlistService } from "../src/services/WatchlistService.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";
import { recipesEvaluator } from "../src/services/RecipesEvaluator.ts";
import { RecipeSchema } from "../src/recipes/schema.ts";
import { compileRecipe } from "../src/recipes/compile.ts";

const Database = require("better-sqlite3");

const realHasPosition = watchlistService.hasPosition;
const realGetMostRecent = watchlistService.getMostRecentTradeForMint;
const realExecuteBuy = tradeExecutionService.executeBuy;
// 40A: the watcher's feed writes plan_json on the watchlist row — stub it so
// the operator db stays read-only in this fixture (the standing rule).
const realSetPlan = watchlistService.setCandidatePlan;
const realIsMatching = recipesEvaluator.isMatching;
const realEnabledCount = recipesEvaluator.getEnabledCount;
const realEvaluate = recipesEvaluator.evaluateCandidate;

afterAll(() => {
  watchlistService.hasPosition = realHasPosition;
  watchlistService.getMostRecentTradeForMint = realGetMostRecent;
  watchlistService.setCandidatePlan = realSetPlan;
  tradeExecutionService.executeBuy = realExecuteBuy;
  recipesEvaluator.isMatching = realIsMatching;
  recipesEvaluator.getEnabledCount = realEnabledCount;
  recipesEvaluator.evaluateCandidate = realEvaluate;
  // Re-install the real db.ts bindings (mock.restore() alone left the mock
  // bound for later files in the shared bun-test process).
  mock.module("../src/recipes/db.ts", () => realDbExports);
});

const FACTS = {
  mint: "NOSTRAT38B111111111111111111111111111",
  symbol: "NO38B",
  source: "mig_edge",
  liq_usd: 50000,
  holders: 600,
  top10_rate: 0.12,
  creator_status: "sold_out",
};

// ---------------------------------------------------------------------------
// (a) fallback death: NO executeBuy when the recipe path cannot name a strategy
// ---------------------------------------------------------------------------
describe("38b no-strategy-no-buy: the 30a fall-through is dead", () => {
  test("matcher OFF (live launcher state) -> shipped evaluateCandidate returns [] -> no buy", async () => {
    // Drive the SHIPPED evaluateCandidate: stopMatching() puts the real
    // singleton in the matcher-off state (early return before any db read;
    // operator recipes.db untouched).
    let calls = 0;
    watchlistService.hasPosition = async () => false;
    tradeExecutionService.executeBuy = async () => {
      calls++;
      return { success: true };
    };
    // In the test process the singleton starts matching=false; stopMatching
    // pins that explicitly (mirrors launcher RECIPES_ENABLED=0 at boot).
    recipesEvaluator.stopMatching();

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, FACTS);

    // Pre-38b this bought with strategy_id=hardcoded:30a-fallback.
    expect(calls).toBe(0);
    // afterAll restores the stubbed methods; matching stays false here (as
    // found) so no cross-file state drift in the shared bun-test process.
  });

  test("matcher ON + zero enabled recipes (stubbed matches == []) -> no buy", async () => {
    let calls = 0;
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    tradeExecutionService.executeBuy = async () => {
      calls++;
      return { success: true };
    };
    recipesEvaluator.isMatching = () => true;
    recipesEvaluator.getEnabledCount = () => 0; // recipePath gates in maybeBuy see 0
    recipesEvaluator.evaluateCandidate = () => []; // the enabledCount==0 door

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, FACTS);
    expect(calls).toBe(0);
  });

  test("facts absent (undefined) -> still no buy, no crash", async () => {
    let calls = 0;
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    tradeExecutionService.executeBuy = async () => {
      calls++;
      return { success: true };
    };
    recipesEvaluator.isMatching = () => true;
    recipesEvaluator.getEnabledCount = () => 1;
    recipesEvaluator.evaluateCandidate = () => [];

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, undefined);
    expect(calls).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// (b) 40A: the match path FEEDS the plan pipeline — the watcher's own
// executeBuy call died (locked "one entry door"). The recipe id and the
// frozen EvaluationPlan ride setCandidatePlan instead; gamma buys.
describe("40a match path: recipe id + frozen plan feed the pipeline; watcher never buys", () => {
  test("recipe-match -> setCandidatePlan(mint, plan); executeBuy NEVER called", async () => {
    let feed: { mint: string; plan: any } | null = null;
    let buys = 0;
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    watchlistService.setCandidatePlan = async (mint: string, plan: any) => {
      feed = { mint, plan };
    };
    tradeExecutionService.executeBuy = async () => {
      buys++;
      return { success: true };
    };
    recipesEvaluator.isMatching = () => true;
    recipesEvaluator.getEnabledCount = () => 1;
    const plan = {
      beta: true, alpha: false,
      weights: { alpha: 0.45, beta: 0.55 },
      buy_threshold: 0.72,
      strategy_id: "recipe:mig-edge-v1",
      size_sol: 0.75,
    };
    recipesEvaluator.evaluateCandidate = () => [
      {
        recipeId: "recipe:mig-edge-v1",
        pass: true,
        reasons: [],
        sizeSol: 0.75,
        plan,
      },
    ];

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, FACTS);

    expect(feed).not.toBeNull();
    expect((feed as any).mint).toBe(FACTS.mint);
    expect((feed as any).plan.strategy_id).toBe("recipe:mig-edge-v1");
    expect((feed as any).plan).not.toBe("hardcoded:30a-fallback");
    expect((feed as any).plan.size_sol).toBe(0.75);
    expect(buys).toBe(0); // Path B is dead: watchers feed, gamma buys
  });

  test("facts omitted -> evaluateCandidate still receives a complete CandidateFacts shape", async () => {
    // 38b hoisted the candidate build out of the old `facts && ...`
    // nesting; the whitelist forwarding (37a-2 lesson) must survive.
    let seen: any = null;
    watchlistService.hasPosition = async () => false;
    watchlistService.getMostRecentTradeForMint = () => null;
    watchlistService.setCandidatePlan = async () => {}; // 40a feed stub (db stays read-only)
    tradeExecutionService.executeBuy = async () => ({ success: true });
    recipesEvaluator.isMatching = () => true;
    recipesEvaluator.getEnabledCount = () => 1;
    recipesEvaluator.evaluateCandidate = (f: any) => {
      seen = f;
      return [{ recipeId: "recipe:x", pass: true, reasons: [] }];
    };

    const w = new MigrationEdgeWatcher();
    await (w as any).maybeBuy(FACTS.mint, FACTS.symbol, {
      ...FACTS,
      pool_created_at_ms: 1700000000000,
      source_clock_ms: 1700000000000,
    });

    expect(seen).not.toBeNull();
    expect(seen.mint).toBe(FACTS.mint);
    expect(seen.liq_usd).toBe(50000);
    expect(seen.pool_created_at_ms).toBe(1700000000000);
    expect(seen.source_clock_ms).toBe(1700000000000);
  });
});

// ---------------------------------------------------------------------------
// (d-eval) start-path scoping: which flag does each entry point pass?
// ---------------------------------------------------------------------------
describe("38b scoping: boot scopes to auto_start, explicit start does not", () => {
  test("bootAutoStart -> requireAutoStart:true; start/restart -> full enabled set", () => {
    const ev = new RecipesEvaluator();

    loaderCalls.length = 0;
    ev.bootAutoStart();
    expect(loaderCalls.length).toBe(1);
    expect(loaderCalls[0]?.requireAutoStart).toBe(true);
    expect(ev.getEnabledCount()).toBe(0); // mock returns []

    loaderCalls.length = 0;
    ev.startMatching();
    expect(loaderCalls[0]?.requireAutoStart).not.toBe(true);

    loaderCalls.length = 0;
    ev.restartMatching();
    expect(loaderCalls[0]?.requireAutoStart).not.toBe(true);

    loaderCalls.length = 0;
    ev.stopMatching();
    ev.bootAutoStart(); // restart-after-stop still uses the auto_start scope
    expect(loaderCalls[0]?.requireAutoStart).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// (c) + (d-loader) SHIPPED db.ts against a PRE-migration temp db
// ---------------------------------------------------------------------------
// --- temp dbs seeded at module top level (top-level await = 38a pattern;
// describe() callbacks are sync and cannot await). Fresh db.ts instances
// resolve DB_PATH from the env at import time (?query = separate cache
// entry, from tests/strategy-attribution.test.ts).
const dbDir = mkdtempSync(join(tmpdir(), "38b-autostart-"));
const preDb = join(dbDir, "pre-migration.sqlite"); // table WITHOUT auto_start
const freshDb = join(dbDir, "fresh-db.sqlite"); // getDb() creates the table

// Seed the pre-migration shape exactly as pre-38b db.ts created it.
{
  const d = new Database(preDb);
  d.exec(`CREATE TABLE strategies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    recipe_json TEXT NOT NULL,
    compiled_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  )`);
  const row = {
    name: "legacy_one",
    sources: ["mig_edge"],
    gates: [{ field: "liq_usd", op: "gte", value: 1000 }],
    exits: {},
  };
  d.prepare(
    "INSERT INTO strategies (id,name,recipe_json,compiled_json,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)"
  ).run(
    "legacy_one",
    "legacy_one",
    JSON.stringify(row),
    JSON.stringify({ filter: { liq_min_usd: 1000, top10_required: false, creator_required: false }, exits: {}, requiredFields: ["liq_usd"], predicates: [] }),
    "enabled",
    1,
    1
  );
  d.close();
}

process.env.RECIPES_DB_PATH = preDb;
const dbPre = await import("../src/recipes/db.ts?38bpre");
process.env.RECIPES_DB_PATH = freshDb;
const dbFresh = await import("../src/recipes/db.ts?38bfresh");
delete process.env.RECIPES_DB_PATH;

describe("38b auto_start migration + loader scoping (shipped db.ts, temp file)", () => {
  afterAll(() => {
    rmSync(dbDir, { recursive: true, force: true });
  });

  test("pre-migration db gains auto_start additively; legacy row still loads", () => {
    const rows = dbPre.loadEnabledRecipes(); // getDb() runs the guarded ALTER
    expect(rows.length).toBe(1);
    expect(rows[0].id).toBe("legacy_one");

    const d = new Database(preDb, { readonly: true });
    const info = d.prepare("PRAGMA table_info(strategies)").all() as any[];
    const col = info.find((c) => c.name === "auto_start");
    expect(col).toBeTruthy();
    expect(col.dflt_value).toBe("0");
    expect(col.notnull).toBe(1);

    // The pre-existing enabled row got DEFAULT 0 — NOT auto-starting
    // (locked decision: nothing is auto-enabled on restart).
    const row = d
      .prepare("SELECT auto_start FROM strategies WHERE id = 'legacy_one'")
      .get() as any;
    expect(row.auto_start).toBe(0);

    // requireAutoStart:true sees nothing -> boot would be dark for it.
    expect(dbPre.loadEnabledRecipes({ requireAutoStart: true }).length).toBe(0);
    d.close();
  });

  test("fresh db table ships auto_start NOT NULL DEFAULT 0; loader scoping filters", () => {
    dbFresh.loadEnabledRecipes(); // first getDb() call CREATES the file
    const d = new Database(freshDb, { readonly: true });
    const info = d.prepare("PRAGMA table_info(strategies)").all() as any[];
    const col = info.find((c) => c.name === "auto_start");
    expect(col).toBeTruthy();
    expect(col.notnull).toBe(1);
    expect(col.dflt_value).toBe("0");
    d.close();

    const recipe = RecipeSchema.parse({
      version: 1,
      name: "auto38b",
      sources: ["mig_edge"],
      gates: [],
      exits: {},
    });

    // Enabled but NOT auto_start -> visible to the explicit-start loader,
    // invisible to the boot loader.
    dbFresh.upsertRecipe("recipe:auto38b", recipe, "enabled");
    expect(dbFresh.loadEnabledRecipes().length).toBe(1);
    expect(dbFresh.loadEnabledRecipes({ requireAutoStart: true }).length).toBe(0);

    // Flip auto_start via the shipped setter -> boot loader sees it, and
    // rows carry the flag.
    dbFresh.setRecipeAutoStart("recipe:auto38b", 1);
    const auto = dbFresh.loadEnabledRecipes({ requireAutoStart: true });
    expect(auto.length).toBe(1);
    expect(auto[0].autoStart).toBe(1);

    // Upsert (edit) preserves the column value (upsertRecipe never lists
    // auto_start in its ON CONFLICT SET).
    dbFresh.upsertRecipe("recipe:auto38b", recipe, "enabled");
    expect(dbFresh.loadEnabledRecipes({ requireAutoStart: true }).length).toBe(1);

    // Toggle off via 0.
    dbFresh.setRecipeAutoStart("recipe:auto38b", 0);
    expect(dbFresh.loadEnabledRecipes({ requireAutoStart: true }).length).toBe(0);

    // Draft + auto_start=1 stays invisible: BOTH flags are required at boot.
    dbFresh.setRecipeStatus("recipe:auto38b", "draft");
    dbFresh.setRecipeAutoStart("recipe:auto38b", 1);
    expect(dbFresh.loadEnabledRecipes({ requireAutoStart: true }).length).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// (e) mig-edge-v1 seed: parses, compiles, equals the deleted fallback numbers
// ---------------------------------------------------------------------------
describe("38b seed: mig-edge-v1 mirrors the deleted fallback constants", () => {
  test("parses, compiles to recipe:mig-edge-v1, gates == legacy filter numbers", () => {
    const path = join(
      import.meta.dir,
      "..",
      "artifacts",
      "examples",
      "mig-edge-v1.recipe.json"
    );
    const raw = JSON.parse(readFileSync(path, "utf-8"));
    const recipe = RecipeSchema.parse(raw); // fail loudly on schema drift
    const compiled = compileRecipe(recipe);

    expect(compiled.id).toBe("recipe:mig-edge-v1");

    // The deleted hardcoded consts (MIN_LIQUIDITY=25000, MAX_LIQUIDITY=
    // 100000, MIN_HOLDERS=500 + insert-side top10/creator presence) must
    // be reproduced exactly by the enabled path. Numbers hardcoded here ON
    // PURPOSE: they are the contract the watcher's surviving legacy insert
    // filters still carry (MigrationEdgeWatcher.ts) — if either side moves,
    // this test must scream.
    expect(compiled.filter.liq_min_usd).toBe(25000);
    expect(compiled.filter.liq_max_usd).toBe(100000);
    expect(compiled.filter.holders_min).toBe(500);
    expect(compiled.filter.top10_required).toBe(true);
    expect(compiled.filter.creator_required).toBe(true);

    // Legacy cool-off COOLDOWN_MS (5 min) == recipe entry_delay on the
    // enabled path (RecipesEvaluator enforces it off source_clock_ms).
    expect(compiled.entry_delay_sec).toBe(300);

    // The fallback's executeBuy conviction parameter (0.75 — see maybeBuy
    // NOTE: scales MAX_TRADE_SIZE_SOL, not SOL).
    expect(compiled.size_sol).toBe(0.75);

    // exits={} == the fallback's loadRecipeById-miss -> env exits.
    expect(Object.keys(compiled.exits).length).toBe(0);

    // Draft import convention (38a): never auto-inserted, never auto-enabled.
    expect(raw.meta?.import).toBe("draft");

    // Generic predicates carry the same gates for the evaluator loop.
    expect(compiled.predicates.length).toBe(5);
  });
});

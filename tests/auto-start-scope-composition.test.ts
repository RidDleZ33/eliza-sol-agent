// Phase 38c: auto_start scope composition fixture (P1 found at the 38b
// architect review). The 38b lesson this file exists to close: both fixture
// halves were individually correct — :219 asserted which OPTIONS the mocked
// loader was called with (mock returned []), and :321 asserted the shipped
// loader filters — but NOTHING drove bootAutoStart + shipped
// evaluateCandidate together. The seam: evaluateCandidate re-loaded
// unscoped per candidate, so a bootAutoStart with zero auto_start=1 rows
// still matched every ENABLED recipe (measured: 3 matches, all pass=true).
//
// This file drives the COMPOSITION against a temp db:
//   a. bootAutoStart()           -> shipped evaluateCandidate returns ONLY
//                                   the auto_start=1 row (recipeId lists,
//                                   not counts) + enabledCount agrees;
//   b. startMatching()           -> returns BOTH (explicit operator
//                                   override — the shipped 38b semantics);
//   c. bare unscoped instance    -> BOTH (default scope unchanged — the
//                                   recipes-evaluator.test.ts shape).
//
// Mechanism (DEV-PROCESS v1.2 — drive the SHIPPED loader, do not mock it
// away): mock.module of db.ts is installed BEFORE any import of the
// shipped db module (the 38b pattern that provably intercepts
// RecipesEvaluator's loader binding). The mock object IS the shipped db
// code — a fresh db.ts instance resolved against a temp file via
// RECIPES_DB_PATH (?query instance, seeded through the holder below).
// Only the module BINDING is mocked; loadEnabledRecipes, the auto_start
// filter, and every gate run real shipped code against the temp file.
//
// 38c fixture-found (Bun 1.4.2, extends the 38a/38b mock record):
//  1. `?query` does NOT propagate to a module's internal relative imports
//     (import.meta.url probe: a `?q`'d holder still receives the PLAIN
//     instance of its deps) — so a fresh evaluator instance alone never
//     reaches a fresh db.ts.
//  2. mock.module does NOT rebind consumers whose module instance was
//     ALREADY loaded (live-binding patch applies at import time only). The
//     first version of this file preloaded db.ts to seed it, and the
//     evaluator then read the OPERATOR recipes.db (count 1 =
//     mig_edge_runner_delay leaked — proof of operator access). Hence:
//     nothing imports plain db.ts before the mock; seeding flows through
//     the holder the mock factory closes over.
//
// operator .eliza db NEVER written: the temp db is the only file touched.
// afterAll re-installs the real db exports (38b pattern) — no leakage.

import { describe, test, expect, mock, afterAll } from "bun:test";
import { mkdtempSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const Database = require("better-sqlite3");

// ---- module-level wiring ------------------------------------------------
// Order matters (38c fixture-found, see header): the plain db.ts module is
// ALREADY in the real registry when this file runs (gate-predicates.test.ts
// imports RecipesEvaluator, which statically imports db.ts). mock.module
// REBINDS that already-loaded consumer's live bindings (the same mechanism
// no-strategy-no-buy.test.ts relies on), so we install the mock then import
// the shipped evaluator PLAIN — its internal loadEnabledRecipes binding
// resolves through the overlay to the temp-backed shipped code.
//
// A `?query` import of the evaluator would BYPASS the overlay (fresh module
// resolves deps against the real registry — the operator db), which is the
// exact trap the first two drafts of this file fell into.
const dbDir = mkdtempSync(join(tmpdir(), "38c-scope-"));
const tempDb = join(dbDir, "recipes.sqlite");

// Fresh SHIPPED db code against the temp file (RECIPES_DB_PATH resolves at
// import time — 38b pattern). `?query` here is fine: db.ts's own deps
// (compile/schema) are pure and the overlay only matters for consumers of
// db.ts, which we install next. Set dbFresh BEFORE the mock so the factory
// never observes null.
process.env.RECIPES_DB_PATH = tempDb;
const dbFresh = await import("../src/recipes/db.ts?38cscope");
delete process.env.RECIPES_DB_PATH;
expect(dbFresh).toBeTruthy();

// Point the plain db.ts binding (and every already-loaded consumer's live
// binding, notably RecipesEvaluator's) at the temp-backed shipped code.
mock.module("../src/recipes/db.ts", () => ({ ...dbFresh }));

// Plain db.ts binding == dbFresh (proves the overlay intercepts).
const dbPlain = await import("../src/recipes/db.ts");
expect(dbPlain.loadEnabledRecipes).toBe(dbFresh.loadEnabledRecipes);

// ---- temp db seeded through the PLAIN binding (what consumers see) --------
// Two enabled recipes, BOTH passable by CANDIDATE — the only difference is
// auto_start. If the per-candidate load ever re-widens, auto0 shows up in
// the result list and every assertion below screams.
dbPlain.upsertRecipe(
  "recipe:c38auto1",
  {
    version: 1,
    name: "c38auto1",
    sources: ["mig_edge"],
    gates: [
      { field: "liq_usd", op: "gte", value: 25000 },
      { field: "liq_usd", op: "lte", value: 100000 },
      { field: "holders", op: "gte", value: 500 },
      { field: "top10", op: "present" },
      { field: "creator_close", op: "present" },
    ],
    exits: {},
  } as any,
  "enabled"
);
dbPlain.upsertRecipe(
  "recipe:c38auto0",
  {
    version: 1,
    name: "c38auto0",
    sources: ["mig_edge"],
    gates: [
      { field: "liq_usd", op: "gte", value: 25000 },
      { field: "liq_usd", op: "lte", value: 100000 },
      { field: "holders", op: "gte", value: 500 },
      { field: "top10", op: "present" },
      { field: "creator_close", op: "present" },
    ],
    exits: {},
  } as any,
  "enabled"
);
dbPlain.setRecipeAutoStart("recipe:c38auto1", 1);
dbPlain.setRecipeAutoStart("recipe:c38auto0", 0);
// Seed sanity (shipped loader, both scopes) — the fixture's own
// preconditions. An OPERATOR db would carry mig_edge_runner_delay or the
// bare test_* rows; exact-set assertions make that impossible to miss.
expect(dbPlain.loadEnabledRecipes().map((r: any) => r.id).sort()).toEqual([
  "recipe:c38auto0",
  "recipe:c38auto1",
]);
expect(
  dbPlain.loadEnabledRecipes({ requireAutoStart: true }).map((r: any) => r.id)
).toEqual(["recipe:c38auto1"]);

// Shipped evaluator, loaded AFTER the mock (38b pattern): its internal
// loadEnabledRecipes binding resolves through the overlay to dbFresh.
const { RecipesEvaluator } = await import("../src/services/RecipesEvaluator.ts");

// afterAll: re-install the REAL db exports for later files (38b
// fixture-found: mock.restore() alone does not unbind mock.module).
// Lazy import inside the hook — plain db.ts is guaranteed loaded by here,
// so the snapshot is real shipped code, not a recursion trap.
afterAll(async () => {
  mock.module("../src/recipes/db.ts", () => dbFreshReal);
  rmSync(dbDir, { recursive: true, force: true });
});

// Real plain db exports captured via ?query (module eval opens no db — no
// side effect) so afterAll can re-install genuine shipped code for later
// files (no-strategy-no-buy re-mocks db.ts itself; this just avoids leaving
// OUR overlay bound if file order changes).
const dbFreshReal = { ...(await import("../src/recipes/db.ts?38creal")) };

// Passes BOTH recipes' gates (liq 25k-100k, holders >= 500, top10 +
// creator present). No source_clock_ms -> entry_delay inert (seeds set it).
const CANDIDATE = {
  mint: "C38CSCOPE11111111111111111111111111",
  symbol: "C38C",
  source: "mig_edge",
  liq_usd: 50000,
  holders: 600,
  top10_rate: 0.12,
  creator_status: "sold_out",
};

const ids = (ms: any[]) => ms.map((m: any) => m.recipeId).sort();

describe("38c composition: boot scope survives to the per-candidate load", () => {
  test("bootAutoStart (shipped evaluator + shipped loader) -> candidate sees ONLY the auto_start=1 row", () => {
    const ev = new RecipesEvaluator();
    ev.bootAutoStart();

    // Count half (the 38b fixture covered this in isolation):
    expect(ev.getEnabledCount()).toBe(1);

    // Seam half (NEVER driven before 38c): shipped evaluateCandidate must
    // agree with the boot scope, not widen back to every enabled row.
    const matches = ev.evaluateCandidate(CANDIDATE);
    expect(matches.length).toBe(1);
    expect(ids(matches)).toEqual(["recipe:c38auto1"]);
    expect(matches.every((m: any) => m.pass)).toBe(true);
  });

  test("dark boot: zero auto_start=1 rows -> bootAutoStart count 0 AND candidate [] (boots dark, locked decision)", () => {
    // Flip the last auto_start row off via the shipped setter — the exact
    // live state at the recipes-on flip (all enabled rows auto_start=0).
    dbPlain.setRecipeAutoStart("recipe:c38auto1", 0);
    try {
      const ev = new RecipesEvaluator();
      ev.bootAutoStart();

      expect(ev.getEnabledCount()).toBe(0);
      // Pre-38c this returned BOTH rows pass=true (the measured P1).
      expect(ev.evaluateCandidate(CANDIDATE)).toEqual([]);
      // Count and candidate path must never disagree — both dark here.
      expect(ev.getEnabledCount()).toBe(0);
    } finally {
      dbPlain.setRecipeAutoStart("recipe:c38auto1", 1);
    }
  });

  test("startMatching (explicit operator start) -> candidate sees BOTH enabled rows", () => {
    const ev = new RecipesEvaluator();
    ev.startMatching();

    expect(ev.getEnabledCount()).toBe(2);
    const matches = ev.evaluateCandidate(CANDIDATE);
    expect(matches.length).toBe(2);
    expect(ids(matches)).toEqual(["recipe:c38auto0", "recipe:c38auto1"]);
    expect(matches.every((m: any) => m.pass)).toBe(true);
  });

  test("bootAutoStart then restartMatching clears the remembered scope (operator override wins)", () => {
    const ev = new RecipesEvaluator();
    ev.bootAutoStart();
    expect(ids(ev.evaluateCandidate(CANDIDATE))).toEqual(["recipe:c38auto1"]);

    ev.restartMatching();
    const after = ev.evaluateCandidate(CANDIDATE);
    expect(after.length).toBe(2);
    expect(ids(after)).toEqual(["recipe:c38auto0", "recipe:c38auto1"]);
  });

  test("default instance scope = unscoped (bare startMatching behaves as pre-38c)", () => {
    // The recipes-evaluator.test.ts shape: an evaluator that never calls
    // bootAutoStart must not acquire an auto_start filter.
    const ev = new RecipesEvaluator();
    ev.startMatching();
    const matches = ev.evaluateCandidate(CANDIDATE);
    expect(ids(matches)).toEqual(["recipe:c38auto0", "recipe:c38auto1"]);
  });
});

// Side evidence (read-only): the fixture really ran against the temp file
// and never touched the operator db shape it must not see.
describe("38c fixture hygiene", () => {
  test("temp db file exists and carries exactly the seeded rows", () => {
    const d = new Database(tempDb, { readonly: true });
    const rows = d
      .prepare("SELECT id, status, auto_start FROM strategies ORDER BY id")
      .all() as any[];
    d.close();
    expect(rows).toEqual([
      { id: "recipe:c38auto0", status: "enabled", auto_start: 0 },
      { id: "recipe:c38auto1", status: "enabled", auto_start: 1 },
    ]);
  });
});

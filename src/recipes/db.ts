import Database from "better-sqlite3";
import { join } from "path";
import { existsSync, mkdirSync } from "fs";
import type { Recipe } from "./schema.ts";
import { compileRecipe, type CompiledRecipe } from "./compile.ts";

const DB_DIR = join(__dirname, "../../.eliza");
// 38B: optional path override so fixtures drive the SHIPPED migration/read
// code against a temp db (DEV-PROCESS v1.2). Production sets nothing and
// keeps the .eliza path. Read once at import — set the env before importing.
const DB_PATH = process.env.RECIPES_DB_PATH || join(DB_DIR, "recipes.db");

let db: Database.Database | null = null;

function getDb(): Database.Database {
  if (!db) {
    if (!existsSync(DB_DIR)) {
      mkdirSync(DB_DIR, { recursive: true });
    }
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.exec(`
      CREATE TABLE IF NOT EXISTS strategies (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        recipe_json TEXT NOT NULL,
        compiled_json TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'draft',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        auto_start INTEGER NOT NULL DEFAULT 0
      )
    `);
    // 38B additive migration for pre-existing dbs (PRAGMA-guarded, same
    // pattern as src/tape/decisions.ts). DEFAULT 0: a pre-38b table gains
    // the column and every existing row starts NOT auto-starting — the
    // locked decision is "it is not auto-enabled on restart"; the desk
    // boots dark unless the operator opts a strategy in via the UI.
    const cols = new Set(
      (db.prepare("PRAGMA table_info(strategies)").all() as any[]).map((c: any) => c.name)
    );
    if (!cols.has("auto_start")) {
      db.exec("ALTER TABLE strategies ADD COLUMN auto_start INTEGER NOT NULL DEFAULT 0;");
    }
  }
  return db;
}

export function upsertRecipe(id: string, recipe: Recipe, status = "draft") {
  const d = getDb();
  const compiled = compileRecipe(recipe);
  const now = Date.now();
  d.prepare(
    `INSERT INTO strategies (id, name, recipe_json, compiled_json, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       recipe_json = excluded.recipe_json,
       compiled_json = excluded.compiled_json,
       status = excluded.status,
       updated_at = excluded.updated_at`
  ).run(
    id,
    recipe.name,
    JSON.stringify(recipe),
    JSON.stringify({
      filter: compiled.filter,
      exits: compiled.exits,
      requiredFields: compiled.requiredFields,
      // 37A-2: predicates ride the blob so the live evaluator enforces every
      // gate. entry_delay_sec/size_sol are also persisted now — the evaluator
      // reads them off `compiled` but the pre-37A-2 blob never stored them.
      predicates: compiled.predicates,
      entry_delay_sec: compiled.entry_delay_sec,
      size_sol: compiled.size_sol,
      // 40A: the EvaluationPlan rides the blob (host = compiled_json, NOT a
      // SQL column — measured: strategies has no plan column and none is
      // needed; the 37A-2 blob-recompile precedent covers old rows).
      plan: compiled.plan,
    }),
    status,
    now,
    now
  );
}

// 38B scoping (locked in STATUS.md 38b Deviations — measurement-forced
// choice): `auto_start` gates WHICH enabled recipes the evaluator ever
// sees, i.e. it scopes this loader, not a separate buy-permission check.
// One visibility point means status flips, matching start, evaluation and
// counts can never disagree. requireAutoStart=true is the boot path
// (bootAutoStart + /swarm/status auto count); the manual /swarm/start path
// uses the full enabled set (operator override).
export function loadEnabledRecipes(opts: { requireAutoStart?: boolean } = {}) {
  const d = getDb();
  const where = opts.requireAutoStart
    ? "WHERE status = 'enabled' AND auto_start = 1"
    : "WHERE status = 'enabled'";
  const rows = d.prepare(
    `SELECT id, recipe_json, compiled_json, auto_start FROM strategies ${where}`
  ).all();
  return rows.map((row: any) => ({
    id: row.id,
    recipe: JSON.parse(row.recipe_json),
    compiled: hydrateCompiled(row),
    autoStart: row.auto_start,
  }));
}

// 37A-2 backward compat: blobs written before predicates existed are
// recompiled from recipe_json (stored beside the blob) rather than migrated.
// `entry_delay_sec`/`size_sol` recover the same way.
// 37B: exported for fixtures — pure over row objects, no db access.
export function hydrateCompiled(row: any): CompiledRecipe {
  const compiled = JSON.parse(row.compiled_json);
  if (
    !Array.isArray(compiled.predicates) ||
    compiled.entry_delay_sec === undefined ||
    compiled.size_sol === undefined
  ) {
    try {
      const fresh = compileRecipe(JSON.parse(row.recipe_json));
      if (!Array.isArray(compiled.predicates)) compiled.predicates = fresh.predicates;
      if (compiled.entry_delay_sec === undefined && fresh.entry_delay_sec !== undefined)
        compiled.entry_delay_sec = fresh.entry_delay_sec;
      if (compiled.size_sol === undefined && fresh.size_sol !== undefined)
        compiled.size_sol = fresh.size_sol;
    } catch {
      compiled.predicates ??= [];
    }
  }
  // 40A: pre-40a blobs carry no plan. Recover from the stored recipe_json
  // when parsable; otherwise materialize PLAN_DEFAULTS so every compiled
  // recipe HAS a plan (the consumers never default — compile.ts does).
  if (!compiled.plan || typeof compiled.plan !== "object") {
    try {
      compiled.plan = compileRecipe(JSON.parse(row.recipe_json)).plan;
    } catch {
      // Unparsable recipe_json: named defaults over the ROW ID — the same
      // `recipe:<name>` string positions.strategy_id carries (38a join).
      compiled.plan = defaultPlanForRow(row.id, compiled.size_sol);
    }
  }
  return compiled;
}

// Last-resort plan builder for an unparsable recipe_json blob.
function defaultPlanForRow(id: string, sizeSol?: number) {
  const plan: any = {
    beta: true,
    alpha: false,
    weights: { alpha: 0.45, beta: 0.55 },
    buy_threshold: 0.72,
    strategy_id: id,
  };
  if (sizeSol !== undefined) plan.size_sol = sizeSol;
  return plan;
}

export function setRecipeStatus(id: string, status: string) {
  const d = getDb();
  d.prepare("UPDATE strategies SET status = ? WHERE id = ?").run(status, id);
}

// 38B: auto_start toggle (web UI owns the flag; upsertRecipe deliberately
// never touches the column, so edits preserve it and new rows default 0).
// Takes effect at next boot (bootAutoStart) — the running matcher was
// started explicitly and keeps its full-enabled-set semantics.
export function setRecipeAutoStart(id: string, autoStart: number) {
  const d = getDb();
  d.prepare("UPDATE strategies SET auto_start = ? WHERE id = ?").run(autoStart ? 1 : 0, id);
}

export function loadRecipeById(id: string) {
  const d = getDb();
  const row = d.prepare(
    `SELECT id, recipe_json, compiled_json, status FROM strategies WHERE id = ?`
  ).get(id);
  if (!row) return null;
  return {
    id: row.id,
    recipe: JSON.parse(row.recipe_json),
    compiled: hydrateCompiled(row),
    status: row.status,
  };
}

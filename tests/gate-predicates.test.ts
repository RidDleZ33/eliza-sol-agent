// Phase 37A-2: generic gate map fixtures.
// Pure predicate engine + compile map + evaluator loop over stub facts.
// NO operator db touched (temp db / stub facts only).

import { describe, test, expect } from "bun:test";
import { compileRecipe } from "../src/recipes/compile.ts";
import {
  evalGatePredicates,
  LEGACY_HANDLED,
  buildBacktestGateFacts,
  type GatePredicate,
} from "../src/recipes/predicates.ts";
import { RecipesEvaluator, type CandidateFacts } from "../src/services/RecipesEvaluator.ts";
import { RecipeSchema, GatePredicateSchema } from "../src/recipes/schema.ts";

function compiledWith(predicates: GatePredicate[]) {
  return { filter: {}, predicates };
}

describe("compile: generic gate map", () => {
  test("every gates[] entry compiles to a predicate, value omitted when unset", () => {
    const compiled = compileRecipe({
      version: 1,
      name: "gm_map",
      sources: ["mig_edge"],
      gates: [
        { field: "liq_usd", op: "gte", value: 25000 },
        { field: "pool_age_sec", op: "lte", value: 3600 },
        { field: "top10", op: "present" },
      ],
      exits: {},
    } as any);

    expect(compiled.predicates).toEqual([
      { field: "liq_usd", op: "gte", value: 25000 },
      { field: "pool_age_sec", op: "lte", value: 3600 },
      { field: "top10", op: "present" },
    ]);
    // FilterConfig populated exactly as before (backward-compat guard).
    expect(compiled.filter.liq_min_usd).toBe(25000);
    expect(compiled.filter.top10_required).toBe(true);
  });

  test("schema: gates with gte/lte/eq require a value; present/absent do not", () => {
    expect(GatePredicateSchema.safeParse({ field: "liq_usd", op: "gte" }).success).toBe(false);
    expect(GatePredicateSchema.safeParse({ field: "liq_usd", op: "gte", value: 100 }).success).toBe(true);
    expect(GatePredicateSchema.safeParse({ field: "top10", op: "present" }).success).toBe(true);
    expect(RecipeSchema.safeParse({
      version: 1,
      name: "gm_value_required",
      sources: ["mig_edge"],
      gates: [{ field: "holders", op: "gte" }],
      exits: {},
    }).success).toBe(false);
  });

  test("unknown-field gate compiles to a predicate (no silent drop)", () => {
    const compiled = compileRecipe({
      version: 1,
      name: "gm_unknown",
      sources: ["mig_edge"],
      gates: [{ field: "mystery_field", op: "gte", value: 1 }],
      exits: {},
    } as any);
    expect(compiled.predicates.length).toBe(1);
    expect(compiled.predicates[0].field).toBe("mystery_field");
  });
});

describe("predicate engine semantics", () => {
  test("unknown field fails closed with reason", () => {
    const out = evalGatePredicates({ liq_usd: 50000 }, [
      { field: "mystery_field", op: "gte", value: 1 },
    ]);
    expect(out.pass).toBe(false);
    expect(out.reasons).toEqual(["mystery_field:unknown"]);
  });

  test("present value compares: gte/lte pass and fail with field:value reason", () => {
    const pass = evalGatePredicates({ vol_1h: 50000 }, [
      { field: "vol_1h", op: "gte", value: 10000 },
    ]);
    expect(pass.pass).toBe(true);

    const fail = evalGatePredicates({ nuke_ratio: 0.5 }, [
      { field: "nuke_ratio", op: "lte", value: 0.2 },
    ]);
    expect(fail.pass).toBe(false);
    expect(fail.reasons).toEqual(["nuke_ratio:0.5"]);
  });

  test("absent TAPE_ONLY field (nuke_ratio, vol_1h): skip + log once", () => {
    const logs: string[] = [];
    const out = evalGatePredicates(
      { liq_usd: 50000 },
      [
        { field: "nuke_ratio", op: "lte", value: 0.2 },
        { field: "vol_1h", op: "gte", value: 10000 },
      ],
      { log: (m) => logs.push(m) }
    );
    expect(out.pass).toBe(true);
    expect(logs).toEqual(["gate_unavailable:nuke_ratio", "gate_unavailable:vol_1h"]);
  });

  test("absent WIRE-LIVE field fails closed (pool_age_sec)", () => {
    const out = evalGatePredicates({ liq_usd: 50000 }, [
      { field: "pool_age_sec", op: "lte", value: 3600 },
    ]);
    expect(out.pass).toBe(false);
    expect(out.reasons).toEqual(["pool_age_sec:undefined"]);
  });

  test("pool_age_sec derives from pool_created_at_ms when direct value absent", () => {
    const now = Date.now();
    const young = evalGatePredicates({ pool_created_at_ms: now - 60_000 }, [
      { field: "pool_age_sec", op: "lte", value: 3600 },
    ]);
    expect(young.pass).toBe(true);

    const old = evalGatePredicates({ pool_created_at_ms: now - 7_200_000 }, [
      { field: "pool_age_sec", op: "lte", value: 3600 },
    ]);
    expect(old.pass).toBe(false);
  });

  test("present/absent operators", () => {
    const present = evalGatePredicates({ nuke_ratio: 0.1 }, [{ field: "nuke_ratio", op: "present" }]);
    expect(present.pass).toBe(true);

    // nuke_ratio present flips the absent op to a fail (0.1 is a real value).
    const absent = evalGatePredicates({ nuke_ratio: 0.1 }, [{ field: "nuke_ratio", op: "absent" }]);
    expect(absent.pass).toBe(false);

    // nuke_ratio absent: TAPE_ONLY skip applies before the absent op can pass.
    const logs: string[] = [];
    const skipped = evalGatePredicates({}, [{ field: "nuke_ratio", op: "absent" }], {
      log: (m) => logs.push(m),
    });
    expect(skipped.pass).toBe(true);
    expect(logs).toEqual(["gate_unavailable:nuke_ratio"]);
  });

  test("eq compares via the gate-field -> fact-key map (creator_close -> creator_status)", () => {
    const pass = evalGatePredicates({ creator_status: "sold_out" }, [{ field: "creator_close", op: "eq", value: "sold_out" }], { skip: LEGACY_HANDLED });
    expect(pass.pass).toBe(true);
    const fail = evalGatePredicates({ creator_status: "holding" }, [{ field: "creator_close", op: "eq", value: "sold_out" }], { skip: LEGACY_HANDLED });
    expect(fail.pass).toBe(false);
    expect(fail.reasons).toEqual(["creator_close:holding"]);
  });

  test("LEGACY_HANDLED skip prevents double-firing on filter-owned gates", () => {
    // liq_usd:gte is owned by FilterConfig on the live path; the generic
    // loop must skip it, and facts here have no liq at all.
    const out = evalGatePredicates({ mint: "m" }, [{ field: "liq_usd", op: "gte", value: 25000 }], {
      skip: LEGACY_HANDLED,
    });
    expect(out.pass).toBe(true);
    // Without the skip, the same predicate fails closed on absent liq.
    const unskipped = evalGatePredicates({ mint: "m" }, [{ field: "liq_usd", op: "gte", value: 25000 }]);
    expect(unskipped.pass).toBe(false);
    // An unhandled op on a legacy field (liq eq) is NOT skipped — no silent drop.
    const unhandledOp = evalGatePredicates({ liq_usd: 30000 }, [{ field: "liq_usd", op: "eq", value: 29000 }], {
      skip: LEGACY_HANDLED,
    });
    expect(unhandledOp.pass).toBe(false);
  });
});

describe("RecipesEvaluator loop over predicates (stub facts, no db)", () => {
  // evaluateOneRecipe is private; drive it through a cast so the loop
  // semantics are testable without the operator recipes.db.
  function one(facts: CandidateFacts, compiled: any, logs?: string[]) {
    const ev = new RecipesEvaluator();
    const log = logs ? (m: string) => logs.push(m) : undefined;
    return (ev as any).evaluateOneRecipe(facts, compiled, log);
  }

  test("pool_age gate passes fresh pool, fails stale pool", () => {
    const fresh = one({ mint: "m", pool_created_at_ms: Date.now() - 60_000 }, compiledWith([{ field: "pool_age_sec", op: "lte", value: 3600 }]));
    expect(fresh.pass).toBe(true);

    const stale = one({ mint: "m", pool_created_at_ms: Date.now() - 24 * 3600_000 }, compiledWith([{ field: "pool_age_sec", op: "lte", value: 3600 }]));
    expect(stale.pass).toBe(false);
    expect(stale.reasons[0]).toMatch(/^pool_age_sec:/);
  });

  test("vol_1h present-pass / absent-skip+log", () => {
    const logs: string[] = [];
    const pass = one({ mint: "m", vol_1h: 150000 }, compiledWith([{ field: "vol_1h", op: "gte", value: 100000 }]), logs);
    expect(pass.pass).toBe(true);
    expect(logs.length).toBe(0);

    const skip = one({ mint: "m" }, compiledWith([{ field: "vol_1h", op: "gte", value: 100000 }]), logs);
    expect(skip.pass).toBe(true);
    expect(skip.reasons.length).toBe(0);
    expect(logs).toEqual(["gate_unavailable:vol_1h"]);
  });

  test("nuke_ratio present-fails on breach; absent skips with log", () => {
    const logs: string[] = [];
    const fail = one({ mint: "m", nuke_ratio: 0.9 }, compiledWith([{ field: "nuke_ratio", op: "lte", value: 0.2 }]), logs);
    expect(fail.pass).toBe(false);
    expect(fail.reasons).toEqual(["nuke_ratio:0.9"]);

    const skip = one({ mint: "m" }, compiledWith([{ field: "nuke_ratio", op: "lte", value: 0.2 }]), logs);
    expect(skip.pass).toBe(true);
    expect(logs).toEqual(["gate_unavailable:nuke_ratio"]);
  });

  test("unknown-field gate fails closed inside the evaluator loop", () => {
    const out = one({ mint: "m" }, compiledWith([{ field: "mystery_field", op: "gte", value: 1 }]));
    expect(out.pass).toBe(false);
    expect(out.reasons).toEqual(["mystery_field:unknown"]);
  });

  test("entry_delay still short-circuits before predicates", () => {
    const compiled = {
      filter: {},
      predicates: [{ field: "pool_age_sec", op: "lte", value: 3600 }],
      entry_delay_sec: 300,
    };
    const out = one({ mint: "m", source_clock_ms: Date.now() }, compiled);
    expect(out.pass).toBe(false);
    expect(out.reasons[0]).toMatch(/^entry_delay:/);
  });
});

describe("backtest gate facts (parity inputs)", () => {
  test("age from tick pair_created_at_ms at the gate moment; nulls stay absent", () => {
    const clock = 1_000_000;
    const entry = clock + 300_000; // clock + delay
    const facts = buildBacktestGateFacts({
      entryObservedAtMs: entry,
      clockMs: clock,
      tickPairCreatedAtMs: clock,
      liqUsd: 50000,
      vol1hUsd: null, // null column -> absent
      nukeRatio: null,
    });
    expect(facts.pool_age_sec).toBe(300);
    expect(facts.liq_usd).toBe(50000);
    expect("vol_1h" in facts).toBe(false);
    expect("nuke_ratio" in facts).toBe(false);

    // The absent TAPE_ONLY fields skip; age is enforced. Same engine.
    const logs: string[] = [];
    const out = evalGatePredicates(
      facts,
      [
        { field: "pool_age_sec", op: "lte", value: 3600 },
        { field: "vol_1h", op: "gte", value: 10000 },
        { field: "nuke_ratio", op: "lte", value: 0.2 },
      ],
      { skip: LEGACY_HANDLED, log: (m) => logs.push(m) }
    );
    expect(out.pass).toBe(true);
    expect(logs).toEqual(["gate_unavailable:vol_1h", "gate_unavailable:nuke_ratio"]);
  });

  test("age falls back to migration clock when tick column null", () => {
    const facts = buildBacktestGateFacts({
      entryObservedAtMs: 2_000_000,
      clockMs: 1_000_000,
      tickPairCreatedAtMs: null,
    });
    expect(facts.pool_age_sec).toBe(1000);
  });
});

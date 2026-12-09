import { describe, test, expect } from "bun:test";
import { RecipeSchema } from "../src/recipes/schema.ts";
import { compileRecipe } from "../src/recipes/compile.ts";
import { hydrateCompiled } from "../src/recipes/db.ts";
import { INGREDIENTS } from "../src/recipes/ingredients.ts";

// 37B: the `rules` recipe field is CUT (0/7 authored strategies used it,
// zero production callers of evaluateRules, 3 of 4 rule actions had no
// executor primitive). These fixtures pin the two contracts the cut
// depends on:
//   1. legacy recipe_json that still carries `rules` LOADS (zod default
//      behavior strips unknown/removed keys — it does not reject);
//   2. nothing on the load path (compile, hydrate, catalog) advertises or
//      requires the field anymore.

const LEGACY_RECIPE = {
  version: 1,
  name: "legacy_with_rules",
  sources: ["mig_edge"],
  gates: [
    { field: "liq_usd", op: "gte", value: 25000 },
    { field: "holders", op: "gte", value: 500 },
  ],
  exits: { tp_pct: 50, stop_pct: 15 },
  rules: [
    { trigger: "timer", every_sec: 3600, action: "set_aside", params: { pct: 10 } },
    { trigger: "pnl", threshold: 100, action: "transfer" },
  ],
  meta: { description: "pre-37B row shape" },
};

describe("37B rules cut — legacy tolerance", () => {
  test("schema accepts a legacy recipe carrying rules and strips the key", () => {
    const parsed = RecipeSchema.parse(LEGACY_RECIPE);
    expect(parsed.name).toBe("legacy_with_rules");
    // zod default (non-strict) object strips keys absent from the schema:
    // old recipes load, and nothing downstream can accidentally consume rules.
    expect("rules" in parsed).toBe(false);
  });

  test("schema accepts rules with the old full sub-shape and with junk values", () => {
    expect(() =>
      RecipeSchema.parse({ ...LEGACY_RECIPE, rules: [] })
    ).not.toThrow();
    expect(() =>
      RecipeSchema.parse({ ...LEGACY_RECIPE, rules: [{ nonsense: true }] })
    ).not.toThrow();
    // any value shape survives — the key is unknown to the schema now, so
    // even `null` is stripped rather than validated
    expect(() => RecipeSchema.parse({ ...LEGACY_RECIPE, rules: null })).not.toThrow();
  });

  test("compileRecipe ignores a rules key on the input (pass-through removed)", () => {
    const compiled = compileRecipe(LEGACY_RECIPE as any);
    expect(compiled.rules).toBeUndefined();
    // gates still compile through the generic predicate engine (37A-2)
    expect(compiled.predicates.length).toBe(2);
    expect(compiled.filter.liq_min_usd).toBe(25000);
    expect(compiled.filter.holders_min).toBe(500);
  });

  test("hydrateCompiled accepts a legacy blob that still stores rules", () => {
    // Blobs written pre-37B persisted rules inside compiled_json. Extra keys
    // are inert on read: hydrate must not throw and must still recover the
    // 37A-2 fields from recipe_json.
    const legacyCompiled = {
      filter: { liq_min_usd: 25000, holders_min: 500, top10_required: false, creator_required: false },
      exits: { tp_pct: 50, stop_pct: 15 },
      rules: [{ trigger: "timer", action: "set_aside" }],
      requiredFields: ["liq_usd", "holders"],
    };
    const row = {
      id: "legacy-1",
      compiled_json: JSON.stringify(legacyCompiled),
      recipe_json: JSON.stringify(LEGACY_RECIPE),
    };
    const compiled = hydrateCompiled(row);
    expect(Array.isArray(compiled.predicates)).toBe(true);
    expect(compiled.predicates.length).toBe(2);
  });

  test("ingredients catalog no longer advertises rule vocabulary", () => {
    const ing = INGREDIENTS as any;
    expect(ing.rule_triggers).toBeUndefined();
    expect(ing.rule_actions).toBeUndefined();
    // exit/gate surfaces untouched
    expect(ing.exit_keys.length).toBe(6);
    expect(ing.gate_fields.length).toBe(7);
  });
});

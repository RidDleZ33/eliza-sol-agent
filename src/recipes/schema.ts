import { z } from "zod";

// 37A-2: the gate shape IS the predicate shape. compile.ts maps gates[] 1:1
// onto CompiledRecipe.predicates; this schema is the single source of the
// contract (zod-refined so an op that needs a value cannot ship without one).
export const GateOpSchema = z.enum(["gte", "lte", "eq", "present", "absent"]);
export type GateOp = z.infer<typeof GateOpSchema>;

export const GatePredicateSchema = z
  .object({
    field: z.string().min(1),
    op: GateOpSchema,
    value: z.union([z.number(), z.string(), z.boolean()]).optional(),
  })
  .refine((g) => (g.op === "gte" || g.op === "lte" || g.op === "eq") && g.value === undefined ? false : true, {
    message: "op gte/lte/eq requires a value",
  });
export type GatePredicateInput = z.infer<typeof GatePredicateSchema>;

export const RecipeSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  sources: z.array(z.enum(["mig_edge", "ds_profile", "ds_boost", "custom"])),
  gates: z.array(GatePredicateSchema),
  exits: z.object({
    tp_pct: z.number().optional(),
    stop_pct: z.number().optional(),
    trail_pct: z.number().optional(),
    clock_sec: z.number().optional(),
    stall_sec: z.number().optional(),
    pool_drop_pct: z.number().optional(),
  }),
  // 37B: `rules` cut (0/7 authored strategies used it; 0 production callers
  // of evaluateRules; 3 of 4 actions had no executor primitive). Existing
  // recipe_json rows may still carry the key — zod's default strip drops it
  // silently, so old recipes keep loading. Do not re-add without a locked
  // decision (see STATUS.md 37b).
  entry_delay_sec: z.number().optional(),
  size_sol: z.number().optional(),
  // 40A (locked decision "recipe = policy, gamma = signature"): the
  // EvaluationPlan policy block. EVERY field optional; the compiled plan
  // materializes defaults equal to the exact pre-40a committee behavior
  // (beta on, alpha off, weights 0.45/0.55, threshold 0.72) — boot identity.
  plan: z
    .object({
      beta: z.boolean().optional(),
      alpha: z.boolean().optional(),
      weights: z
        .object({
          alpha: z.number().min(0).max(1).optional(),
          beta: z.number().min(0).max(1).optional(),
        })
        .optional(),
      buy_threshold: z.number().min(0).max(1).optional(),
    })
    .optional(),
  meta: z.record(z.any()).optional(),
});

export type Recipe = z.infer<typeof RecipeSchema>;

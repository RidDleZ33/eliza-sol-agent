import type { Recipe } from "./schema.ts";
import type { GatePredicate } from "./predicates.ts";
import { predicatesFromGates } from "./predicates.ts";

export interface FilterConfig {
  liq_min_usd?: number;
  liq_max_usd?: number;
  holders_min?: number;
  top10_required: boolean;
  creator_required: boolean;
  // Future: nuke_ratio_max, etc.
}

export interface ExitConfig {
  tp_pct?: number;
  stop_pct?: number;
  trail_pct?: number;
  clock_sec?: number;
  stall_sec?: number;
  pool_drop_pct?: number;
}

export interface CompiledRecipe {
  id: string;
  name: string;
  sources: string[];
  filter: FilterConfig;
  exits: ExitConfig;
  // 37B: `rules` field cut — schema no longer carries it; legacy blobs that
  // still store `rules` are ignored on hydrate (extra key, harmless).
  requiredFields: string[];
  // Phase 37A-2: every gates[] entry compiled to a checkable predicate.
  // FilterConfig remains populated exactly as before (backward compat);
  // predicates are the generic mechanism evaluators + backtest consume.
  predicates: GatePredicate[];
  entry_delay_sec?: number;
  size_sol?: number;
  recipe: Recipe;
}

const DEFAULT_FILTER: FilterConfig = {
  liq_min_usd: undefined,
  liq_max_usd: undefined,
  holders_min: undefined,
  top10_required: false,
  creator_required: false,
};

function applyGate(filter: FilterConfig, gate: any): void {
  const { field, op, value } = gate;

  switch (field) {
    case "liq_usd":
      if (op === "gte") filter.liq_min_usd = value;
      if (op === "lte") filter.liq_max_usd = value;
      break;
    case "holders":
      if (op === "gte") filter.holders_min = value;
      break;
    case "top10":
      if (op === "present") filter.top10_required = true;
      break;
    case "creator_close":
      if (op === "present") filter.creator_required = true;
      break;
    default:
      // Unknown/extra fields are enforced by the generic predicate list,
      // not by FilterConfig — nothing is silently dropped anymore.
      break;
  }
}

export function compileRecipe(recipe: Recipe): CompiledRecipe {
  const filter = { ...DEFAULT_FILTER };

  for (const gate of recipe.gates ?? []) {
    applyGate(filter, gate);
  }

  const exits: ExitConfig = {};
  if (recipe.exits.tp_pct !== undefined) exits.tp_pct = recipe.exits.tp_pct;
  if (recipe.exits.stop_pct !== undefined) exits.stop_pct = recipe.exits.stop_pct;
  if (recipe.exits.trail_pct !== undefined) exits.trail_pct = recipe.exits.trail_pct;
  if (recipe.exits.clock_sec !== undefined) exits.clock_sec = recipe.exits.clock_sec;
  if (recipe.exits.stall_sec !== undefined) exits.stall_sec = recipe.exits.stall_sec;
  if (recipe.exits.pool_drop_pct !== undefined)
    exits.pool_drop_pct = recipe.exits.pool_drop_pct;

  const result: CompiledRecipe = {
    id: `recipe:${recipe.name}`,
    name: recipe.name,
    sources: recipe.sources,
    filter,
    exits,
    requiredFields: recipe.gates.map((g) => g.field),
    predicates: predicatesFromGates(recipe.gates ?? []),
    recipe,
  };
  if (recipe.entry_delay_sec !== undefined) {
    result.entry_delay_sec = recipe.entry_delay_sec;
  }
  if (recipe.size_sol !== undefined) {
    result.size_sol = recipe.size_sol;
  }
  return result;
}

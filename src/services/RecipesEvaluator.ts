import { loadEnabledRecipes, setRecipeStatus } from "../recipes/db.ts";
import { logger } from "./LoggerService.ts";
import {
  evalGatePredicates,
  LEGACY_HANDLED,
  type GateLog,
} from "../recipes/predicates.ts";

export interface CandidateFacts {
  mint: string;
  symbol?: string;
  source?: string;
  liq_usd?: number;
  holders?: number;
  top10_rate?: number;
  creator_status?: string;
  // 37A-2/37A-3 (37a-1 decision table): pool age is WIRE-LIVE. The watcher
  // sets pool_created_at_ms from the migration complete clock (== tape
  // pair_created_at_ms, parity by construction — NOT the token's
  // created_timestamp, see 37a-2 architect review). nuke/vol stay optional
  // — absent on the live payload (measured 0/660) until a source exists.
  pool_created_at_ms?: number;
  pool_age_sec?: number;
  vol_1h?: number;
  nuke_ratio?: number;
  // Source clock (migration/complete ts) for entry_delay enforcement.
  source_clock_ms?: number;
}

export interface RecipeMatch {
  recipeId: string;
  pass: boolean;
  reasons: string[];
  sizeSol?: number;
  // 40A: the recipe's compiled EvaluationPlan rides the match so the watcher's
  // candidate feed (and fixtures) can pin the policy without a second load.
  // Optional-typed: bare CompiledRecipe fixtures predating 40a hydrate to a
  // plan, but evaluateCandidate tolerates a compiled without one.
  plan?: any;
}

export class RecipesEvaluator {
  private matching: boolean = false;
  private enabledCount: number = 0;
  // 38C (P1 fix, 38b architect review): the evaluator REMEMBERS its load
  // scope. Before this, bootAutoStart() scoped only the boot COUNT while
  // evaluateCandidate() re-loaded unscoped per candidate — a dark boot
  // (zero auto_start=1) still bought through any ENABLED recipe at the
  // flip. reloadEnabled stays the ONE visibility point (38b Deviations
  // rationale stands); the scope is now an instance property so the count
  // and the per-candidate load can never disagree. Default = unscoped: a
  // bare `new RecipesEvaluator()` behaves exactly as before 38C.
  private requireAutoStart: boolean = false;

  constructor() {}

  // 38B: boot path. Only auto_start=1 enabled recipes are loaded — the
  // locked decision is "recipes are not auto-enabled on restart; if none
  // auto-start, the desk boots dark." Scoping lives in loadEnabledRecipes
  // (one visibility point, see STATUS.md 38b Deviations).
  bootAutoStart() {
    this.matching = true;
    this.requireAutoStart = true;
    this.enabledCount = this.reloadEnabled({ requireAutoStart: true }).length;
    logger.info("RECIPES", "bootAutoStart", "Recipe evaluation enabled for auto_start strategies", { count: this.enabledCount });
  }

  // Manual/explicit start (UI /swarm/start): the full enabled set, the
  // operator is turning matching on by hand — auto_start does not gate an
  // explicit on-switch.
  startMatching() {
    this.matching = true;
    this.requireAutoStart = false;
    this.enabledCount = this.reloadEnabled().length;
    logger.info("RECIPES", "startMatching", "Recipe evaluation loop enabled", { count: this.enabledCount });
  }

  stopMatching() {
    this.matching = false;
    logger.info("RECIPES", "stopMatching", "Recipe evaluation loop disabled");
  }

  restartMatching() {
    const was = this.matching;
    this.matching = false;
    if (was) {
      this.matching = true;
    }
    // 38C: an explicit operator restart reloads the FULL enabled set — the
    // remembered scope is cleared in lockstep with startMatching so the
    // per-candidate reload agrees with this count.
    this.requireAutoStart = false;
    this.enabledCount = this.reloadEnabled().length;
    logger.info("RECIPES", "restartMatching", "Recipe evaluation loop restarted", { count: this.enabledCount });
  }

  isMatching() {
    return this.matching;
  }

  /** 39d-3: honest scope introspection for the UI — which set the
   * per-candidate load is using right now. "auto_start" = the 38c boot/
   * hot-flip scope; "all_enabled" = explicit startMatching/restartMatching
   * override; "off" = matcher stopped. */
  matcherScope(): "auto_start" | "all_enabled" | "off" {
    if (!this.matching) return "off";
    return this.requireAutoStart ? "auto_start" : "all_enabled";
  }

  getEnabledCount() {
    return this.enabledCount;
  }

  private reloadEnabled(opts: { requireAutoStart?: boolean } = {}): any[] {
    try {
      return loadEnabledRecipes(opts);
    } catch (e: any) {
      logger.error("RECIPES", "loadEnabledRecipes", "Failed to load enabled recipes", { error: e.message });
      return [];
    }
  }

  evaluateCandidate(facts: CandidateFacts): RecipeMatch[] {
    if (!this.matching) return [];

    // 38C: the per-candidate load carries the remembered scope — after
    // bootAutoStart() a dark boot (no auto_start=1 rows) evaluates against
    // [] instead of every enabled recipe (the P1 the 38b review measured).
    const recipes = this.reloadEnabled({ requireAutoStart: this.requireAutoStart });
    if (recipes.length === 0) {
      logger.warn("RECIPES", "evaluateCandidate", "No enabled recipes to evaluate", { mint: facts.mint });
      return [];
    }

    const results: RecipeMatch[] = [];

    // Locked TAPE-ONLY semantics: gate_unavailable logs once per candidate
    // (per field), not once per recipe.
    const loggedUnavailable = new Set<string>();
    const gateLog: GateLog = (msg, meta) => {
      const field = meta?.field as string | undefined;
      if (field && loggedUnavailable.has(field)) return;
      if (field) loggedUnavailable.add(field);
      logger.info("RECIPES", "evaluateCandidate", msg, { mint: facts.mint, ...meta });
    };

    for (const { id, compiled } of recipes) {
      const { pass, reasons } = this.evaluateOneRecipe(facts, compiled, gateLog);
      results.push({
        recipeId: id,
        pass,
        reasons,
        sizeSol: compiled.size_sol,
        plan: compiled.plan,
      });
    }

    return results;
  }

  private evaluateOneRecipe(
    facts: CandidateFacts,
    compiled: any,
    gateLog?: GateLog
  ): { pass: boolean; reasons: string[] } {
    const filter = compiled.filter;
    const reasons: string[] = [];

    // PHASE 31A: Entry delay enforcement. Recipe decides how long to wait
    // after the source clock before evaluating. Watcher no longer enforces
    // a hardcoded cool-off on the recipe path.
    if (compiled.entry_delay_sec !== undefined && compiled.entry_delay_sec > 0 && facts.source_clock_ms !== undefined) {
      const elapsedMs = Date.now() - facts.source_clock_ms;
      const delayMs = compiled.entry_delay_sec * 1000;
      if (elapsedMs < delayMs) {
        const remainingSec = Math.ceil((delayMs - elapsedMs) / 1000);
        reasons.push(`entry_delay:${remainingSec}s`);
        return { pass: false, reasons };
      }
    }

    if (filter.liq_min_usd !== undefined && (facts.liq_usd === undefined || facts.liq_usd < filter.liq_min_usd)) {
      reasons.push(`liq:${facts.liq_usd}`);
      return { pass: false, reasons };
    }

    if (filter.liq_max_usd !== undefined && (facts.liq_usd === undefined || facts.liq_usd > filter.liq_max_usd)) {
      reasons.push(`liq:${facts.liq_usd}`);
      return { pass: false, reasons };
    }

    if (filter.holders_min !== undefined && (facts.holders === undefined || facts.holders < filter.holders_min)) {
      reasons.push(`holders:${facts.holders}`);
      return { pass: false, reasons };
    }

    if (filter.top10_required && (facts.top10_rate === undefined)) {
      reasons.push("top10");
      return { pass: false, reasons };
    }

    if (filter.creator_required && (facts.creator_status === undefined)) {
      reasons.push("creator");
      return { pass: false, reasons };
    }

    // PHASE 37A-2: generic gate map. Every compiled predicate runs over the
    // facts; (field,op) pairs already enforced by the FilterConfig block
    // above are skipped so behavior is identical for existing strategies.
    // Absent TAPE_ONLY values (nuke_ratio, vol_1h) log once and skip;
    // anything else absent fails closed. Unknown fields fail closed too.
    if (Array.isArray(compiled.predicates) && compiled.predicates.length > 0) {
      const outcome = evalGatePredicates(
        facts as unknown as Record<string, unknown>,
        compiled.predicates,
        { skip: LEGACY_HANDLED, log: gateLog }
      );
      if (!outcome.pass) {
        return { pass: false, reasons: outcome.reasons };
      }
    }

    return { pass: true, reasons };
  }
}

export const recipesEvaluator = new RecipesEvaluator();
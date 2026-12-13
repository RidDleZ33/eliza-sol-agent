// Phase 39d-3: the hot-reload reconciler — the FIRST consumer of the
// `configUpdated` event (measured at open: zero subscribers existed before
// this file; the 39d-1 event was emitted into the void).
//
// Contract (NEXT-PROMPT item 1): when a plane key changes, live consumers
// RESCHEDULE instead of waiting for a restart:
//   INGESTION_INTERVAL_MS      -> beta/alpha evaluation loop (index.ts
//                                 setInterval handle was orphaned pre-fix)
//   POSITION_CHECK_INTERVAL_MS -> position manager check loop (restart via
//                                 the shipped stop()/start() seam)
//   INGEST_* flags             -> watcher registration + start/stop through
//                                 IngestionManager's register/start/stop
//                                 surface (the ctor registered ONCE from an
//                                 env snapshot pre-fix)
//   RECIPES_ENABLED            -> HOT flip through bootAutoStart() (the
//                                 38c scoping decision: a hot re-enable
//                                 scopes like BOOT — auto_start=1 only —
//                                 NOT the full enabled set, which belongs
//                                 to startMatching/restartMatching)
//
// Keys whose consumers are per-request (DRY_RUN_MODE, KILL_SWITCH,
// MAX_TRADE_SIZE_SOL, LLM_*, EXIT_CLOCK_SEC, ...) need no scheduling here —
// their readers already hit the cache every call. Keys whose consumers are
// boot-cached daemons (LOG_LEVEL_*, tape process) honestly keep their
// restart badge.
//
// Design notes:
// - Every interval read goes through getNumberSafe: a config-plane read
//   failure re-schedules at the env snapshot (fail-safe = pre-39d-2
//   behavior), never crashes the loop.
// - The watcher sync reads the plane flag first, falls back to the env
//   snapshot — the SAME effective-value pattern as effectiveSolRpcUrl
//   (plane wins; env is bootstrap-only; no copies in either direction,
//   39d-2 locked decision (4)).
// - Re-scheduling is idempotent: interval handles are cleared before every
//   re-arm, watcher start/stop guarded by the started set.
import { configService } from "./ConfigService.ts";
import { ingestionManager } from "./ingestion/IngestionManager.ts";
import { positionManagerService } from "./PositionManagerService.ts";
import { recipesEvaluator } from "./RecipesEvaluator.ts";
import { logger } from "./LoggerService.ts";
import { evaluateBetaContract } from "../evaluators/BetaContractEvaluator.ts";
import { requestAlphaTick } from "../evaluators/AlphaNarrativeEvaluator.ts";
import { getIngestionInterval, isTruthyFlag } from "../utils/env.ts";
import type { ConfigKey } from "./ConfigService.ts";

// The interval keys the reconciler owns. Adding a hot-schedulable loop =
// one entry here + one branch in apply().
const INTERVAL_KEYS = ["INGESTION_INTERVAL_MS", "POSITION_CHECK_INTERVAL_MS"] as const;
// The full INGEST_* plane set. 39d-4 (item 2): PARITY — every
// SOURCE_REGISTRY flag now has a ConfigKey, so every feed flip is hot;
// the pre-fix comment "INGEST_MIGRATION_EDGE, BOOSTS, PROFILES keep the
// env snapshot + RESTART PENDING badge until they join the plane" is now
// obsolete (they joined). Boot stays identical because each new key seeds
// via flagSeed(env ?? the engine's OWN registry default) — Deviation
// 39d-3 (a) discipline, pinned in tests/hot-config-39d4.test.ts.
// 39d-4: exported so a fixture can assert PARITY STRUCTURALLY against the
// engine's own sourceRegistry() — the two hand-enumerated lists (here and
// app.ts FEED_FLAGS) are what let a flag be hot-but-unwritable twice.
export const INGEST_FLAG_KEYS: ConfigKey[] = [
  "INGEST_DEXSCREENER_LATEST",
  "INGEST_DEXSCREENER_TRENDING",
  "INGEST_DEXSCREENER_TRENDING_BULLISH",
  "INGEST_BIRDEYE_TRENDING",
  "INGEST_BIRDEYE_NEW_LISTING",
  "INGEST_BIRDEYE_TOP_TRADERS",
  "INGEST_PHANTOM",
  "INGEST_MIGRATION_EDGE",
  "INGEST_DEXSCREENER_BOOSTS",
  "INGEST_DEXSCREENER_PROFILES",
];

export interface ReconcilerDeps {
  // Injectable so fixtures drive a fresh manager/evaluator against temp
  // state (the 38c constructor-injection pattern) without touching the
  // live singletons' scheduling. Defaults = the live desk's singletons.
  manager?: any;
  positionManager?: any;
  recipes?: any;
  // Beta/alpha invocation seam (fixtures count real fires; production
  // wires the shipped evaluators).
  runBeta?: () => Promise<unknown>;
  runAlpha?: () => void;
}

export class ConfigReconciler {
  private cs: any;
  private manager: any;
  private positionManager: any;
  private recipes: any;
  private runBeta: () => Promise<unknown>;
  private runAlpha: () => void;

  private evalTimer: ReturnType<typeof setInterval> | null = null;
  private evalMs: number | null = null;
  private running = false;
  // Watchers this reconciler STARTED (stop is only issued for these — a
  // boot-started watcher owned by index.ts is never double-stopped).
  private startedWatchers = new Set<string>();
  // Test/audit trail: every action taken, in order, machine-readable.
  private actions: string[] = [];

  constructor(cs: any, deps: ReconcilerDeps = {}) {
    this.cs = cs ?? configService;
    this.manager = deps.manager ?? ingestionManager;
    this.positionManager = deps.positionManager ?? positionManagerService;
    this.recipes = deps.recipes ?? recipesEvaluator;
    this.runBeta = deps.runBeta ?? (() => evaluateBetaContract({ logger, getService: () => null, emitEvent: () => {} } as any));
    this.runAlpha = deps.runAlpha ?? (() => requestAlphaTick());
  }

  /** Start the live loops + subscribe. Safe to call once per process. */
  start() {
    if (this.running) return;
    this.running = true;
    this.scheduleEvalLoop();
    this.cs.on("configUpdated", (e: { key: ConfigKey; value: string }) => this.apply(e.key));
    logger.info("CONFIG", "ConfigReconciler", "reconciler online (configUpdated consumer)", {
      intervalMs: this.evalMs,
      hot_keys: [...INTERVAL_KEYS, ...INGEST_FLAG_KEYS, "RECIPES_ENABLED"],
    });
  }

  /** Timer hygiene (fixtures + future shutdown): clears owned intervals. */
  stop() {
    if (this.evalTimer) {
      clearInterval(this.evalTimer);
      this.evalTimer = null;
      this.evalMs = null;
    }
    this.running = false;
  }

  /** Boot-time snapshot log only: flags whose plane row disagrees with the
   * env snapshot the ctor registered from = pending watcher sync (honest
   * visibility until an applyAll() or a write lands). */
  reportBootDivergence() {
    const diverging = this.watchersNeedingSync();
    if (diverging.length) {
      logger.warn("CONFIG", "ConfigReconciler", "watcher registration differs from the plane (reconcile pending)", {
        pending: diverging,
      });
    }
  }

  /** Full pass: reschedule loops + sync watcher registration to current
   * plane/env state. Called on every relevant change; exposed for boot
   * reconciliation and fixtures. */
  applyAll() {
    this.scheduleEvalLoop();
    this.syncWatchers();
    this.reconcileRecipes();
  }

  /** Apply one key's consequence (event handler body — fixtures drive the
   * shipped event, this is the shipped seam). */
  apply(key: string) {
    if ((INTERVAL_KEYS as readonly string[]).includes(key)) {
      if (key === "INGESTION_INTERVAL_MS") {
        if (this.running) this.scheduleEvalLoop();
        this.rescheduleWatchers();
      } else {
        this.restartPositionLoop();
      }
      return;
    }
    if (INGEST_FLAG_KEYS.includes(key as ConfigKey)) {
      this.syncWatchers();
      return;
    }
    if (key === "RECIPES_ENABLED") {
      this.reconcileRecipes();
      return;
    }
  }

  // ---- beta/alpha loop ---------------------------------------------------

  private scheduleEvalLoop() {
    const ms = this.cs.getNumberSafe("INGESTION_INTERVAL_MS", getIngestionInterval());
    if (this.evalTimer && this.evalMs === ms) return; // no-op unless changed
    if (this.evalTimer) clearInterval(this.evalTimer);
    this.evalTimer = setInterval(() => {
      void this.runBeta().catch((e: any) => logger.error("BETA", "ConfigReconciler", "Beta evaluator error", { error: e.message }));
      this.runAlpha();
    }, ms);
    const changedFrom = this.evalMs;
    this.evalMs = ms;
    this.actions.push(`eval_loop:${changedFrom ?? "boot"}->${ms}`);
    if (changedFrom !== null) {
      logger.info("CONFIG", "ConfigReconciler", "beta/alpha loop rescheduled", { from_ms: changedFrom, to_ms: ms });
    }
  }

  /** Push a cadence change into already-running watchers whose next fire
   * re-reads the cache (the mig_edge/boosts/profiles class reschedules per
   * cycle on its own; a full restart honors the new delay for ALL). */
  private rescheduleWatchers() {
    for (const name of this.manager.watcherNames()) {
      const w = this.manager.getWatcher(name);
      if (typeof w?.restart === "function") {
        w.restart();
        this.actions.push(`watcher_restart:${name}`);
      }
    }
  }

  // ---- position manager loop ----------------------------------------------

  private restartPositionLoop() {
    try {
      // Shipped seam: stop() clears the interval, start() re-arms reading
      // POSITION_CHECK_INTERVAL_MS from the cache. checkPositions swallows
      // its own errors, so an immediate fire is safe.
      this.positionManager.stop();
      this.positionManager.start();
      this.actions.push("position_loop:restarted");
      logger.info("CONFIG", "ConfigReconciler", "position check loop restarted at new cadence", {
        intervalMs: this.cs.getNumberSafe("POSITION_CHECK_INTERVAL_MS", 5000),
      });
    } catch (e: any) {
      logger.error("CONFIG", "ConfigReconciler", "position loop restart failed", { error: e.message });
    }
  }

  // ---- watcher registration ------------------------------------------------

  /** spec.flag's effective enable state: plane row wins; env snapshot is
   * the bootstrap fallback (same precedence as every 39d consumer). */
  effectiveFlag(spec: { flag: string; defaults?: Record<string, string> }): boolean {
    try {
      if (this.cs.get(spec.flag as ConfigKey) !== undefined) {
        return this.cs.getBoolean(spec.flag as ConfigKey);
      }
    } catch {
      // key not on the plane: env class below. (39d-4: every SOURCE_REGISTRY
      // flag now HAS a key, so this is the defensive path, not the parity
      // gap it was pre-39d-4 — the fixture pins both directions anyway.)
    }
    const raw = process.env[spec.flag] ?? spec.defaults?.[spec.flag];
    return isTruthyFlag(raw);
  }

  watchersNeedingSync(): string[] {
    const pending: string[] = [];
    for (const spec of this.manager.sourceRegistry()) {
      const on = this.effectiveFlag(spec);
      const registered = this.manager.hasWatcher(spec.source);
      if (on !== registered) pending.push(`${spec.source}:${on ? "register+start" : "stop+unregister"}`);
    }
    return pending;
  }

  syncWatchers() {
    for (const spec of this.manager.sourceRegistry()) {
      const on = this.effectiveFlag(spec);
      const registered = this.manager.hasWatcher(spec.source);
      if (on && !registered) {
        try {
          const w = spec.create();
          // Registered under the CANONICAL spec.source key (three watchers'
          // .name disagree with their source id — the boot path keys the
          // same way since 39d-3).
          this.manager.registerWatcher(w, spec.source);
          if (this.running) {
            w.start();
            this.startedWatchers.add(spec.source);
          }
          this.actions.push(`watcher_register:${spec.source}`);
          logger.info("CONFIG", "ConfigReconciler", `watcher registered live (flag flipped ON on the plane)`, { source: spec.source });
        } catch (e: any) {
          logger.error("CONFIG", "ConfigReconciler", `watcher register failed for ${spec.source}`, { error: e.message });
        }
      } else if (!on && registered) {
        try {
          const w = this.manager.getWatcher(spec.source);
          // stop() unconditionally — a watcher started by index.ts at boot
          // must have its interval cleared too (stop() is idempotent; the
          // startedWatchers set only guards START, never stop).
          if (w) w.stop();
          this.startedWatchers.delete(spec.source);
          this.manager.unregisterWatcher(spec.source);
          this.actions.push(`watcher_unregister:${spec.source}`);
          logger.info("CONFIG", "ConfigReconciler", `watcher stopped + unregistered (flag flipped OFF on the plane)`, { source: spec.source });
        } catch (e: any) {
          logger.error("CONFIG", "ConfigReconciler", `watcher stop failed for ${spec.source}`, { error: e.message });
        }
      }
    }
  }

  // ---- RECIPES_ENABLED hot flip (38c scoping survives) ---------------------

  reconcileRecipes() {
    const on = this.cs.getBooleanSafe("RECIPES_ENABLED", false);
    const matching = !!this.recipes.isMatching();
    if (on === matching) return;
    if (on) {
      // 38c locked decision, enforced on the HOT path (39d-3 prompt):
      // re-enable scopes like BOOT (auto_start=1 only). startMatching() —
      // the full enabled set — remains the explicit /swarm/start override.
      this.recipes.bootAutoStart();
      this.actions.push("recipes:hot_on(scoped=bootAutoStart)");
      logger.info("RECIPES", "ConfigReconciler", "RECIPES_ENABLED hot flip ON — scoped like boot (auto_start only)", {
        count: this.recipes.getEnabledCount(),
      });
    } else {
      this.recipes.stopMatching();
      this.actions.push("recipes:hot_off");
      logger.info("RECIPES", "ConfigReconciler", "RECIPES_ENABLED hot flip OFF — matcher stopped");
    }
  }

  // ---- introspection (fixtures + future /debug surfaces) --------------------

  getActions(): string[] {
    return [...this.actions];
  }
  getEvalMs(): number | null {
    return this.evalMs;
  }
  isRunning(): boolean {
    return this.running;
  }
}

// The live desk's reconciler singleton (index.ts boots it; fixtures build
// fresh instances with injected seams — the 38c constructor-injection
// pattern). Constructor reads nothing at import time beyond the singleton
// bindings, so importing this module is side-effect-free for tests.
export const configReconciler = new ConfigReconciler(configService);

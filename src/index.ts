import { requestAlphaTick } from "./evaluators/AlphaNarrativeEvaluator.ts";
import { app } from "./web/app.ts";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "fs";
import { evaluateBetaContract } from "./evaluators/BetaContractEvaluator.ts";
import { tradeExecutionService } from "./services/TradeExecutionService.ts";
import { recipesEvaluator } from "./services/RecipesEvaluator.ts";
import { evaluateGammaConsensus } from "./evaluators/GammaConsensusEvaluator.ts";
import { crashRecoveryService } from "./services/CrashRecoveryService.ts";
import { positionManagerService } from "./services/PositionManagerService.ts";
import { env, ingestFlag, getDexscreenerTrendingPeriod, getBirdeyeApiKey, getIngestionInterval, getMaxTradeSizeSol } from "./utils/env.ts";
import { configService } from "./services/ConfigService.ts";
import { configReconciler } from "./services/ConfigReconciler.ts";
import { ingestionManager } from "./services/ingestion/IngestionManager.ts";
import { telegramAdminBot } from "./services/TelegramAdminBot.ts";
import { watchlistService } from "./services/WatchlistService.ts";
import { logger } from "./services/LoggerService.ts";
import { runInterlock } from "./boot/interlock.ts";
import { getHouseSolBalance, getHouseKeypair } from "./utils/wallet.ts";
import { tier, can } from "./entitlements/tier.ts";
import { loadEnabledRecipes } from "./recipes/db.ts";

let shuttingDown = false;

const PIDFILE = "/tmp/ridsolbot.pid";

function takePidfile() {
  if (existsSync(PIDFILE)) {
    const old = Number(readFileSync(PIDFILE, "utf8").trim());
    if (old && old !== process.pid) {
      try {
        process.kill(old, 0); // still alive
        console.error(`[pidfile] another desk is already running (pid ${old}); exiting`);
        process.exit(0);
      } catch {
        // stale pidfile
      }
    }
  }
  writeFileSync(PIDFILE, String(process.pid));
  const cleanup = () => {
    try {
      unlinkSync(PIDFILE);
    } catch {}
  };
  process.on("exit", cleanup);
  process.on("SIGINT", () => {
    cleanup();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(0);
  });
}

takePidfile();

// Ops: daily swarm.log rotation, keep 3 dated copies (no cron on this box;
// swarm.sh rotation was start-only + mv-into-live-handle broken). Copy-then-
// truncate is safe for the shell `>>` writer; see src/utils/logrotate.ts.
import { rotateAtStartIfOversized, startLogRotation } from "./utils/logrotate.ts";
{
  const logPath = `${process.cwd()}/swarm.log`;
  rotateAtStartIfOversized(logPath); // legacy >1MB-at-boot move, kept
  startLogRotation({
    logPath,
    onRotated: (r) =>
      logger.info("CONFIG", "logrotate", "rotated", {
        copy: r.copyPath,
        pruned: r.pruned.length,
      }),
  });
}

async function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info("CONFIG", "Index", "Received shutdown signal", { signal });

  try {
    logger.info("CONFIG", "Index", "Stopping ingestion services...");
    ingestionManager.stop();

    logger.info("CONFIG", "Index", "Stopping position manager...");
    positionManagerService.stop();

    logger.info("CONFIG", "Index", "Closing watchlist database...");
    watchlistService.close();

    try {
      const timestamp = new Date().toISOString();
      const message = `AI Committee War Room Stopped
Time: ${timestamp}
Signal: ${signal}`;
      await telegramAdminBot.sendToChat(message);
      logger.info("TELEGRAM", "Index", "Shutdown notification sent to Telegram");
    } catch (e) {
      logger.warn("TELEGRAM", "Index", "Telegram notification failed", { error: e.message });
    }

    logger.info("CONFIG", "Index", "Graceful shutdown complete");
  } catch (e) {
    logger.error("CONFIG", "Index", "Error during shutdown", { error: e.message });
  } finally {
    process.exit(0);
  }
}

/**
 * Phase 0E: Boot services directly without ElizaOS.
 * Alpha uses src/llm/LlmClient.ts (OpenAI-compatible endpoint).
 * ElizaOS boot is opt-in via ELIZA_BOOT=1 (not yet implemented in this slice).
 */

// Adapter: Eliza-style single-string logs -> LoggerService four-slot API
function adaptLog(level: "info"|"warn"|"error"|"debug") {
  return (...args: any[]) => {
    // Detect Eliza-style (single string) vs proper four-slot call
    if (typeof args[0] === "string" && args.length >= 3 && typeof args[1] === "string") {
      // Already (category, component, message, extra?) - pass through
      (logger as any)[level](...args);
      return;
    }
    // Eliza-style: single message string
    const raw = args[0];
    const text = typeof raw === "string" ? raw : String(raw ?? "");
    // Match evaluator prefix specifically to avoid false positives (e.g. "ALPHA_PASSED" in Beta msg)
    let cat: "ALPHA"|"BETA"|"GAMMA"|"CONFIG" = "CONFIG";
    let comp = "Runtime";
    if (/^\[?(?:alpha|Alpha)/i.test(text)) { cat = "ALPHA"; comp = "ALPHA"; }
    else if (/^\[?(?:beta|Beta)/i.test(text)) { cat = "BETA"; comp = "BETA"; }
    else if (/^\[?(?:gamma|Gamma)/i.test(text)) { cat = "GAMMA"; comp = "GAMMA"; }
    // Handle extra: if second arg is object use as extra, else wrap
    let extra: Record<string, unknown> | undefined;
    if (args.length > 1) {
      if (typeof args[1] === "object" && args[1] !== null && !(args[1] instanceof Error)) {
        extra = args[1] as Record<string, unknown>;
      } else if (args[1] instanceof Error) {
        extra = { error: args[1].message ?? String(args[1]) };
      } else {
        extra = { detail: args[1] };
      }
    }
    (logger as any)[level](cat, comp, text, extra);
  };
}

// Stub runtime for evaluators that expect a runtime object
const stubRuntime = {
  logger: {
    info: adaptLog("info"),
    warn: adaptLog("warn"),
    error: adaptLog("error"),
    debug: adaptLog("debug")
  },
  getService: () => null,
  emitEvent: () => {}
};

async function main() {
  logger.info("CONFIG", "Index", "Initializing AI Committee (Phase 0E: services-only boot)...");

  // 39d-1: persisted-override boot load. MUST precede every consumer read
  // (interlock, crash recovery, TES gate, PMS, web). Env defaults were set
  // at module import; a persisted config_settings row now WINS (fixes the
  // 39a "the persistence is a lie" finding). Failures fall back to defaults
  // with a warn — a corrupt plane must not brick the desk.
  await configService.init();

  // 39d-2: absorb the legacy settings.db llm_* store into the plane
  // (user decision 2026-12-11: migrate the operator rows; idempotent,
  // plane-wins, legacy rows stay as historic data). MUST run after init()
  // (a plane row written by a previous run must not be clobbered) and
  // before any ai.ts request can read the plane.
  try {
    await configService.migrateLlmSettings();
  } catch (e: any) {
    logger.warn("CONFIG", "Index", "llm_* absorb failed (non-fatal)", { error: e.message });
  }

  // 39d-1 (carries 39b-1): the mode for the whole boot comes from the
  // cache — single source, both directions, persisted seed honored.
  const paperMode = configService.getBoolean("DRY_RUN_MODE");
  logger.info("RUN_MODE", "Index", `boot mode: ${paperMode ? "PAPER (DRY_RUN)" : "LIVE"}`, {
    source: "config_settings DRY_RUN_MODE (persisted wins; env = first-run seed only)"
  });
  // 39d-3 honesty fix (39d-2 review thread (i)): the boot line must print
  // the EFFECTIVE endpoint — what ai.ts/LlmClient will actually call —
  // i.e. the plane value with the env fallback noted, not the env value
  // while the plane silently wins.
  {
    let llmUrl = "";
    let llmModel = "";
    let llmSource = "";
    try {
      llmUrl = configService.getString("LLM_BASE_URL");
      llmModel = configService.getString("LLM_MODEL");
      llmSource = "plane (LLM_BASE_URL/LLM_MODEL)";
    } catch { /* fall through to env below */ }
    if (!llmUrl) {
      llmUrl = env.OPENAI_BASE_URL || env.OLLAMA_BASE_URL || "";
      llmModel = env.MODEL_NAME || llmModel;
      llmSource = "env fallback (plane read empty)";
    }
    logger.info("CONFIG", "Index", "LLM configuration (effective)", { url: llmUrl, model: llmModel, source: llmSource });
  }

  // Phase 0F: boot interlock — compute and log mode, fail closed on LIVE if checks fail
  const interlock = runInterlock();

  // Phase 24F: house balance check (live only)
  let houseBalance: number | null = null;
  let balanceLabel = "Wallet: check failed";
  if (!paperMode) {
    houseBalance = await getHouseSolBalance();
    if (houseBalance === null) {
      logger.warn("EXECUTION", "Index", "house balance check failed");
    } else {
      const kp = getHouseKeypair();
      logger.info("EXECUTION", "Index", "[boot] house balance", { balance: houseBalance, pubkey: kp?.publicKey.toBase58() });
      balanceLabel = `Wallet: ${houseBalance.toFixed(4)} SOL`;
      if (houseBalance === 0) {
        logger.warn("EXECUTION", "Index", "wallet unfunded");
      } else if (houseBalance < getMaxTradeSizeSol()) {
        logger.warn("EXECUTION", "Index", "balance below max trade size");
      }
    }
  }

  // Phase 5A: entitlement gate — operator runs executor; lower tiers exit here
  if (!can("run_executor")) {
    logger.info("CONFIG", "Index", `entitlement tier ${tier()} cannot run executor; exiting`);
    process.exit(0);
  }

  // Run crash recovery before starting watchers
  try {
    await crashRecoveryService.reconcilePositions();
  } catch (e) {
    logger.error("CONFIG", "Index", "Crash recovery error", { error: e.message });
  }

  // Start position manager for auto-exit rules
  // PHASE 25B: Evaluate candidates through enabled recipes when flag is set (default off)
  // 38B: boot now scopes to auto_start=1 recipes (bootAutoStart). Locked
  // decision: recipes are never auto-enabled on restart — if no enabled
  // recipe carries auto_start=1 the desk boots DARK for this source
  // (watcher buys nothing, see maybeBuy no_strategy). The UI's /swarm/start
  // still starts the full enabled set (explicit operator override).
  // 39d-1: the boot gate moved from `process.env.RECIPES_ENABLED === "1"`
  // to the cache. The persisted UI/env-seeded value wins AT BOOT (and the
  // seed accepts both `1` and `true` spellings — the measured footgun was
  // launchers writing `true` while the boot read demanded `1`). The HOT
  // flip (start/stop watchers without restart) remains 39d-3's reconciler.
  const recipesEnabled = configService.getBoolean("RECIPES_ENABLED");
  if (recipesEnabled) {
    recipesEvaluator.bootAutoStart();
    logger.info("RECIPES", "Index", "evaluating auto_start recipes", { count: recipesEvaluator.getEnabledCount() });
  } else {
    logger.info("RECIPES", "Index", "recipe system disabled (RECIPES_ENABLED false at boot)");
  }

  positionManagerService.start();

  tradeExecutionService.runtime = stubRuntime;

  // Phase 9C: Start Telegram Admin Bot BEFORE ingestion so /start works immediately
  // and boot message has a working destination. Don't block on launch() (poll loop).
  const hasToken = !!process.env.TELEGRAM_BOT_TOKEN;
  const hasChat = !!(process.env.TELEGRAM_TELEMETRY_CHAT_ID || process.env.TELEGRAM_ADMIN_CHAT_ID);
  if (hasToken && hasChat) {
    try {
      telegramAdminBot.start().then(async () => {
        const timestamp = new Date().toISOString();
        const modeLabel = configService.getBoolean("DRY_RUN_MODE") ? "DRY_RUN" : "LIVE";
        const message = `AI Committee War Room Started\nTime: ${timestamp}\n\nAgents: Alpha, Beta, Gamma\nMonitoring Solana ecosystem\nConsensus room active\nMode: ${modeLabel}\n${balanceLabel}`;
        try {
          await telegramAdminBot.sendToChat(message);
          logger.info("TELEGRAM", "Index", "Startup notification sent to Telegram");
        } catch (e) {
          logger.warn("TELEGRAM", "Index", "Startup notification failed", { error: e.message });
        }
      }).catch((e) => {
        logger.warn("TELEGRAM", "Index", "Telegram admin bot failed", { error: e.message });
      });
      logger.info("TELEGRAM", "Index", `telegram started (async) token=${hasToken} chat=${hasChat}`);
    } catch (e) {
      logger.warn("TELEGRAM", "Index", "Telegram admin bot failed", { error: e.message });
    }
  } else {
    logger.info("TELEGRAM", "Index", `telegram skipped token=${hasToken} chat=${hasChat}`);
  }

  // Phase 8D/8F: Beta first, then Alpha via requestAlphaTick (single-flight)
  // 39d-2 (carries 39b-6): beta/alpha loop cadence follows the cache too
  // (set at boot after init(), so a persisted row already wins here).
  // 39d-3: the interval handle no longer dies in the void — the loop is
  // owned by ConfigReconciler, which reschedules it when
  // INGESTION_INTERVAL_MS changes on the plane (the pre-fix setInterval
  // handle was never cleared, so a hot change moved only the watchers,
  // never beta/alpha).
  const evalInterval = configService.getNumberSafe("INGESTION_INTERVAL_MS", getIngestionInterval());
  logger.info("ALPHA", "Index", `eval intervalMs=${evalInterval}`);
  configReconciler.start();

  logger.info("CONFIG", "Index", "Scheduling Gamma evaluator (every 30s)");
  setInterval(async () => {
    try {
      await evaluateGammaConsensus(stubRuntime);
    } catch (e) {
      logger.error("CONFIG", "Index", "Gamma evaluator error", { error: e.message });
    }
  }, 30000);

  // Start ingestion services
  ingestionManager.start();

  // 39d-3: apply the full plane-vs-runtime state once at boot, AFTER the
  // ctor/env-snapshot watchers have started (plane rows win: a flag ON on
  // the plane but OFF in env registers+starts its watcher here; the
  // reverse stops+unregisters). 38c boot-scoping is enforced inside
  // reconcileRecipes.
  configReconciler.applyAll();
  configReconciler.reportBootDivergence();

  // Phase 9C: fire initial ticks after ingest is live — Beta first, then Alpha via requestAlphaTick
  // Don't await the 810-row drain; let it run on next interval tick.
  logger.info("CONFIG", "Index", "Firing initial evaluator ticks (post-ingest)");
  void evaluateBetaContract(stubRuntime).catch((e) => {
    logger.error("BETA", "Index", "Initial Beta error", { error: e.message });
  });
  requestAlphaTick();
  void evaluateGammaConsensus(stubRuntime).catch((e) => {
    logger.error("GAMMA", "Index", "Initial Gamma error", { error: e.message });
  });

  // Phase 6D/7B: boot visibility — log exactly which sources are enabled
  const dsLatest = ingestFlag("INGEST_DEXSCREENER_LATEST") ? "ON" : "OFF";
  const dsTrending = ingestFlag("INGEST_DEXSCREENER_TRENDING") ? "ON" : "OFF";
  const period = getDexscreenerTrendingPeriod();
  const bullish = ingestFlag("INGEST_DEXSCREENER_TRENDING_BULLISH") ? "ON" : "OFF";
  let birdeyeLabel = "OFF";
  if (ingestFlag("INGEST_BIRDEYE_TRENDING")) {
    birdeyeLabel = getBirdeyeApiKey() ? "ON" : "NO_KEY";
  }
  // Phase 7B: new_listing replaces dead DexScreener /tokens/latest/v1 (404)
  let newListingLabel = "OFF";
  if (ingestFlag("INGEST_BIRDEYE_NEW_LISTING")) {
    newListingLabel = getBirdeyeApiKey() ? "ON" : "NO_KEY";
  }
  const phantom = ingestFlag("INGEST_PHANTOM") ? "ON" : "OFF";
  logger.info("INGESTION", "Index", `ingest sources: ds_latest=${dsLatest} ds_trending=${dsTrending} period=${period} bullish=${bullish} birdeye=${birdeyeLabel} new_listing=${newListingLabel} phantom=${phantom}`);

  logger.info("CONFIG", "Index", "AI Committee services initialized.");

  // PHASE 26A: Web API - same-process Hono server on port 3000
  // 39d-3: WEB_TOKEN is read per-request by the app's middleware via
  // configService.effectiveWebToken() (plane wins, .env fallback —
  // lockout-safe by construction). No boot snapshot is captured here
  // anymore, so the /setup/connection write is genuinely hot.
  const WEB_PORT = parseInt(process.env.WEB_PORT || "3000", 10);
  const WEB_HOST = process.env.WEB_HOST || "127.0.0.1";
  const webServer = Bun.serve({
    fetch: app.fetch,
    port: WEB_PORT,
    hostname: WEB_HOST,
  });
  logger.info("WEB", "Index", `web API listening on ${WEB_HOST}:${WEB_PORT}`);

  // Register shutdown handlers
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("uncaughtException", (err) => {
    logger.error("CONFIG", "Index", "Uncaught exception", { error: err.message });
    shutdown("uncaughtException");
  });
  process.on("unhandledRejection", (reason) => {
    logger.error("CONFIG", "Index", "Unhandled promise rejection", { reason: String(reason) });
  });

  await new Promise(() => {});
}

main().catch(console.error);


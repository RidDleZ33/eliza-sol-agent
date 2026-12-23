import { Hono } from "hono";
import { RecipeSchema } from "../recipes/schema.ts";
import { upsertRecipe, setRecipeStatus, setRecipeAutoStart } from "../recipes/db.ts";
import { recipesEvaluator } from "../services/RecipesEvaluator.ts";
import { can } from "../entitlements/tier.ts";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { resetSessionPnl } from "../execution/risk.ts";
import { join } from "path";
import { aiRouter } from "./ai.ts";
import { llmComplete } from "../llm/LlmClient.ts";
import { aggregateBook } from "../services/TradeBookService.ts";
import { watchlistService } from "../services/WatchlistService.ts";
import { getHouseSolBalance, getHouseKeypair } from "../utils/wallet.ts";
import { tradeExecutionService } from "../services/TradeExecutionService.ts";
// 39e: /swarm/status kill_switch mirrors the SHIPPED gate (killSwitchOn =
// plane cache OR env fail-safe), the 39d-1 single-source rule 39a pinned
// for dry_run — the UI must never show "off" while the gate halts buys.
import { killSwitchOn } from "../execution/risk.ts";
// 39d-1: isDryRun() no longer read here — the desk/status routes mirror
// tradeExecutionService.paperMode() (persisted cache is the single source).
import { getMaxTradeSizeSol, getMaxDeployedSol, getMaxDailyLossSol } from "../utils/env.ts";
import { configService } from "../services/ConfigService.ts";
import { loadRecipeById } from "../recipes/db.ts";
import { cuRouter } from "./cu.ts";
import { referralRouter } from "./referral.ts";
import { getSetting, setSetting, getAllSettings, upsertSettings } from "../services/SettingsService.ts";
import { INGREDIENTS } from "../recipes/ingredients.ts";
import { logger } from "../services/LoggerService.ts";

export const app = new Hono();

// Static files for UI (Bun-compatible)
const PUBLIC_DIR = join(process.cwd(), "src", "web", "public");

app.get("/", (c) => {
  return c.redirect("/ui");
});

app.get("/ui", async (c) => {
  const filePath = join(PUBLIC_DIR, "index.html");
  try {
    if (!existsSync(filePath)) {
      return c.body("Not found", 404);
    }
    const file = Bun.file(filePath);
    const arrayBuf = await file.arrayBuffer();
    return c.body(new Uint8Array(arrayBuf), 200, { "Content-Type": "text/html" });
  } catch (e: any) {
    return c.body(`Error: ${e.message}`, 500);
  }
});

app.get("/ui/*", async (c) => {
  const path = c.req.path;
  const filename = path.replace("/ui/", "");
  const filePath = join(PUBLIC_DIR, filename);
  try {
    if (!existsSync(filePath)) {
      return c.body("Not found", 404);
    }
    const file = Bun.file(filePath);
    const ext = filename.split(".").pop() || "";
    let contentType = "text/html";
    if (ext === "js") contentType = "application/javascript";
    else if (ext === "css") contentType = "text/css";
    else if (ext === "json") contentType = "application/json";
    else if (ext === "png") contentType = "image/png";
    else if (ext === "jpg" || ext === "jpeg") contentType = "image/jpeg";
    const arrayBuf = await file.arrayBuffer();
    return c.body(new Uint8Array(arrayBuf), 200, { "Content-Type": contentType });
  } catch (e: any) {
    return c.body(`Error: ${e.message}`, 500);
  }
});

// Auth middleware: if WEB_TOKEN is set, require Bearer header. With NO
// token the API is open — and "open" means open on the BIND ADDRESS, which
// is 127.0.0.1 ONLY BY DEFAULT (index.ts: WEB_HOST = process.env.WEB_HOST ||
// "127.0.0.1"); the operator box sets WEB_HOST=0.0.0.0 (measured
// /proc environ), so an untokened desk is LAN- and internet-exposed.
// 39f item 3: pre-fix this line claimed "Otherwise open on 127.0.0.1 only"
// as if the bind guaranteed it; the bind DEFAULTS there at most.
// 39d-3: the token is read PER REQUEST via effectiveWebToken() — plane
// wins, .env is the bootstrap fallback. Until a /setup/connection write
// persists a plane row, effectiveWebToken() === process.env.WEB_TOKEN, so
// the boot posture is byte-identical to the old module-constant snapshot;
// after a write the new token is live on the very next request (the
// lockout-safety rule: the operator already holds the value they typed).
app.use("*", (c, next) => {
  const webToken = configService.effectiveWebToken();
  if (webToken) {
    // 39e item 2a: the auth-exempt set is EXPLICIT, not registration-order
    // luck. (a) The static subtree /ui/* and the bare /ui dashboard shell
    // — the HTML holds no secrets since rpc_url got masked (39d-4), and
    // pre-fix /ui escaped auth only because its route is registered above
    // this middleware. (b) POST /setup/connection — the adoption/reset path
    // for the token: requiring the token to set the token is a
    // chicken-and-egg lockout (measured pre-39e: 401 without header).
    // 39f item 2a closes the over-broad half: the exemption is now
    // METHOD-strict (POST only — GET /setup/connection is gated like every
    // other data route) and the handler REQUIRES auth for every connection
    // key other than web_token (an unauthenticated LAN client could
    // otherwise rewrite RPC_HOST — the 39e review finding). A web_token
    // overwrite stays header-free: it is a reset the operator can always
    // undo from this same browser. Everything else stays gated.
    if (c.req.path.startsWith("/ui/") || c.req.path === "/ui") {
      return next();
    }
    if (c.req.method === "POST" && c.req.path === "/setup/connection") {
      return next();
    }
    const auth = c.req.header("Authorization");
    if (auth !== `Bearer ${webToken}`) {
      return c.json({ ok: false, error: "unauthorized" }, 401);
    }
  }
  return next();
});

// Dev process management endpoints
const PIDFILE = "/tmp/ridsolbot.pid";

function getPidfileOwner() {
  try {
    if (existsSync(PIDFILE)) {
      return Number(readFileSync(PIDFILE, "utf8").trim());
    }
  } catch {}
  return null;
}

function listDeskProcesses() {
  try {
    const result = Bun.spawnSync(
      ["ps", "aux"]
    );
    const output = new TextDecoder().decode(result.stdout);
    const lines = output.split("\n").filter(
      (l) => l.includes("src/index.ts") || l.includes("backtest-worker")
    );
    return lines.map((line) => {
      const parts = line.trim().split(/\s+/);
      return { pid: Number(parts[1]), command: line.trim() };
    });
  } catch (e) {
    console.error("listDeskProcesses error:", e);
    return [];
  }
}

app.get("/dev/processes", async (c) => {
  try {
    const pidfileOwner = getPidfileOwner();
    const processes = listDeskProcesses();
    return c.json({
      ok: true,
      current_pid: process.pid,
      pidfile_owner: pidfileOwner,
      processes: processes
        .map((p) => ({
          pid: p.pid,
          command: p.command,
          is_pidfile_owner: p.pid === pidfileOwner,
          is_current: p.pid === process.pid,
        }))
        .filter((p) => !p.command.includes("grep")),
    });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

app.post("/dev/kill", async (c) => {
  try {
    const body = await c.req.json();
    const killed: number[] = [];

    if (body.all) {
      const pidfileOwner = getPidfileOwner();
      const processes = listDeskProcesses();
      for (const p of processes) {
        if (p.pid !== process.pid && p.pid !== pidfileOwner) {
          try {
            process.kill(p.pid, "SIGTERM");
            killed.push(p.pid);
          } catch {}
        }
      }
    } else if (body.pid) {
      try {
        process.kill(body.pid, "SIGTERM");
        killed.push(body.pid);
      } catch {}
    }

    return c.json({ ok: true, killed });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

app.post("/dev/restart", async (c) => {
  try {
    const body = await c.req.json();

    // Kill all other matching processes
    if (!body.keep_others) {
      const pidfileOwner = getPidfileOwner();
      const processes = listDeskProcesses();
      for (const p of processes) {
        if (p.pid !== process.pid && p.pid !== pidfileOwner) {
          try {
            process.kill(p.pid, "SIGTERM");
          } catch {}
        }
      }
    }

    // Clear old pidfile and restart flag so next process starts fresh
    try { Bun.unlinkSync(PIDFILE); } catch {}
    try { Bun.unlinkSync("/tmp/ridsolbot_restart"); } catch {}

    // Spawn a detached shell that waits for the old process to release the port
    // then execs the desk. Sleep gives the old process time to exit and free the port.
    // 39d-4 (item 3): the honesty fix. Re-execing process.argv inherits the
    // PARENT's launch line, so under `bun --watch src/index.ts >> swarm.log.1`
    // the child LOSES --watch and the log redirect (Deviation 39d-3 (b) —
    // that is how the ledger's PID 13049 died). Two supported postures now:
    //   - RESTART_CMD (env) set: exec THAT exact command, so an operator
    //     whose launch line carries --watch + the redirect keeps the
    //     supervisor and the log (the fixed-command option the 39d-4 prompt
    //     allowed).
    //   - Unset: argv re-exec, and the response says plainly it is a BARE
    //     relaunch (`supervisor:false` + `degraded:true` + the message).
    // boot_at_ms on /setup/summary stays the only proof either way.
    const restartCmd = (process.env.RESTART_CMD || "").trim();
    const cmd = restartCmd
      ? "sleep 1; exec " + restartCmd
      : "sleep 1; exec " + process.argv.map(a => `'${a.replace(/'/g, "'\\''")}'`).join(" ");
    const child = Bun.spawn(["sh", "-c", cmd], {
      cwd: process.cwd(),
      stdio: ["ignore", "ignore", "ignore"],
      detached: true,
    });
    child.unref();

    const resp = c.json({
      ok: true,
      message: restartCmd
        ? "restarting via RESTART_CMD (supervisor preserved)"
        : "relaunching BARE from the current argv: --watch and any log redirect of the parent are NOT preserved (set RESTART_CMD to your full launch line to keep them)",
      supervisor: !!restartCmd,
      degraded: !restartCmd,
      shell_pid: child.pid,
    });
    setTimeout(() => process.exit(0), 100);
    return resp;
  } catch (e: any) {
    // Spawn failed — leave current process running and report error
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Health
app.get("/health", (c) => {
  return c.json({ ok: true, ts: Date.now() });
});

// Strategies list
app.get("/strategies", (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  try {
    const db = join(process.cwd(), ".eliza", "recipes.db");
    if (!existsSync(db)) {
      return c.json({ ok: true, strategies: [] });
    }
    const Database = require("better-sqlite3");
    const d = new Database(db);
    // 38B: auto_start rides the list so the UI can render the boot toggle.
    const rows = d.prepare("SELECT id, name, status, auto_start, updated_at FROM strategies ORDER BY updated_at DESC").all();
    d.close();
    return c.json({ ok: true, strategies: rows });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Create strategy
app.post("/strategies", async (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const body = await c.req.json();
  const result = RecipeSchema.safeParse(body);
  if (!result.success) {
    return c.json({ ok: false, error: result.error.errors }, 400);
  }
  try {
    upsertRecipe(`recipe:${body.name}`, body, "draft");
    return c.json({ ok: true, id: `recipe:${body.name}`, status: "draft" });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Export strategy as shareable JSON
app.get("/strategies/:id/export", (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const id = c.req.param("id");
  try {
    const db = join(process.cwd(), ".eliza", "recipes.db");
    if (!existsSync(db)) {
      return c.json({ ok: false, error: "database not found" }, 404);
    }
    const Database = require("better-sqlite3");
    const d = new Database(db);
    const row = d.prepare("SELECT id, name, recipe_json FROM strategies WHERE id = ?").get(id);
    d.close();
    if (!row) {
      return c.json({ ok: false, error: "not found" }, 404);
    }
    const recipe = JSON.parse(row.recipe_json);
    const exported = {
      schema_version: 1,
      exported_at: new Date().toISOString(),
      name: row.name,
      recipe: recipe,
    };
    return c.json(exported);
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Import strategy from shareable JSON
app.post("/strategies/import", async (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const body = await c.req.json();
  try {
    if (!body.recipe) {
      return c.json({ ok: false, error: "missing 'recipe' field in import payload" }, 400);
    }
    const result = RecipeSchema.safeParse(body.recipe);
    if (!result.success) {
      return c.json({ ok: false, error: result.error.errors }, 400);
    }
    const id = `recipe:${body.recipe.name}`;
    // Check if exists; if enabled and not overwrite, reject
    const db = join(process.cwd(), ".eliza", "recipes.db");
    if (existsSync(db)) {
      const Database = require("better-sqlite3");
      const d = new Database(db);
      const existing = d.prepare("SELECT status FROM strategies WHERE id = ?").get(id);
      d.close();
      if (existing && existing.status === "enabled" && !body.overwrite) {
        return c.json({ ok: false, error: "strategy already enabled; pass overwrite:true to replace" }, 400);
      }
    }
    upsertRecipe(id, body.recipe, body.overwrite ? "enabled" : "draft");
    return c.json({ ok: true, id, imported: true });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Get strategy
app.get("/strategies/:id", (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const id = c.req.param("id");
  try {
    const db = join(process.cwd(), ".eliza", "recipes.db");
    if (!existsSync(db)) {
      return c.json({ ok: false, error: "database not found" }, 404);
    }
    const Database = require("better-sqlite3");
    const d = new Database(db);
    const row = d.prepare("SELECT id, name, status, created_at, updated_at, recipe_json FROM strategies WHERE id = ?").get(id);
    d.close();
    if (!row) {
      return c.json({ ok: false, error: "not found" }, 404);
    }
    row.recipe = JSON.parse(row.recipe_json);
    delete row.recipe_json;
    return c.json({ ok: true, strategy: row });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Enable strategy
app.post("/strategies/:id/enable", (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const id = c.req.param("id");
  try {
    setRecipeStatus(id, "enabled");
    recipesEvaluator.restartMatching();
    return c.json({ ok: true, id, status: "enabled" });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Disable strategy
app.post("/strategies/:id/disable", (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const id = c.req.param("id");
  try {
    setRecipeStatus(id, "draft");
    recipesEvaluator.restartMatching();
    return c.json({ ok: true, id, status: "draft" });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// 38B: auto_start toggle — persists the strategy across restarts.
// No restartMatching(): the flag scopes the BOOT load (bootAutoStart) only;
// the running matcher was started explicitly and keeps enabled-set
// semantics until restart (see STATUS.md 38b Deviations for the scoping
// measurement). Takes effect at next boot.
app.post("/strategies/:id/auto-start", async (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  const id = c.req.param("id");
  try {
    const body = await c.req.json().catch(() => ({} as any));
    const on = body.auto_start === undefined ? true : !!body.auto_start;
    setRecipeAutoStart(id, on ? 1 : 0);
    return c.json({ ok: true, id, auto_start: on });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Backtest (non-blocking, job polling)
const BACKTEST_JOBS = new Map<string, any>();

app.post("/backtest", async (c) => {
  if (!can("run_backtest")) {
    return c.json({ ok: false, error: "requires run_backtest entitlement" }, 403);
  }
  const body = await c.req.json();
  const jobId = `bt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  BACKTEST_JOBS.set(jobId, { status: "running", started_at: Date.now(), progress: "", log: "" });

  // Run backtest in background task
  const windowHours = body.window_hours;
  runBacktestJob(jobId, body.recipe_id, windowHours, body.verbose, body.overrides);

  return c.json({ ok: true, job_id: jobId });
});

app.get("/backtest/:id", (c) => {
  const jobId = c.req.param("id");
  const job = BACKTEST_JOBS.get(jobId);
  if (!job) {
    return c.json({ ok: false, error: "job not found" }, 404);
  }
  return c.json({ ok: true, job: job });
});

function runBacktestJob(jobId: string, recipeId: string, windowHours?: number, verbose?: boolean, overrides?: object) {
  const hours = windowHours || 6;
  // overrides can be an object or an array of objects (sweep)
  const overridesArg = overrides ? JSON.stringify(overrides) : "";
  (async () => {
    try {
      const proc = Bun.spawn(
        ["bun", "src/tape/backtest-worker.ts", String(recipeId), String(hours), verbose ? "1" : "0", overridesArg],
        { cwd: process.cwd(), stdout: "pipe", stderr: "pipe" }
      );

      const decoder = new TextDecoder();
      let stdout = "";
      let stderr = "";

      const processLine = (line: string) => {
        if (line.startsWith("[backtest]")) {
          const job = BACKTEST_JOBS.get(jobId);
          if (job) {
            job.progress = line;
            job.log += line + "\n";
          }
        }
      };

      // Read stdout line by line for progress
      for await (const chunk of proc.stdout) {
        const text = decoder.decode(chunk);
        stdout += text;
        const lines = text.split("\n");
        for (let i = 0; i < lines.length - 1; i++) {
          if (lines[i].trim()) processLine(lines[i].trim());
        }
      }
      // Process any final partial line
      const finalLines = stdout.split("\n");
      const lastLine = finalLines[finalLines.length - 1];
      if (lastLine.trim()) processLine(lastLine.trim());

      for await (const chunk of proc.stderr) {
        stderr += decoder.decode(chunk);
      }

      const code = await proc.exited;
      if (code !== 0) {
        BACKTEST_JOBS.set(jobId, {
          status: "error",
          error: stderr.trim() || `worker exited ${code}`,
          log: BACKTEST_JOBS.get(jobId)?.log || "",
          completed_at: Date.now(),
        });
        return;
      }
      const lines = stdout.trim().split("\n");
      const jsonLine = lines.filter(l => l.trim().startsWith("{")).pop();
      if (!jsonLine) {
        BACKTEST_JOBS.set(jobId, {
          status: "error",
          error: "no result line",
          log: BACKTEST_JOBS.get(jobId)?.log || "",
          completed_at: Date.now(),
        });
        return;
      }
      const parsed = JSON.parse(jsonLine);
      if (parsed.ok) {
        const jobData: any = {
          status: "complete",
          log: BACKTEST_JOBS.get(jobId)?.log || "",
          completed_at: Date.now(),
        };
        if (parsed.sweep) {
          jobData.sweep = parsed.sweep;
          jobData.runs = parsed.runs;
        } else {
          jobData.result = parsed.result;
        }
        BACKTEST_JOBS.set(jobId, jobData);
      } else {
        BACKTEST_JOBS.set(jobId, {
          status: "error",
          error: parsed.error || "backtest failed",
          log: BACKTEST_JOBS.get(jobId)?.log || "",
          completed_at: Date.now(),
        });
      }
    } catch (e: any) {
      BACKTEST_JOBS.set(jobId, {
        status: "error",
        error: `spawn failed: ${e.message}`,
        log: BACKTEST_JOBS.get(jobId)?.log || "",
        completed_at: Date.now(),
      });
    }
  })();
}

// Tape recorder control endpoints (shell out to ./tape.sh)
function tapeCommand(cmd: string) {
  try {
    const result = Bun.spawnSync(["./tape.sh", cmd], {
      cwd: process.cwd(),
    });
    const stdout = new TextDecoder().decode(result.stdout).trim();
    const stderr = new TextDecoder().decode(result.stderr).trim();
    if (result.exitCode === 0) {
      return { ok: true, output: stdout || "done" };
    }
    return { ok: false, error: stderr || `tape.sh ${cmd} exited ${result.exitCode}` };
  } catch (e: any) {
    return { ok: false, error: `spawn failed: ${e.message}` };
  }
}

app.post("/dev/tape/start", (c) => {
  return c.json(tapeCommand("start"));
});

app.post("/dev/tape/stop", (c) => {
  return c.json(tapeCommand("stop"));
});

app.post("/dev/tape/restart", (c) => {
  return c.json(tapeCommand("restart"));
});

app.get("/dev/tape/status", (c) => {
  return c.json(tapeCommand("status"));
});

// Ensure tape is running at boot
function ensureTapeRunning() {
  const status = tapeCommand("status");
  if (status.ok && status.output.includes("not running")) {
    tapeCommand("start");
  }
}

ensureTapeRunning();

// Swarm status
const deskStatusHandler = (c: any) => {
  // 38B: auto_start_count answers "what will this desk do on next boot?"
  // — the honest dark-vs-live indicator now that no fallback buy exists.
  let auto_start_count: number | null = null;
  try {
    const db = join(process.cwd(), ".eliza", "recipes.db");
    if (existsSync(db)) {
      const Database = require("better-sqlite3");
      const d = new Database(db, { readonly: true, fileMustExist: true });
      const row = d.prepare("SELECT COUNT(*) AS n FROM strategies WHERE status = 'enabled' AND auto_start = 1").get() as any;
      d.close();
      auto_start_count = row ? Number(row.n) : 0;
    } else {
      auto_start_count = 0;
    }
  } catch {
    auto_start_count = null; // pre-38b schema or db unavailable — UI hides it
  }
  // 40b (review finding (c)): the plan-driven entry door finally gets a web
  // surface. pending_eval (40a's PENDING_EVAL queue, beta-first) existed in
  // getCompleteTradeState + the tg formatter only; the desk status box was
  // the honest gap. Cheap readonly count — null on db failure, UI hides it.
  let pending_eval: number | null = null;
  try {
    const row = watchlistService
      .getDb()
      .prepare("SELECT COUNT(*) AS n FROM watched_tokens WHERE status = 'PENDING_EVAL'")
      .get() as any;
    pending_eval = row ? Number(row.n) : 0;
  } catch {
    pending_eval = null;
  }
  return c.json({
    ok: true,
    process: "running",
    matching: recipesEvaluator.isMatching(),
    recipes_enabled: recipesEvaluator.getEnabledCount(),
    auto_start_count,
    pending_eval,
    // 39d-1: execution truth is the single source — TradeExecutionService.
    // paperMode() (persisted DRY_RUN_MODE cache; env is the first-run seed
    // only). 39a's OR-ceiling expression is dead; this mirrors the executor
    // by delegating to its OWN mapper, not by re-deriving the expression.
    dry_run: tradeExecutionService.paperMode(),
  });
};

// 39d-1: the dry-run switch, flipped where it is shown. Backs the header
// mode pill; /settings and tg use the same cache write underneath, so all
// three surfaces stay in agreement. Going LIVE is an explicit, UI-confirmed
// operator action (typing "LIVE") — this route trusts the caller got there
// honestly and keeps a server-side log line for the audit trail.
const deskDryRunHandler = async (c: any) => {
  try {
    const body = await c.req.json().catch(() => null as any);
    // Explicit boolean only: a missing/garbage field must never silently
    // flip a live desk to paper (or paper to live) through a malformed call.
    const paperBool = body && (body.paper === true || body.paper === false);
    const paperStr = body && (body.paper === "true" || body.paper === "false")
      ? body.paper === "true"
      : null;
    const paper = paperBool ? (body.paper === true) : paperStr;
    if (paper === null) {
      return c.json({ ok: false, error: 'body.paper must be true or false' }, 400);
    }
    await configService.set("DRY_RUN_MODE", paper ? "true" : "false");
    logger.info("RUN_MODE", "app", `dry_run flipped via web UI`, {
      dry_run: tradeExecutionService.paperMode()
    });
    return c.json({ ok: true, dry_run: tradeExecutionService.paperMode() });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
};

const deskMatchStartHandler = (c: any) => {
  try {
    recipesEvaluator.startMatching();
    return c.json({ ok: true, matching: true });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
};

const deskMatchStopHandler = (c: any) => {
  try {
    recipesEvaluator.stopMatching();
    return c.json({ ok: true, matching: false });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
};

const deskMatchRestartHandler = (c: any) => {
  try {
    recipesEvaluator.restartMatching();
    return c.json({ ok: true, matching: true });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
};

// 40B: canonical vocabulary + retired-name aliases (see notes above).
app.get("/desk/status", deskStatusHandler);
app.post("/desk/dryrun", deskDryRunHandler);
app.post("/desk/match/start", deskMatchStartHandler);
app.post("/desk/match/stop", deskMatchStopHandler);
app.post("/desk/match/restart", deskMatchRestartHandler);
app.get("/swarm/status", deskStatusHandler);
app.post("/swarm/dryrun", deskDryRunHandler);
app.post("/swarm/start", deskMatchStartHandler);
app.post("/swarm/stop", deskMatchStopHandler);
app.post("/swarm/restart", deskMatchRestartHandler);

// AI assistant routes
app.route("/ai", aiRouter);

// CU estimation routes
app.route("/cu", cuRouter);

// Referral routes
app.route("/referral", referralRouter);

// Logs tail
app.get("/logs/tail", (c) => {
  const n = parseInt(c.req.query("n") || "100", 10);
  try {
    const logPath = join(process.cwd(), "swarm.log");
    if (!existsSync(logPath)) {
      return c.json({ ok: true, lines: [] });
    }
    const content = readFileSync(logPath, "utf-8");
    const lines = content.split("\n");
    const tail = lines.slice(-n).join("\n");
    return c.json({ ok: true, lines: tail });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Book route (trade book / journal with aggregation)
app.get("/book", async (c) => {
  try {
    const windowParam = c.req.query("window") || "all";
    const strategyId = c.req.query("strategy_id");

    let hoursBack: number | null = null;
    if (windowParam === "24h") hoursBack = 24;
    else if (windowParam === "7d") hoursBack = 168;

    const { trips: allTrips } = aggregateBook(hoursBack);

    // Filter by strategy if specified
    let trips = allTrips;
    if (strategyId === "none") {
      trips = allTrips.filter((t) => !t.strategy_id);
    } else if (strategyId) {
      trips = allTrips.filter((t) => t.strategy_id === strategyId);
    }

    const n = trips.length;
    const pnlSol = trips.reduce((s, t) => s + t.pnl_sol, 0);
    const netSol = trips.reduce((s, t) => s + t.net_sol, 0);
    const wins = trips.filter((t) => t.pnl_sol > 0).length;
    const winRate = n > 0 ? (wins / n) : 0;
    const avgHoldSec = n > 0 ? trips.reduce((s, t) => s + (t.sell_at - t.buy_at) / 1000, 0) / n : 0;

    // Open positions
    const openPositions = await watchlistService.getOpenPositions().then((p) => {
      if (strategyId === "none") return p.filter((pp) => !pp.strategy_id);
      if (strategyId) return p.filter((pp) => pp.strategy_id === strategyId);
      return p;
    });

    // Bucket by exit family
    const exitBuckets = new Map<string, { n: number; pnl: number; wins: number }>();
    for (const t of trips) {
      const b = exitBuckets.get(t.exit_fam) || { n: 0, pnl: 0, wins: 0 };
      b.n++;
      b.pnl += t.pnl_sol;
      if (t.pnl_sol > 0) b.wins++;
      exitBuckets.set(t.exit_fam, b);
    }
    const byExit = Array.from(exitBuckets.entries()).map(([key, val]) => ({
      key,
      n: val.n,
      pnl: val.pnl,
      win_rate: val.n > 0 ? val.wins / val.n : 0
    }));

    // Bucket by PA source
    const sourceBuckets = new Map<string, { n: number; pnl: number; wins: number }>();
    for (const t of trips) {
      const b = sourceBuckets.get(t.pa_src) || { n: 0, pnl: 0, wins: 0 };
      b.n++;
      b.pnl += t.pnl_sol;
      if (t.pnl_sol > 0) b.wins++;
      sourceBuckets.set(t.pa_src, b);
    }
    const bySource = Array.from(sourceBuckets.entries()).map(([key, val]) => ({
      key,
      n: val.n,
      pnl: val.pnl,
      win_rate: val.n > 0 ? val.wins / val.n : 0
    }));

    // Bucket by strategy (recipe that opened position)
    const strategyBuckets = new Map<string, { n: number; pnl: number; wins: number }>();
    for (const t of trips) {
      const key = t.strategy_id || "none";
      const b = strategyBuckets.get(key) || { n: 0, pnl: 0, wins: 0 };
      b.n++;
      b.pnl += t.pnl_sol;
      if (t.pnl_sol > 0) b.wins++;
      strategyBuckets.set(key, b);
    }
    const byStrategy = Array.from(strategyBuckets.entries()).map(([key, val]) => ({
      key,
      n: val.n,
      pnl: val.pnl,
      win_rate: val.n > 0 ? val.wins / val.n : 0
    }));

    // Bucket by hold time
    function holdBucket(secs: number): string {
      if (secs < 60) return "<1m";
      if (secs < 600) return "1-10m";
      if (secs < 3600) return "10-60m";
      return ">60m";
    }
    const holdBuckets = new Map<string, { n: number; pnl: number }>();
    for (const t of trips) {
      const key = holdBucket((t.sell_at - t.buy_at) / 1000);
      const b = holdBuckets.get(key) || { n: 0, pnl: 0 };
      b.n++;
      b.pnl += t.pnl_sol;
      holdBuckets.set(key, b);
    }
    const byHold = Array.from(holdBuckets.entries()).map(([key, val]) => ({
      key,
      n: val.n,
      pnl: val.pnl
    }));

    // Trips array (most recent 200)
    const tripsOut = trips.slice(-200).map((t) => ({
      symbol: t.symbol,
      mint: t.mint,
      strategy_id: t.strategy_id || "none",
      source: t.ingest,
      exit_fam: t.exit_fam,
      pnl_sol: t.pnl_sol,
      net_sol: t.net_sol,
      hold_sec: (t.sell_at - t.buy_at) / 1000,
      buy_at: t.buy_at,
      sell_at: t.sell_at
    }));

    // Open positions array
    const openOut = openPositions.map((p) => ({
      symbol: p.symbol,
      mint: p.mint_address,
      strategy_id: p.strategy_id || "none",
      source: p.source || "",
      opened_at: p.entered_at,
      size_sol: p.amount_sol
    }));

    return c.json({
      ok: true,
      window: windowParam,
      strategy_id: strategyId,
      summary: {
        n,
        pnl_sol: pnlSol,
        net_sol: netSol,
        win_rate: winRate,
        avg_hold_sec: avgHoldSec,
        open_positions: openOut.length
      },
      by_exit: byExit,
      by_source: bySource,
      by_strategy: byStrategy,
      by_hold: byHold,
      trips: tripsOut,
      open: openOut
    });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// Settings routes
//
// 39d-2 (carries 39b-2 + 39b-5): this store is no longer a junk drawer.
// - GET overlays the config PLANE for every repointed key, so the UI
//   always shows engine values (settings.db llm_*/dry_run rows are
//   deprecated legacy data: still returned as stored, never read by the
//   engine; the plane value wins in the response).
// - POST is WHITELISTED (was: arbitrary keys, no validation, junk
//   accumulated). Unknown keys are rejected with 400 naming them, so a
//   typo can never silently create a phantom setting again.
// - The four DEAD inputs (39a table C) now write their real engine keys
//   on the plane via configService.set (validated, persisted, hot).
// - llm_api_key is the SECRET write path (user-locked: writes only on
//   an explicit non-empty value from the wizard/panel save) → plane
//   secret OPENAI_API_KEY; masked on every read surface.
const SETTINGS_DB_KEYS = ["virtual_wallet_sol", "rebuy_cooldown_sec"];
// settings.db input → engine plane key (repoint map, 39a table A/C)
export const SETTINGS_REPOINT: Record<string, string> = {
  max_trade_size_sol: "MAX_TRADE_SIZE_SOL",
  default_tp_pct: "TAKE_PROFIT_PCT",
  default_stop_pct: "STOP_LOSS_PCT",
  default_clock_sec: "EXIT_CLOCK_SEC",
  // 39d-2: the absorbed llm store — the panel's LLM fields now write the
  // plane (the boot migration copied any legacy rows in first).
  llm_base_url: "LLM_BASE_URL",
  llm_model: "LLM_MODEL",
  // 39d-3: the Setup Run-mode row's live toggle — plane RECIPES_ENABLED;
  // the ConfigReconciler consumes the change event and flips the matcher
  // through the shipped 38c-scoped seams. GET shows the engine value.
  recipes_enabled: "RECIPES_ENABLED",
  // 39e item 1: the 39a (b)-rows 39b/39d left behind. risk.ts re-reads the
  // cache per checkBuyRisk, so all three are HOT — no restart badge needed.
  max_deployed_sol: "MAX_DEPLOYED_SOL",
  max_daily_loss_sol: "MAX_DAILY_LOSS_SOL",
  kill_switch: "KILL_SWITCH",
  // 39f item 1: the rest of the 39a (b)-rows. Every target below was
  // re-verified to have a HOT engine reader before its input shipped —
  // either already plane-backed (SLIPPAGE TES:118/395/729; MAX_CONCURRENT
  // TES:703 + WLS:1242; TRAILING/ATR_K/STALE/POSITION_CHECK_INTERVAL PMS)
  // or repointed to the plane in this phase (watchlist caps, MIN_LIQ floor,
  // JITO tip, POOL_DROP, STALL). Inputs-only would have LIED for the
  // repoint class (the 39a "FAKE" verdict); repoint-only would have left
  // the plane with no browser surface.
  slippage_bps: "SLIPPAGE_BPS",
  max_concurrent_positions: "MAX_CONCURRENT_POSITIONS",
  trailing_stop_pct: "TRAILING_STOP_PCT",
  exit_atr_k: "EXIT_ATR_K",
  stale_position_minutes: "STALE_POSITION_MINUTES",
  position_check_interval_ms: "POSITION_CHECK_INTERVAL_MS",
  max_trending_tokens: "MAX_TRENDING_TOKENS",
  max_top_traders: "MAX_TOP_TRADERS",
  min_liquidity_usd: "MIN_LIQUIDITY_USD",
  jito_tip_lamports: "JITO_TIP_LAMPORTS",
  pool_drop_pct: "POOL_DROP_PCT",
  stall_sec: "STALL_SEC",
};
const SETTINGS_SECRET_KEYS: Record<string, string> = {
  llm_api_key: "OPENAI_API_KEY",
};

app.get("/settings", (c) => {
  const settings = getAllSettings();
  const merged: Record<string, string | null> = { ...settings };
  // Repointed keys: the PLANE is the truth the engine reads — overlay it.
  for (const [input, planeKey] of Object.entries(SETTINGS_REPOINT)) {
    try {
      merged[input] = configService.getString(planeKey as any);
    } catch {
      // plane read failure: fall back to whatever the legacy store holds
    }
  }
  // LLM model endpoint: plane (absorbed store); llm_api_key masks to "set".
  try {
    merged.llm_base_url = configService.getString("LLM_BASE_URL") || merged.llm_base_url;
    merged.llm_model = configService.getString("LLM_MODEL") || merged.llm_model;
  } catch { /* legacy values stand */ }
  const masked = { ...merged };
  const secretSet = !!configService.get("OPENAI_API_KEY") || masked.llm_api_key !== null;
  masked.llm_api_key = secretSet ? "set" : null;
  // Deprecated row kept for transparency: the retired dry_run dropdown's
  // last stored value (the header pill + DRY_RUN_MODE is the real switch).
  return c.json({ ok: true, settings: masked });
});

app.post("/settings", async (c) => {
  const body = await c.req.json().catch(() => null as any);
  if (!body || typeof body !== "object") {
    return c.json({ ok: false, error: "body must be a JSON object" }, 400);
  }
  try {
    const unknown = Object.keys(body).filter((k) =>
      !SETTINGS_DB_KEYS.includes(k) &&
      !SETTINGS_REPOINT[k] &&
      !SETTINGS_SECRET_KEYS[k]
    );
    if (unknown.length) {
      return c.json({
        ok: false,
        error: `unrecognized settings key(s): ${unknown.join(", ")} — allowed: ${[...SETTINGS_DB_KEYS, ...Object.keys(SETTINGS_REPOINT), ...Object.keys(SETTINGS_SECRET_KEYS)].join(", ")}`
      }, 400);
    }
    // 1) genuinely-live settings.db keys (39a table C verdict (a))
    const pairs: Record<string, string> = {};
    for (const key of SETTINGS_DB_KEYS) {
      const value = body[key];
      if (value !== undefined && value !== null && value !== "") {
        pairs[key] = typeof value === "string" ? value : JSON.stringify(value);
      }
    }
    if (Object.keys(pairs).length && !upsertSettings(pairs)) {
      return c.json({ ok: false, error: "failed to save settings" }, 500);
    }
    // 2) repointed inputs → plane (validated by the plane's own setter).
    //    An empty string means "leave unchanged", never "write empty".
    const written: string[] = [];
    for (const [input, planeKey] of Object.entries(SETTINGS_REPOINT)) {
      const value = body[input];
      if (value === undefined || value === null || value === "") continue;
      try {
        await configService.set(planeKey as any, String(value));
        written.push(planeKey);
      } catch (e: any) {
        // Surface the plane's validation error rather than silently
        // accepting a bad number into a dead store (the old behavior).
        return c.json({ ok: false, error: `${input}: ${e.message}` }, 400);
      }
    }
    // 3) secret write path — explicit non-empty value only (locked).
    for (const [input, planeKey] of Object.entries(SETTINGS_SECRET_KEYS)) {
      const value = body[input];
      if (value === undefined || value === null || value === "") continue;
      await configService.set(planeKey as any, String(value)); // redacted in log/event
      written.push(planeKey);
    }
    return c.json({ ok: true, saved: [...Object.keys(pairs), ...written] });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// ---------------------------------------------------------------------
// 39d-2: /setup wizard — "a stranger can run the whole desk from the
// browser" (locked Decision). Summary-first: GET returns the FIVE
// sections (Connection / Model / Wallet / Data feeds / Run mode) with
// every value sourced from the engine (DEV-PROCESS v1.2: no hardcoded
// strings) and every secret reduced to set/unset + masked tail. The
// wizard's inputs POST to the SAME whitelisted surfaces as the settings
// panel (/settings) + the mode pill route (/swarm/dryrun); there is no
// second write path, so no divergence is possible. RESTART PENDING
// badges: fields whose engine readers are boot-order (RPC host, feed
// keys, INGEST_* flags, WEB_TOKEN) carry restart_required:true honestly
// — 39d-3's reconciler removes them one by one.
// ---------------------------------------------------------------------
function llmPlaneSnapshot(): { base_url: string; model: string; api_key: { set: boolean; tail: string; source: string } } {
  // Same plane reads ai.ts uses — the wizard shows what the assistant
  // will actually call, env fallbacks included (mirrors LlmClient).
  let base = "";
  let model = "";
  try {
    base = configService.getString("LLM_BASE_URL") || process.env.OPENAI_BASE_URL || process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1";
    model = configService.getString("LLM_MODEL") || process.env.MODEL_NAME || "Qwen2.5:3b";
  } catch {
    base = process.env.OPENAI_BASE_URL || process.env.OLLAMA_BASE_URL || "http://localhost:11434/v1";
    model = process.env.MODEL_NAME || "Qwen2.5:3b";
  }
  // 39d-3 honesty fix (39d-2 review thread (ii)): the Model card's api_key
  // gets the feeds' {set, tail, source} contract — the effective secret
  // (plane wins, .env fallback) decides `set`, and the response names where
  // the value actually rests instead of reporting the cache alone.
  const effective = configService.effectiveSecret("OPENAI_API_KEY");
  const planeSet = secretStatus("OPENAI_API_KEY").set;
  const envSet = !!process.env.OPENAI_API_KEY;
  return {
    base_url: base,
    model,
    api_key: {
      set: !!effective,
      tail: effective && effective.length > 4 ? `…${effective.slice(-4)}` : "",
      source: planeSet ? "plane" : envSet ? "env" : "unset",
    },
  };
}

function secretStatus(key: any): { set: boolean; tail: string } {
  // displayValue is the shipped masking surface: "set"/"" only. The tail
  // is computed from the raw cached value and never reveals the whole.
  try {
    const raw = configService.get(key);
    const set = !!raw;
    const tail = set && raw.length > 4 ? `…${raw.slice(-4)}` : "";
    return { set, tail };
  } catch {
    return { set: false, tail: "" };
  }
}

// 39d-4 (39d-3 review finding): the effective RPC URL often embeds the
// operator's credential IN THE PATH (Alchemy-style https://host/v2/<token>).
// WEB_TOKEN may be unset and the API binds 0.0.0.0, so an unauthenticated
// LAN GET /setup/summary used to read the key straight off the card. Fix:
// the summary shows the URL raw UNLESS a path segment looks like a
// credential (>= 20 opaque chars — an alch_/glive_-class token; ordinary
// path words like /v1 or /my-rpc stay visible, so plain self-hosted URLs
// display RAW, exactly like the non-secret class they are). The key is
// deliberately NOT secret-classed (the review says so — secret classing
// would strip the card's editability); this is display-side masking only.
export function maskRpcUrl(raw: string): string {
  if (!raw || raw === "unset") return raw;
  // Mask ONLY the path+query tail. Credentials ride the path (Alchemy-style
  // /v2/<token>; the operator's measured shape is host 28 + /v2 + a 26-char
  // run) or the query; the scheme+authority is never touched, so the host
  // stays visible (the review's "mask host+tail" shape) even when a
  // cloud-generated host label itself exceeds 20 chars, and a plain
  // self-hosted URL with no long run displays RAW. Regex (not URL
  // re-serialization): the masked form must stay PASTEABLE — URL.toString()
  // percent-encodes the ellipsis — and the class excludes '/' and '.' so a
  // mask can never merge two segments.
  const sep = raw.indexOf("/", raw.indexOf("//") + 2);
  if (sep < 0) return raw;
  return raw.slice(0, sep) + raw.slice(sep).replace(/[A-Za-z0-9_-]{20,}/g, (m) => `…${m.slice(-4)}`);
}

// 39d-3: process uptime marker for the honest "restart" affordance —
// routes can promise a restart, but only the boot marker trio proves the
// new code/config booted. The UI compares its page-open time against this.
const BOOT_AT_MS = Date.now();

app.get("/setup/summary", async (c) => {
  // Connection
  let rpcHost: string;
  const effRpcUrl = configService.effectiveSolRpcUrl() || "unset";
  try {
    rpcHost = new URL(configService.effectiveSolRpcUrl()).host;
  } catch {
    rpcHost = configService.effectiveSolRpcUrl() || "unset";
  }
  // 39d-3: WEB_TOKEN is hot (per-request effectiveWebToken()); its status
  // is computed in the connection section below via secretStatus + the
  // dual-source contract. The old env-only tail is gone.

  // Wallet (read-only this phase — private key writes land 39d-3 with
  // the live flip; pubkey derives from the house keypair env)
  let walletAddress: string | null = null;
  try {
    walletAddress = getHouseKeypair()?.publicKey.toBase58() ?? null;
  } catch { walletAddress = null; }

  const dryRun = tradeExecutionService.paperMode();
  // Balance read-only + honest: real RPC balance in LIVE; in PAPER the
  // virtual wallet is the engine number (no RPC call, no fake).
  let balanceSol: number | null = null;
  if (!dryRun && walletAddress) {
    try { balanceSol = await getHouseSolBalance(); } catch { balanceSol = null; }
  }
  const model = llmPlaneSnapshot();

  // Data feeds: env-snapshot readers (39a verdict (c)) — status honest,
  // restart_required true; plane saves go through /settings and take
  // effect at next boot until 39d-3 rewires the readers.
  // Feed key status is honest about BOTH resting places: the engine reads
  // the env snapshot (39a verdict (c)); the wizard's writes land on the
  // plane and apply next launch. tail shows the plane value's tail when
  // the plane owns it, otherwise flags the .env origin without echoing it.
  const feedKey = (planeKey: any, envName: string) => {
    const plane = secretStatus(planeKey);
    const envSet = !!process.env[envName];
    return {
      set: plane.set || envSet,
      tail: plane.set ? plane.tail : (envSet ? "(from .env)" : ""),
      source: plane.set ? "plane" : envSet ? "env" : "unset",
    };
  };

  const ingFlag = (key: any) => {
    try { return configService.getBoolean(key); } catch { return false; }
  };

  return c.json({
    ok: true,
    // 39d-3: honest restart affordance (item 4) — the UI's Apply-restart
    // button POSTs /dev/restart, then polls this marker: a NEW boot_at_ms
    // (> the time the page was opened) is the only way to PROVE the desk
    // actually re-execed. The marker trio rule, surfaced as an API.
    boot_at_ms: BOOT_AT_MS,
    sections: {
      connection: {
        rpc_host: rpcHost,
        // 39d-3: the full effective URL for the editable field (the host
        // alone can't be pasted back losslessly). 39d-4 (review): MASKED —
        // a credential-bearing path never crosses the wire anymore; host-only
        // and plain-path fixtures stay byte-identical through the mask.
        rpc_url: maskRpcUrl(effRpcUrl),
        // 39d-4: the client must KNOW whether it received the whole value or
        // a display form — prefilling an editable field with a masked URL
        // invites a lossy write-back. false = the string is raw-safe.
        rpc_url_masked: maskRpcUrl(effRpcUrl) !== effRpcUrl,
        wallet_pubkey: walletAddress,
        // 39d-3: BOTH fields now editable + hot for the desk process
        // (/setup/connection → plane; per-request token read, per-call
        // RPC connections). The tail follows the feeds' honest dual-source
        // contract: plane ownership vs .env origin, never the raw value.
        web_token: (() => {
          const st = secretStatus("WEB_TOKEN");
          const envSet = !!process.env.WEB_TOKEN;
          const effective = configService.effectiveWebToken();
          return {
            set: !!effective,
            tail: st.set ? st.tail : (envSet ? "(from .env)" : ""),
            source: st.set ? "plane" : envSet ? "env" : "unset",
            restart_required: false,
          };
        })(),
        web_port: parseInt(process.env.WEB_PORT || "3000", 10),
      },
      model: {
        base_url: model.base_url,
        model: model.model,
        api_key: model.api_key,
        restart_required: false, // per-request plane reads: HOT
      },
      wallet: {
        address: walletAddress,
        balance_sol: balanceSol,
        mode: dryRun ? "paper" : "live",
        virtual_wallet_sol: (() => {
          try { return parseFloat(getSetting("virtual_wallet_sol") || "10"); } catch { return 10; }
        })(),
        read_only: true,
      },
      data_feeds: {
        // 39d-3: per-field effectivity, honest — both feed keys are read
        // per use now (the mig_edge poll and the three Birdeye watchers all
        // resolve effectiveSecret() at call time), so a wizard save lands on
        // the next poll. Pre-fix these were constructor snapshots.
        gmgn_api_key: { ...feedKey("GMGN_API_KEY", "GMGN_API_KEY"), restart_required: false },
        birdeye_api_key: { ...feedKey("BIRDEYE_API_KEY", "BIRDEYE_API_KEY"), restart_required: false },
        // RugCheck is an endpoint URL, not a key — plane-honest value, no
        // masking (not in the secret class). Hot since 39d-3: the forensics
        // service derives its URL per analysis instead of caching it at
        // construction (same change as its RPC connection).
        rugcheck_url: (() => {
          try { return configService.getString("RUGCHECK_API_URL"); } catch { return ""; }
        })(),
        restart_required: false,
        ingests: {
          // 39d-3: these five flags live on the plane and the reconciler
          // is their first live consumer — a flip registers/stops the
          // watcher in-process (restart_required:false is now TRUE, not a
          // promise). Flags without a plane key (INGEST_MIGRATION_EDGE,
          // BOOSTS, PROFILES) never appear here, so no fake coverage.
          INGEST_DEXSCREENER_LATEST: { on: ingFlag("INGEST_DEXSCREENER_LATEST"), restart_required: false },
          INGEST_DEXSCREENER_TRENDING: { on: ingFlag("INGEST_DEXSCREENER_TRENDING"), restart_required: false },
          INGEST_BIRDEYE_TRENDING: { on: ingFlag("INGEST_BIRDEYE_TRENDING"), restart_required: false },
          INGEST_BIRDEYE_NEW_LISTING: { on: ingFlag("INGEST_BIRDEYE_NEW_LISTING"), restart_required: false },
          // 39d-4: the LAST writable-list gap, found by asserting parity
          // STRUCTURALLY against the engine's own sourceRegistry() at close.
          // This flag already had a key + schema + hot membership; it was
          // simply never listed here (pre-existing: FEED_FLAGS never had it
          // either), so the UI never offered it. The UI renders this map
          // dynamically, so the checkbox and the write path come free.
          INGEST_BIRDEYE_TOP_TRADERS: { on: ingFlag("INGEST_BIRDEYE_TOP_TRADERS"), restart_required: false },
          INGEST_PHANTOM: { on: ingFlag("INGEST_PHANTOM"), restart_required: false },
          // 39d-4 parity trio + the now-writable BULLISH modifier (the
          // pre-39d-4 comment "flags without a plane key never appear here,
          // so no fake coverage" is obsolete — every flag has a key now).
          INGEST_MIGRATION_EDGE: { on: ingFlag("INGEST_MIGRATION_EDGE"), restart_required: false },
          INGEST_DEXSCREENER_BOOSTS: { on: ingFlag("INGEST_DEXSCREENER_BOOSTS"), restart_required: false },
          INGEST_DEXSCREENER_PROFILES: { on: ingFlag("INGEST_DEXSCREENER_PROFILES"), restart_required: false },
          INGEST_DEXSCREENER_TRENDING_BULLISH: { on: ingFlag("INGEST_DEXSCREENER_TRENDING_BULLISH"), restart_required: false },
        },
      },
      run_mode: {
        dry_run: dryRun,
        // 39e: execution truth, not the cache alone — an env trip keeps
        // the card honest (fail-safe OR stays visible where it lives).
        kill_switch: killSwitchOn(),
        recipes_enabled: configService.getBooleanSafe("RECIPES_ENABLED", false),
        matching: recipesEvaluator.isMatching(),
        // 39d-3: the honest scope of the running matcher — "auto_start"
        // (38c boot/hot-flip scope) vs "all_enabled" (explicit operator
        // /swarm/start override) vs "off". The UI renders it so the
        // hot-flip semantics are visible, not folklore.
        matcher_scope: recipesEvaluator.matcherScope(),
        // auto_start_count is computed by /swarm/status (recipes.db read);
        // the wizard polls that route for it — no duplicated db read here.
        restart_notes: {
          dry_run: false,
          kill_switch: false,
          recipes_enabled: false, // 39d-3 reconciler: hot flip (38c-scoped)
        },
      },
    },
  });
});

// 39d-2: TEST CONNECTION — the user's named wizard affordance. Sends one
// minimal chat completion through the SHIPPED llmComplete with the
// CURRENT plane config (so it tests exactly what the assistant will
// use); no key material crosses the wire beyond the Authorization header
// LlmClient already sets, and the response never echoes the key.
// 39d-2: the wizard's explicit save for data-feed secrets + ingest
// toggles (locked rule: secret VALUES move only behind the wizard's
// explicit save; the secret class's set path redacts log + event + GET).
// Values landing on the plane take effect at NEXT boot (engine readers
// are env-snapshot, 39a verdict (c)) — the response says so honestly.
const FEED_KEYS: Record<string, string> = {
  gmgn_api_key: "GMGN_API_KEY",
  birdeye_api_key: "BIRDEYE_API_KEY",
};
// RugCheck is a URL (not in the secret class) — plain editable field.
const FEED_URLS: Record<string, string> = {
  rugcheck_url: "RUGCHECK_API_URL",
};
// 39d-4 (item 2): PARITY — every SOURCE_REGISTRY flag is now a plane key
// (the trio INGEST_MIGRATION_EDGE/_DEXSCREENER_BOOSTS/_DEXSCREENER_PROFILES
// joined ConfigService; INGEST_DEXSCREENER_TRENDING_BULLISH had a key since
// 39d-3 but was absent here, so nothing could write it). All TEN entries
// (the 9 registry flags + the BULLISH modifier) are writable here AND
// hot. PARITY IS DERIVED, NOT ASSUMED: a fixture asserts this list, the
// summary's ingests map and the reconciler's INGEST_FLAG_KEYS against the
// engine's own sourceRegistry() — both lists are hand-enumerated, which is
// exactly how INGEST_BIRDEYE_TOP_TRADERS stayed unusable after item 2.
// Mechanism: the trio flips watcher registration
// through the reconciler; BULLISH flips the ds_trending watcher's mode on
// its next poll (per-poll plane read, DexScreenerTrendingWatcher.bullishOn).
// restart_required:false is therefore TRUE, not a promise.
const FEED_FLAGS = [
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
app.post("/setup/feeds", async (c) => {
  const body = await c.req.json().catch(() => null as any);
  if (!body || typeof body !== "object") {
    return c.json({ ok: false, error: "body must be a JSON object" }, 400);
  }
  const unknown = Object.keys(body).filter((k) => !FEED_KEYS[k] && !FEED_URLS[k] && !FEED_FLAGS.includes(k));
  if (unknown.length) {
    return c.json({ ok: false, error: `unrecognized feed key(s): ${unknown.join(", ")}` }, 400);
  }
  try {
    const saved: string[] = [];
    for (const [input, planeKey] of Object.entries(FEED_KEYS)) {
      const value = body[input];
      // Secrets: empty string = leave unchanged (write-only inputs; the
      // clear path is an explicit DELETE-style action, 39d-3).
      if (value === undefined || value === null || value === "") continue;
      await configService.set(planeKey as any, String(value)); // redacted everywhere
      saved.push(planeKey);
    }
    for (const [input, planeKey] of Object.entries(FEED_URLS)) {
      const value = body[input];
      if (value === undefined || value === null || value === "") continue;
      await configService.set(planeKey as any, String(value)); // plain value, validated
      saved.push(planeKey);
    }
    for (const flag of FEED_FLAGS) {
      const value = body[flag];
      if (value === undefined || value === null || value === "") continue;
      const boolStr = value === true || value === "true" ? "true" : value === false || value === "false" ? "false" : null;
      if (boolStr === null) {
        return c.json({ ok: false, error: `${flag} must be true or false` }, 400);
      }
      await configService.set(flag as any, boolStr);
      saved.push(flag);
    }
    // 39d-3: the blanket "restart_required: true" was the pre-reconciler
    // promise. Everything this route can write is hot now: the five flags
    // land on the reconciler (watcher register/stop, measured live), and
    // the key/url fields are read per use. No fake verdicts (39a rule).
    return c.json({ ok: true, saved, restart_required: false });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

// 39d-3: the Connection card's explicit write surface (NEXT-PROMPT item 3).
// rpc_host: plane SOLANA_RPC_URL (seeded from env — boot-identical until a
// write; per-call Connection builders make it genuinely hot). web_token:
// plane WEB_TOKEN (secret class — redaction shipped in 39d-1; hot in the
// per-request middleware; lockout-safe: effective token === env token
// until this route persists a row, and the operator just typed the new
// value so they hold it). token_tail echoes ONLY the tail after save, and
// only when the caller supplied a token in this request (a wrong write is
// visible immediately without ever echoing the secret whole).
const CONNECTION_INPUTS: Record<string, string> = {
  rpc_host: "SOLANA_RPC_URL",
  web_token: "WEB_TOKEN",
};
app.post("/setup/connection", async (c) => {
  const body = await c.req.json().catch(() => null as any);
  if (!body || typeof body !== "object") {
    return c.json({ ok: false, error: "body must be a JSON object" }, 400);
  }
  const unknown = Object.keys(body).filter((k) => !CONNECTION_INPUTS[k]);
  if (unknown.length) {
    return c.json({ ok: false, error: `unrecognized connection key(s): ${unknown.join(", ")}` }, 400);
  }
  // 39f item 2a: the middleware exempts this path for the token
  // adoption/reset path; the handler enforces the boundary. With NO token
  // everything is open (bootstrap). With a token set, ONLY web_token may be
  // written header-free (a token overwrite is a reset the operator can undo
  // from the same browser); every other connection key — RPC_HOST,
  // SOLANA_PUBLIC_KEY — requires the Bearer the operator holds. Pre-fix an
  // unauthenticated LAN client could rewrite RPC_HOST on a token-SET box
  // (39e review finding).
  const currentToken = configService.effectiveWebToken();
  if (currentToken && Object.keys(body).some((k) => k !== "web_token")) {
    if (c.req.header("Authorization") !== `Bearer ${currentToken}`) {
      return c.json({ ok: false, error: "unauthorized: connection keys other than web_token require the bearer token" }, 401);
    }
  }
  try {
    const saved: string[] = [];
    let tokenTail: string | null = null;
    for (const [input, planeKey] of Object.entries(CONNECTION_INPUTS)) {
      const value = body[input];
      // Empty/absent = leave unchanged (write-only inputs, same rule as
      // feeds/secrets — clearing a token is an explicit action, not a
      // blank save; a blank here could lock the operator out).
      if (value === undefined || value === null || value === "") continue;
      await configService.set(planeKey as any, String(value)); // validated; secret redacted
      saved.push(planeKey);
      if (planeKey === "WEB_TOKEN") {
        const v = String(value);
        tokenTail = v.length > 4 ? `…${v.slice(-4)}` : "set";
      }
    }
    return c.json({
      ok: true,
      saved,
      // Honest per-key effectivity (39a lesson: no fake verdicts). The
      // per-call engine readers pick both up NOW; processes that cached a
      // Connection at boot (tape daemon) apply it at their next restart.
      restart_required: false,
      token_tail: tokenTail,
    });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 400);
  }
});

app.post("/setup/model/test", async (c) => {
  try {
    const snapshot = llmPlaneSnapshot();
    const res = await llmComplete("Reply with exactly: OK", { temperature: 0 });
    // llmComplete swallows transport errors into raw:"" — treat an empty
    // completion as a failed probe; any non-empty reply is a pass.
    const passed = res.raw.trim() !== "" || res.parsed !== null;
    return c.json({
      ok: true,
      passed,
      model: snapshot.model,
      base_url: snapshot.base_url,
      latency_ms: res.latency_ms,
      reply_preview: passed ? res.raw.slice(0, 80) : null,
      hint: passed ? null : "empty completion — endpoint unreachable or model silent (see desk log LLM lines)",
    });
  } catch (e: any) {
    return c.json({ ok: true, passed: false, error: e.message });
  }
});

app.post("/settings/reset-db", (c) => {
  if (!can("manage_strategies")) {
    return c.json({ ok: false, error: "requires manage_strategies entitlement" }, 403);
  }
  try {
    const db = watchlistService.getDb();
    const wt = db.prepare("DELETE FROM watched_tokens").run();
    const wtr = db.prepare("DELETE FROM watched_traders").run();
    const pos = db.prepare("DELETE FROM positions").run();
    const tr = db.prepare("DELETE FROM trades").run();
    const tj = db.prepare("DELETE FROM trade_journal").run();
    resetSessionPnl();
    logger.info("WATCHLIST", "app", "database reset via settings endpoint");
    return c.json({
      ok: true,
      cleared: {
        watched_tokens: wt.changes,
        watched_traders: wtr.changes,
        positions: pos.changes,
        trades: tr.changes,
        trade_journal: tj.changes
      }
    });
  } catch (e: any) {
    return c.json({ ok: false, error: String(e.message || e) }, 500);
  }
});

// Ingredients route (shared between AI tool and UI)
app.get("/ingredients", (c) => {
  return c.json({ ok: true, ingredients: INGREDIENTS });
});

// Live desk dashboard
app.get("/desk", async (c) => {
  try {
    // 39d-1: the desk view (wallet branch below + mode) follows the
    // executor's single source, so the pill and the wallet strip can never
    // disagree with what buys actually do.
    const dryRun = tradeExecutionService.paperMode();

    // Compute all-time realized PnL from closed trips (for virtual wallet)
    const now = new Date();
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).getTime();
    let realizedAllTime = 0;
    let realizedToday = 0;
    try {
      const book = aggregateBook(null);
      for (const t of book.trips) {
        realizedAllTime += t.net_sol;
        if (t.sell_at >= todayStart) {
          realizedToday += t.net_sol;
        }
      }
    } catch (e) {
      realizedAllTime = 0;
      realizedToday = 0;
    }

    // Wallet balance: virtual in dry-run, real in live
    let walletSol: number | null = null;
    let walletMode: string = "live";
    if (dryRun) {
      walletMode = "dry_run";
      let virtualWalletSol = 10;
      try {
        const virtualSetting = getSetting("virtual_wallet_sol");
        if (virtualSetting) {
          virtualWalletSol = parseFloat(virtualSetting);
          if (isNaN(virtualWalletSol)) virtualWalletSol = 10;
        }
      } catch (e) {
        virtualWalletSol = 10;
      }
      // Virtual wallet moves with the book: starting balance + all-time realized - deployed
      walletSol = virtualWalletSol + realizedAllTime;
    } else {
      try {
        walletSol = await getHouseSolBalance();
      } catch (e) {
        walletSol = null;
      }
    }

    // 39d-1: fields the header pill's LIVE-confirm must show values FROM
    // THE ENGINE (DEV-PROCESS v1.2): size, network host, wallet address —
    // never hardcoded strings. Wallet pubkey resolves from the house
    // keypair when one exists; paper mode shows "— (paper)".
    let walletAddress: string | null = null;
    try {
      walletAddress = getHouseKeypair()?.publicKey.toBase58() ?? null;
    } catch (e) {
      walletAddress = null;
    }

    // Open positions
    let openPositions = [];
    try {
      openPositions = await watchlistService.getOpenPositions(dryRun);
    } catch (e) {
      openPositions = [];
    }

    // Deployed SOL = sum of open position sizes
    let deployedSol = 0;
    for (const p of openPositions) {
      deployedSol += (p.amount_sol || 0);
    }
    const freeSol = walletSol !== null ? walletSol - deployedSol : null;

    // Build watched_tokens source map and positions strategy map
    const db = watchlistService.getDb();
    const watchedRows = db.prepare("SELECT mint_address, added_by_agent FROM watched_tokens").all() as any[];
    const sourceMap = new Map<string, string>();
    for (const r of watchedRows) {
      if (r.added_by_agent) sourceMap.set(r.mint_address, r.added_by_agent);
    }
    let positionsStrategyMap = new Map<string, string>();
    try {
      const posRows = db.prepare("SELECT mint_address, strategy_id FROM positions WHERE strategy_id IS NOT NULL").all() as any[];
      for (const r of posRows) {
        positionsStrategyMap.set(r.mint_address, r.strategy_id);
      }
    } catch (e) {
      // Older schema may not have strategy_id column
    }

    // Build buys map for pairing sells to buys (for PnL computation)
    const buyRows = db.prepare(
      `SELECT id, mint, sol_in, created_at FROM trades WHERE side = 'BUY' AND sol_in IS NOT NULL`
    ).all() as any[];
    const buys = new Map<string, any[]>();
    for (const r of buyRows) {
      if (!buys.has(r.mint)) buys.set(r.mint, []);
      buys.get(r.mint)!.push(r);
    }
    // Sort buy lists by created_at ascending
    for (const [mint, list] of buys.entries()) {
      list.sort((a, b) => a.created_at - b.created_at);
    }

    // Open positions with strategy exits, age, and source
    const positions = openPositions.map((p: any) => {
      let exits = null;
      if (p.strategy_id) {
        try {
          const recipe = loadRecipeById(p.strategy_id);
          if (recipe && recipe.recipe.exits) {
            exits = {
              tp_pct: recipe.recipe.exits.tp_pct ?? null,
              stop_pct: recipe.recipe.exits.stop_pct ?? null,
              clock_sec: recipe.recipe.exits.clock_sec ?? null,
              pool_drop_pct: recipe.recipe.exits.pool_drop_pct ?? null
            };
          }
        } catch (e) {
          exits = null;
        }
      }
      // Age: handle entered_at as seconds or milliseconds
      let ageSec = 0;
      if (p.entered_at) {
        let enteredMs: number;
        if (typeof p.entered_at === 'number') {
          enteredMs = p.entered_at < 1e12 ? p.entered_at * 1000 : p.entered_at;
        } else {
          // Text timestamp (SQLite TIMESTAMP)
          enteredMs = new Date(p.entered_at).getTime();
        }
        ageSec = Math.floor((Date.now() - enteredMs) / 1000);
      }
      const source = sourceMap.get(p.mint_address) || null;
      return {
        symbol: p.symbol || "",
        mint: p.mint_address,
        strategy_id: p.strategy_id || null,
        source: source,
        size_sol: p.amount_sol || 0,
        entry_price: p.entry_price_usd || 0,
        mark_price: p.current_price_usd || 0,
        unrealized_sol: p.unrealized_pnl_sol || 0,
        unrealized_pct: p.unrealized_pnl_pct || 0,
        age_sec: ageSec,
        tp_pct: exits?.tp_pct ?? null,
        stop_pct: exits?.stop_pct ?? null,
        clock_sec: exits?.clock_sec ?? null,
        pool_drop_pct: exits?.pool_drop_pct ?? null
      };
    });

    // Recent fills (last 20) with PnL for SELLs
    let recentFills = [];
    try {
      const rows = db.prepare(
        `SELECT id, mint, symbol, side, status, reason, created_at, sol_in, sol_out FROM trades ORDER BY id DESC LIMIT 20`
      ).all() as any[];
      // Work on a copy of buys for pairing
      const buyPairs = new Map(buys);
      for (const row of buyPairs.values()) {
        buyPairs.set(row[0].mint, [...row]);
      }
      recentFills = rows.map((r: any) => {
        let pnlSol: number | null = null;
        let strategyId: string | null = null;
        if (r.side === 'SELL' && r.sol_out !== null) {
          // Find paired buy for this mint
          const list = buyPairs.get(r.mint);
          if (list && list.length > 0) {
            let best = null;
            for (const b of list) {
              if (b.created_at < r.created_at) best = b;
              else break;
            }
            if (best) {
              pnlSol = r.sol_out - best.sol_in;
              const idx = list.indexOf(best);
              if (idx >= 0) list.splice(idx, 1);
            }
          }
        }
        // Look up strategy_id from the position (same map for buys and sells)
        strategyId = positionsStrategyMap.get(r.mint) || null;
        return {
          ts: r.created_at,
          side: r.side,
          symbol: r.symbol || "",
          mint: r.mint || "",
          strategy_id: strategyId,
          pnl_sol: pnlSol,
          reason: r.reason || ""
        };
      });
    } catch (e) {
      recentFills = [];
    }

    // Matching status
    let matchingEnabled = false;
    let recipeCount = 0;
    try {
      matchingEnabled = recipesEvaluator.isMatching();
      recipeCount = recipesEvaluator.getEnabledCount();
    } catch (e) {
      matchingEnabled = false;
      recipeCount = 0;
    }

    // Unrealized for open positions
    let unrealizedSol = 0;
    for (const p of positions) {
      unrealizedSol += p.unrealized_sol;
    }

    return c.json({
      ok: true,
      wallet: {
        sol: walletSol,
        deployed_sol: deployedSol,
        free_sol: freeSol,
        mode: walletMode,
        // 39d-1: header mode pill + LIVE-confirm inputs, all engine-sourced
        address: walletAddress,
        max_trade_size_sol: configService.getNumberSafe("MAX_TRADE_SIZE_SOL", getMaxTradeSizeSol()),
        // 39e item 1: effective caps the risk gate actually enforces
        // (plane cache, env fail-safe) — the desk strip can no longer
        // disagree with checkBuyRisk the way the 39a table recorded.
        max_deployed_sol: configService.getNumberSafe("MAX_DEPLOYED_SOL", getMaxDeployedSol()),
        max_daily_loss_sol: configService.getNumberSafe("MAX_DAILY_LOSS_SOL", getMaxDailyLossSol()),
        // 39d-3: effective URL (plane wins, env fallback) — /desk shows
        // the endpoint the engine is actually calling.
        rpc_host: (() => {
          try {
            return new URL(configService.effectiveSolRpcUrl()).host;
          } catch {
            return configService.effectiveSolRpcUrl();
          }
        })()
      },
      session: {
        realized_sol: realizedToday,
        unrealized_sol: unrealizedSol,
        open_count: positions.length
      },
      matching: {
        enabled: matchingEnabled,
        recipe_count: recipeCount
      },
      positions: positions,
      recent: recentFills
    });
  } catch (e: any) {
    return c.json({ ok: false, error: e.message }, 500);
  }
});

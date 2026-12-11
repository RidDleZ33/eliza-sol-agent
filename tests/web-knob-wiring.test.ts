// 39a — web knob audit fixtures (DEV-PROCESS v1.2: drive the SHIPPED routes).
//
// Three one-line-class wiring fixes shipped with the 39a audit, each pinned
// here (anti-vacuity: all three FAILED against the pre-fix tree):
//   1. GET /swarm/status `dry_run` read raw `process.env.DRY_RUN === "1"`
//      while execution truth is isDryRun() (env.ts DRY_RUN/DRY_RUN_MODE
//      fail-closed) OR configService DRY_RUN_MODE (what
//      TradeExecutionService.executeBuy actually gates on, TES:718).
//      Measured live at audit: desk paper (DRY_RUN=true, crash-recovery
//      mode DRY_RUN, [DRY_RUN] BUY logs) while the UI's Mode stat read
//      "Live" — the exact FAKE-knob class the 39a prompt names.
//   2. web/ai.ts sample_tape dynamic import "../../tape/backtest.ts"
//      resolved OUTSIDE src/ (repo-root tape/, nonexistent). Reproduced
//      live pre-fix: POST /ai/tools/sample_tape ->
//      {ok:true,result:{ok:false,errors:["Cannot find module"]}}.
//      Post-fix the tool resolves the real module and returns its result
//      shape (the tool's `.policies.map` contract mismatch is a separate
//      finding — NOT asserted here; see the 39a table).
//   3. ConfigService.set() called `logger.info` with NO logger in scope
//      (utils/logger.ts is dead and unimported; LoggerService.ts is the
//      live one). Measured pre-fix via the shipped service:
//      ReferenceError: logger is not defined — the Telegram /set command
//      replied "❌ Failed" while the cache update + persist had ALREADY
//      landed (partial-state mutation through a thrown setter). setString
//      swallowed the same error. Fixed with the LoggerService import the
//      live app already carries (no new cycle: LoggerService ->
//      ConfigService is the existing direction).
//
// Env posture this fixture relies on (measured at authoring):
//   - DRY_RUN/DRY_RUN_MODE inherited from .env ("true"/"true") -> isDryRun()
//     true regardless of operator drift (isDryRun memoizes on first call).
//   - The app is a bare Hono export — routes run WITHOUT index.ts boot, so
//     the recipesEvaluator singleton stays matching=false/enabledCount=0
//     deterministically (RECIPES_ENABLED never read: the boot gate lives in
//     index.ts:205, not app.ts — itself a 39a table row). /swarm/status
//     opens operator recipes.db READ-ONLY for auto_start_count; sample_tape
//     opens the tape day files READ-ONLY. No operator db is ever written.
//   - WEB_TOKEN unset here -> the app's auth middleware is open.

import { describe, test, expect } from "bun:test";
import { app } from "../src/web/app.ts";
import { configService } from "../src/services/ConfigService.ts";
import { isDryRun } from "../src/utils/env.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";

describe("39a: /swarm/status dry_run reports execution truth", () => {
  test("shipped route returns dry_run=true while the env says paper", async () => {
    // Preconditions pinned so the assertion is never vacuous: env truth is
    // paper, and the raw expression the route USED to read is false.
    expect(isDryRun()).toBe(true);
    expect(process.env.DRY_RUN === "1").toBe(false);

    const res = await app.request("/swarm/status");
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    // The field the UI Mode stat binds (index.html:1772) must agree with
    // execution, not with one raw env string.
    expect(body.dry_run).toBe(true);
  });

  test("dry_run agrees with the executor's gate (39d-1 single source)", async () => {
    // 39a wrote this as `isDryRun() || getBoolean("DRY_RUN_MODE")` — the
    // 0C combined gate. 39d-1 killed the env ceiling (user-locked: env is
    // the first-run seed only), so the executor truth is now the shipped
    // mapper itself; the route must mirror IT, not re-derive the old OR
    // (which stayed green under a paper row but would go red the first
    // time an honest operator flips the desk live).
    const executorTruth = tradeExecutionService.paperMode();
    const res = await app.request("/swarm/status");
    const body: any = await res.json();
    expect(body.dry_run).toBe(executorTruth);
  });
});

describe("39a: ai.ts sample_tape resolves the real tape module", () => {
  test("shipped tool route no longer fails with Cannot find module", async () => {
    const res = await app.request("/ai/tools/sample_tape", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ window_hours: 6 }),
    });
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    // Pre-fix the inner result was {ok:false, errors:["Cannot find module
    // '../../tape/backtest.ts' imported from .../src/web/ai.ts"]}.
    expect(JSON.stringify(body.result).includes("Cannot find module")).toBe(false);
    expect(body.result.ok).toBe(true);
  });
});

describe("39a: ConfigService.set survives its success-log line", () => {
  test("set() resolves without ReferenceError and the value is live", async () => {
    // Pre-fix: the DB persist + cache set landed, then the success-log line
    // threw ReferenceError (logger not defined) — callers (Telegram /set)
    // saw failure while state had already mutated.
    const original = configService.get("SLIPPAGE_BPS");
    try {
      await expect(configService.set("SLIPPAGE_BPS", "60")).resolves.toBeUndefined();
      expect(configService.getNumber("SLIPPAGE_BPS")).toBe(60);
    } finally {
      // Restore via the shipped setter (idempotent; also proves the fix
      // works twice).
      await configService.set("SLIPPAGE_BPS", original);
      expect(configService.getNumber("SLIPPAGE_BPS")).toBe(parseFloat(original));
    }
  });
});

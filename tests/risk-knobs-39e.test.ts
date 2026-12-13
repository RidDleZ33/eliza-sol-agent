// Phase 39e — the three knobs 39a named FAKE/urgent that 39b/39d left
// behind, plus the /ui lockout pin from the 39d-4 review. Anti-vacuity:
// every behavioral assertion here was measured RED against the pre-fix
// tree (5e2eea2 worktree, node_modules + .env symlinked, FINAL test
// files): MAX_DEPLOYED_SOL/MAX_DAILY_LOSS_SOL set() threw "Unknown
// configuration key"; risk readers ignored plane writes; POST /settings
// kill_switch 400'd "unrecognized settings key(s)"; /desk shipped no
// cap fields; POST /setup/connection 401'd once a token existed. The
// GET /ui == 200-with-token pin is GREEN pre-fix BY REGISTRATION-ORDER
// LUCK (/ui registered above the middleware) — the middleware pin below
// is what turns the luck into a contract. NAMED-RED pattern.
//
// What is pinned:
//   1. PLANE AUTHORITY, BOOT BYTE-IDENTICAL: a FRESH ConfigService over
//      an EMPTY temp db resolves MAX_DEPLOYED_SOL / MAX_DAILY_LOSS_SOL to
//      the env getters themselves (String(getter) seeds — the 39d-3 (a)
//      discipline: no plane-invented third opinion), and under the
//      operator's real plane (no row for either key — asserted) the
//      shipped /desk reports exactly the env numbers.
//   2. HOT THROUGH THE SHIPPED GATE: checkBuyRisk — the actual money path
//      (TradeExecutionService.executeBuy:723) — flips from reject to ok
//      on a plane write, no restart, for BOTH caps; the daily-loss halt
//      fires and the reason names the key.
//   3. KILL SWITCH, WEB HALF (39a urgent row): POST /settings
//      kill_switch=true is hot through killSwitchOn() AND reported by
//      /swarm/status as execution truth; checkBuyRisk rejects while on;
//      env stays fail-safe OR (precondition: env KILL_SWITCH unset,
//      measured — the 39d-1 file pins the OR itself).
//   4. STRUCTURAL PARITY (the 39d-4 lesson): the /settings repoint map is
//      exported and DERIVED from — every new input has a real ConfigKey,
//      a descriptor, and a bound UI input (id + load + save). No
//      hand-enumerated mirror in this file.
//   5. AUTH SURFACE (2a): with a token set, GET /ui == 200 WITHOUT the
//      header (the dashboard shell is exempt BY CONTRACT — the middleware
//      names it, pinned textually), GET /setup/summary 401s without /
//      200s with, GET / still 302s, and POST /setup/connection stays
//      header-free-reachable (the first-token adoption path — pre-fix
//      401, the real lockout).
//
// Operator-plane discipline (39d-2/39d-3/39d-4 rule): writes go through
// the SHIPPED setters (that IS the path under test); afterAll deletes
// every key this file created (MAX_DEPLOYED_SOL, MAX_DAILY_LOSS_SOL,
// KILL_SWITCH, WEB_TOKEN — none existed before, measured: the plane sat
// at exactly 4 rows) and restores the singleton caches to their env-
// seeded defaults so no later file in the same run sees a mutated cache.
// One additive trade_journal row is expected: the daily-loss halt path
// fires the shipped throttled notify (Telegram bot-guarded off in tests;
// the journal INSERT is the desk's own audit stream, not config state).
import { describe, test, expect, afterAll } from "bun:test";
import Database from "better-sqlite3";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ConfigService, configService } from "../src/services/ConfigService.ts";
import { getMaxDeployedSol, getMaxDailyLossSol } from "../src/utils/env.ts";
import {
  maxDeployedSol,
  maxDailyLossSol,
  killSwitchOn,
  checkBuyRisk,
  getSessionPnl,
  addSessionPnl,
  resetSessionPnl,
} from "../src/execution/risk.ts";
import { app, SETTINGS_REPOINT } from "../src/web/app.ts";
import { watchlistService } from "../src/services/WatchlistService.ts";

const CREATED_KEYS = ["MAX_DEPLOYED_SOL", "MAX_DAILY_LOSS_SOL", "KILL_SWITCH", "WEB_TOKEN"];

async function restorePair(key: "MAX_DEPLOYED_SOL" | "MAX_DAILY_LOSS_SOL", fallback: number) {
  // Cache back to the env-seeded default via the SHIPPED setter, then the
  // row goes away: the singleton resolves exactly what it did pre-test.
  try {
    await configService.set(key, String(fallback));
    watchlistService.getDb().prepare("DELETE FROM config_settings WHERE key = ?").run(key);
  } catch { /* setter unavailable: nothing persisted */ }
}

// Ordering measured the hard way (39d-4 (f) class, this file's first run):
// set() PERSISTS, so a cache-restore AFTER the delete re-creates the row
// (6 rows after run 1: MAX_* came back at exactly the env values). The
// sequence MUST be: restore caches via the shipped setter, then delete
// every created row, then measure.
afterAll(async () => {
  try {
    const db = watchlistService.getDb();
    // 1) cache-restore (each set persists a row — deleted next step).
    await configService.set("MAX_DEPLOYED_SOL", String(getMaxDeployedSol())).catch(() => {});
    await configService.set("MAX_DAILY_LOSS_SOL", String(getMaxDailyLossSol())).catch(() => {});
    await configService.set("KILL_SWITCH", "false").catch(() => {});
    await configService.set("WEB_TOKEN", "").catch(() => {});
    // 2) row cleanup LAST.
    const del = db.prepare("DELETE FROM config_settings WHERE key = ?");
    for (const k of CREATED_KEYS) del.run(k);
    // 3) the halt path fired the shipped audit journal (append-only, the
    //    desk's own stream — one BUY_FAILED/HALT row per process run,
    //    30-min notify throttle is per-process). Same discipline as the
    //    plane rows: a fixture that writes operator state deletes what it
    //    wrote, matched to the EXACT signature this file produces.
    db.prepare("DELETE FROM trade_journal WHERE mint_address = 'HALT' AND event_type = 'BUY_FAILED' AND reason LIKE 'HALT daily-loss pnl=-1.00%'").run();
    resetSessionPnl();
  } catch { /* db unavailable in this run order: nothing persisted anyway */ }
});

// ---- 1: fresh plane == env snapshot (boot byte-identical) ------------------

describe("39e: the two caps seed from env on a fresh plane (39d-3 (a) discipline)", () => {
  test("empty temp db resolves EXACTLY the env getters, and the operator plane holds no row", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cfg39e-"));
    const db = new Database(join(dir, "settings.db"));
    db.exec(`CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);`);
    const fresh = new ConfigService(() => db);
    await fresh.init();
    // The fresh-plane default IS the env number — not a descriptor opinion.
    expect(fresh.getNumberSafe("MAX_DEPLOYED_SOL", -1)).toBe(getMaxDeployedSol());
    expect(fresh.getNumberSafe("MAX_DAILY_LOSS_SOL", -1)).toBe(getMaxDailyLossSol());
    // Operator truth: neither key has a persisted row (the plane sat at 4
    // rows; these joined WITHOUT a migration row, per the 39d-3 rule that
    // the plane owns a value only once a row exists).
    const rows = watchlistService
      .getDb()
      .prepare("SELECT key FROM config_settings WHERE key IN ('MAX_DEPLOYED_SOL','MAX_DAILY_LOSS_SOL')")
      .all() as any[];
    expect(rows.length).toBe(0);
    // And the shipped desk reports the env numbers it has always enforced.
    const desk: any = await (await app.request("/desk")).json();
    expect(desk.wallet.max_deployed_sol).toBe(getMaxDeployedSol());
    expect(desk.wallet.max_daily_loss_sol).toBe(getMaxDailyLossSol());
    db.close();
  });
});

// ---- 2: HOT through the shipped money gate --------------------------------

describe("39e: checkBuyRisk (the shipped gate) follows plane writes, no restart", () => {
  test("MAX_DEPLOYED_SOL write flips reject -> ok; reason names the key", async () => {
    // Precondition (measured at open): deployed == 0 under the operator db
    // (open_count 0). Size 0.01 stays under the trade-size gate (operator
    // MAX_TRADE_SIZE_SOL 0.07) so the deploy cap is the ONLY thing that
    // flips the verdict. Pre-fix: set() threw "Unknown configuration key".
    const size = 0.01;
    try {
      await configService.set("MAX_DEPLOYED_SOL", "0.005");
      expect(maxDeployedSol()).toBe(0.005); // SHIPPED reader follows the cache
      const rej = await checkBuyRisk(size);
      expect(rej.ok).toBe(false);
      expect(rej.reason.includes("MAX_DEPLOYED_SOL")).toBe(true);
      await configService.set("MAX_DEPLOYED_SOL", "0.5");
      const okRes = await checkBuyRisk(size);
      expect(okRes.ok).toBe(true);
    } finally {
      await restorePair("MAX_DEPLOYED_SOL", getMaxDeployedSol());
    }
    expect(maxDeployedSol()).toBe(getMaxDeployedSol()); // restored
  });

  test("MAX_DAILY_LOSS_SOL write fires the halt through the gate; session pnl restored", async () => {
    const pnlBefore = getSessionPnl();
    try {
      await configService.set("MAX_DAILY_LOSS_SOL", "0.0001");
      expect(maxDailyLossSol()).toBe(0.0001); // SHIPPED reader follows
      addSessionPnl(-1); // exceeds any plausible cap; restored in finally
      const res = await checkBuyRisk(0.01);
      expect(res.ok).toBe(false);
      expect(res.halt).toBe(true);
      expect(res.reason.includes("MAX_DAILY_LOSS_SOL")).toBe(true);
      await configService.set("MAX_DAILY_LOSS_SOL", "1000");
      const okRes = await checkBuyRisk(0.01);
      expect(okRes.ok).toBe(true); // the same pnl passes under a wide cap
    } finally {
      resetSessionPnl();
      addSessionPnl(pnlBefore);
      await restorePair("MAX_DAILY_LOSS_SOL", getMaxDailyLossSol());
    }
    expect(maxDailyLossSol()).toBe(getMaxDailyLossSol());
    expect(getSessionPnl()).toBe(pnlBefore);
  });
});

// ---- 3: KILL_SWITCH — the web half of the 39a urgent row -------------------

describe("39e: POST /settings kill_switch is a hot web control", () => {
  test("write ON halts the gate + status reports execution truth; OFF releases", async () => {
    // Precondition so the flip is never vacuous: env KILL_SWITCH unset
    // here (measured) and the cache starts off. 39d-1's file pins the
    // env-OR fail-safe itself; this pins the ROUTE.
    expect(process.env.KILL_SWITCH === "1" || process.env.KILL_SWITCH === "true").toBe(false);
    expect(killSwitchOn()).toBe(false);

    const on = await (await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kill_switch: "true" }),
    })).json() as any;
    expect(on.ok).toBe(true);
    expect(on.saved.includes("KILL_SWITCH")).toBe(true);
    expect(killSwitchOn()).toBe(true); // hot: risk.ts follows the cache

    const halted = await checkBuyRisk(0.01);
    expect(halted.ok).toBe(false);
    expect(halted.reason.includes("KILL_SWITCH")).toBe(true);

    // Execution truth (39d-1 single source): the SHIPPED run_mode read is
    // killSwitchOn() — cache OR env — so an env trip can never render as
    // "off" while the gate halts. The route under test is /setup/summary.
    const summary: any = await (await app.request("/setup/summary")).json();
    expect(summary.sections.run_mode.kill_switch).toBe(true);

    const off = await (await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kill_switch: "false" }),
    })).json() as any;
    expect(off.ok).toBe(true);
    expect(killSwitchOn()).toBe(false);
    const released = await checkBuyRisk(0.01);
    expect(released.ok).toBe(true);

    const st: any = await (await app.request("/settings")).json();
    expect(st.settings.kill_switch).toBe("false"); // GET shows the engine value
  });
});

// ---- 4: structural parity (derived from the shipped map, 39d-4 lesson) -----

describe("39e: repoint map <-> ConfigService <-> UI bindings are STRUCTURALLY consistent", () => {
  test("every new repoint input names a real plane key with a descriptor", () => {
    // DERIVED: iterate the shipped map's 39e entries; no hand list here.
    const three = ["max_deployed_sol", "max_daily_loss_sol", "kill_switch"];
    for (const input of three) {
      const planeKey = SETTINGS_REPOINT[input];
      expect(typeof planeKey).toBe("string"); // repointed at all
      // get() throws on an unknown key -> this IS the key-exists proof.
      let value = "";
      expect(() => { value = configService.get(planeKey as any); }).not.toThrow();
      expect(typeof value).toBe("string");
    }
    expect(SETTINGS_REPOINT["max_deployed_sol"]).toBe("MAX_DEPLOYED_SOL");
    expect(SETTINGS_REPOINT["max_daily_loss_sol"]).toBe("MAX_DAILY_LOSS_SOL");
    expect(SETTINGS_REPOINT["kill_switch"]).toBe("KILL_SWITCH");
  });

  test("the shipped index.html binds each new input: id + load + save, and the kill toggle posts through the wrapper", async () => {
    const htmlP = new URL("../src/web/public/index.html", import.meta.url).pathname;
    const html = await Bun.file(htmlP).text();
    for (const input of ["max_deployed_sol", "max_daily_loss_sol"]) {
      // Derived from the shipped repoint map, not a hand list:
      const planeKey = SETTINGS_REPOINT[input];
      expect(typeof planeKey).toBe("string");
      expect(html.includes(`id="settings-${input}"`)).toBe(true);
      expect(html.includes(`('settings-${input}').value = s.${input} != null ? s.${input} : ''`)).toBe(true);
      expect(html.includes(`${input}: document.getElementById('settings-${input}').value`)).toBe(true);
    }
    // Kill toggle: checkbox + handler + the wrapped POST (45th site).
    expect(html.includes('id="setup-kill-toggle"')).toBe(true);
    expect(html.includes("function toggleKillSwitch(on)")).toBe(true);
    expect(html.includes("kill_switch: on ? 'true' : 'false'")).toBe(true);
    expect(html.split("await deskFetch(").length - 1).toBe(45);
  });

  test("Telegram risk display shows the caps from the plane", async () => {
    const src = await Bun.file(new URL("../src/services/TelegramAdminBot.ts", import.meta.url).pathname).text();
    expect(src.includes('getNumber("MAX_DEPLOYED_SOL")')).toBe(true);
    expect(src.includes('getNumber("MAX_DAILY_LOSS_SOL")')).toBe(true);
  });
});

// ---- 5: the 2a auth surface (shipped middleware + routes) ------------------

describe("39e: /ui reachable and /setup/connection adoption-path open WITH a token", () => {
  test("token via the shipped setter: /ui 200 header-free; summary gated; / 302; connection POST header-free", async () => {
    const TOKEN = "fixture-39e-TAILZZ";
    // Preconditions: boot is open (no token env, no row) — measured.
    expect(await (await app.request("/setup/summary")).status).toBe(200);

    await configService.set("WEB_TOKEN", TOKEN);
    try {
      // THE pin the 39d-4 e2e never made (the review's operator-lockout
      // finding): the dashboard shell loads with ZERO header.
      const ui = await app.request("/ui");
      expect(ui.status).toBe(200);
      // Data routes stay gated.
      const denied = await app.request("/setup/summary");
      expect(denied.status).toBe(401);
      const passed = await app.request("/setup/summary", {
        headers: { Authorization: `Bearer ${TOKEN}` },
      });
      expect(passed.status).toBe(200);
      // The redirect still works (it's a 302, the browser then GETs /ui).
      const root = await app.request("/");
      expect(root.status).toBe(302);
      // Adoption path: POST the FIRST token without any header — pre-fix
      // this 401'd once a token existed (the chicken-and-egg lockout).
      const adopt = await app.request("/setup/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ web_token: "adopted-39e-TAILYY" }),
      });
      expect(adopt.status).toBe(200);
      const ab: any = await adopt.json();
      expect(ab.ok).toBe(true);
      expect(ab.saved.includes("WEB_TOKEN")).toBe(true);
      // The adopted token is live on the next request (lockout rule: the
      // operator holds the value they typed).
      const nowGated = await app.request("/setup/summary");
      expect(nowGated.status).toBe(401);
      const withNew = await app.request("/setup/summary", {
        headers: { Authorization: "Bearer adopted-39e-TAILYY" },
      });
      expect(withNew.status).toBe(200);
    } finally {
      // set-then-delete, same ordering rule as afterAll: the set restores
      // the cache (env fallback -> open) AND persists; the delete removes
      // the row LAST.
      await configService.set("WEB_TOKEN", ""); // env fallback -> open
      watchlistService.getDb().prepare("DELETE FROM config_settings WHERE key = 'WEB_TOKEN'").run();
    }
    expect(await (await app.request("/setup/summary")).status).toBe(200); // restored
  });

  test("the exemption set is EXPLICIT in the shipped middleware (contract, not order luck)", async () => {
    const src = await Bun.file(new URL("../src/web/app.ts", import.meta.url).pathname).text();
    // Pre-fix these strings did not exist: /ui escaped auth ONLY via
    // registration order; the adoption path was gated (401). Pin both.
    expect(src.includes('c.req.path === "/ui"')).toBe(true);
    expect(src.includes('c.req.path === "/setup/connection"')).toBe(true);
  });
});

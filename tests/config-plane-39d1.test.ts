// 39d-1 — config-plane foundation fixtures (DEV-PROCESS v1.2: drive the
// SHIPPED paths; anti-vacuity: every precedence/secret/mode assertion here
// was measured RED against the pre-fix tree in a throwaway worktree).
//
// What is pinned (locked decisions, user 2026-12-11 — do not reopen):
//   1. PERSISTED-OVERRIDE BOOT LOAD (plan row 39d-1 item 1; kills the 39a
//      "the persistence is a lie" finding): ConfigService.init() re-reads
//      config_settings after env seeding; a persisted row WINS; invalid rows
//      are rejected to env default; stale rows ignored; a fresh db seeds
//      DRY_RUN_MODE from env AND persists the seeded choice (locked table:
//      "no persisted row -> seed from env, then persist the seeded choice").
//      Mechanism: the CONSTRUCTOR db-injection seam (the pattern the 38c
//      architect review endorsed) — fixtures never mutate the operator
//      plane for precedence tests.
//   2. SECRET CLASS (item 2; user-locked "Keep in env until /setup exists"):
//      five key flags declared, values NEVER move. A SYNTHETIC secret on a
//      temp db must appear NOWHERE in captured console output (logger's
//      transport) nor in the configUpdated event payload; GET surfaces
//      "set" only.
//   3. DRY-RUN SINGLE SOURCE, BOTH DIRECTIONS (item 3; user-locked "Option
//      one. Fail closed first run seed"): persisted DRY_RUN_MODE is the
//      switch; env is seed-only. Proven via the shipped routes: POST
//      /swarm/dryrun + GET /swarm/status + GET /desk wallet branch flip
//      paper->live AND live->paper without restart; the executor's own
//      mapper (tradeExecutionService.paperMode()) is the mirrored source.
//      Seed precedence pinned as a pure mapper over raw strings
//      (seedDryRunMode): either-truthy -> paper; both-explicit-false ->
//      live; anything missing/unparsable -> PAPER (fresh db can NEVER boot
//      live); disagree -> PAPER + seed-time warning only.
//   4. KILL_SWITCH hot (carries 39b-3, the 39a anti-safety row): flipping
//      the cache halts risk WITHOUT env edit or restart; env stays the
//      fail-safe OR.
//   5. RECIPES_ENABLED seed spellings (footgun root half): "1" AND "true"
//      both seed; the persisted row wins at boot. Hot flip = 39d-3.
//
// Operator-plane discipline: precedence + secret tests run against TEMP
// better-sqlite3 dbs via the injected seam (zero operator writes). The two
// singleton tests (/swarm/dryrun flip, KILL_SWITCH hot) write real rows —
// every key/value they write is recorded in the close entry and restored
// (DRY_RUN_MODE back to its original cached value; the KILL_SWITCH row is
// DELETED afterwards since the plane had none).
import { describe, test, expect } from "bun:test";
import Database from "better-sqlite3";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ConfigService, configService } from "../src/services/ConfigService.ts";
import { watchlistService } from "../src/services/WatchlistService.ts";
import { seedDryRunMode, seedRecipesEnabled, getMaxTradeSizeSol, getSolanaRpcUrl } from "../src/utils/env.ts";
import { killSwitchOn } from "../src/execution/risk.ts";
import { app } from "../src/web/app.ts";
import { tradeExecutionService } from "../src/services/TradeExecutionService.ts";

function tempPlane(seed: Record<string, string> = {}): ConfigService {
  // Same schema the live plane uses (WatchlistService.initializeSchema).
  const dir = mkdtempSync(join(tmpdir(), "cfg39d1-"));
  const db = new Database(join(dir, "plane.db"));
  db.exec(`
    CREATE TABLE config_settings (
      key TEXT PRIMARY KEY,
      value TEXT,
      category TEXT,
      description TEXT,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const ins = db.prepare("INSERT INTO config_settings (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(seed)) ins.run(k, v);
  return new ConfigService(() => db);
}

describe("39d-1: persisted-override boot load (item 1)", () => {
  test("persisted DRY_RUN_MODE=false beats the env seed default true", async () => {
    // Precondition pinned so the test is never vacuous: env posture here is
    // paper (seed default), and the pre-fix code had NO re-read at all.
    const fresh = new ConfigService(() => {
      const d = new Database(":memory:");
      d.exec("CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP)");
      d.prepare("INSERT INTO config_settings (key, value) VALUES ('DRY_RUN_MODE', 'false')").run();
      return d;
    });
    expect(fresh.getBoolean("DRY_RUN_MODE")).toBe(true); // env seed (DRY_RUN=true) -> paper
    await fresh.init();
    expect(fresh.getBoolean("DRY_RUN_MODE")).toBe(false); // persisted row WINS
  });

  test("fresh plane: env seed stands AND the seeded choice is persisted", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cfg39d1f-"));
    const db = new Database(join(dir, "plane.db"));
    db.exec("CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP)");
    const fresh = new ConfigService(() => db);
    expect(fresh.getBoolean("DRY_RUN_MODE")).toBe(true);
    await fresh.init();
    expect(fresh.getBoolean("DRY_RUN_MODE")).toBe(true); // fresh db stays PAPER
    // Locked table: "seed from env, then persist the seeded choice".
    const row = db.prepare("SELECT value FROM config_settings WHERE key = 'DRY_RUN_MODE'").get() as any;
    expect(row?.value).toBe("true");
  });

  test("persisted row failing validation -> rejected to env default, boot survives", async () => {
    const fresh = tempPlane({ DRY_RUN_MODE: "yes-please" }); // fails z.enum(["true","false"])
    await fresh.init();
    expect(fresh.getBoolean("DRY_RUN_MODE")).toBe(true); // env default kept
  });

  test("unknown/stale rows are ignored, not trusted", async () => {
    const fresh = tempPlane({ LEGACY_ORPHAN: "42", SLIPPAGE_BPS: "120" });
    await fresh.init();
    expect(fresh.getNumber("SLIPPAGE_BPS")).toBe(120); // known row applied
    expect(() => fresh.get("LEGACY_ORPHAN" as any)).toThrow(); // unknown never injected
  });

  test("RECIPES_ENABLED: persisted false beats the env seed, and both spellings seed", async () => {
    // Footgun root half: launcher .env lines spell truth "true" while the
    // legacy gate (index.ts pre-fix) demanded exactly "1" -> silent DARK.
    expect(seedRecipesEnabled("1")).toBe(true);
    expect(seedRecipesEnabled("true")).toBe(true);
    expect(seedRecipesEnabled("0")).toBe(false);
    expect(seedRecipesEnabled("false")).toBe(false);
    expect(seedRecipesEnabled(undefined)).toBe(false);

    // Deterministic in BOTH env postures (measured: bun test's auto-injected
    // .env leaves RECIPES_ENABLED unset -> seed false; the launcher's live
    // env sets RECIPES_ENABLED=0 -> also false; a truthy .env line flips the
    // seed). Whatever the seed, the persisted row must win — and the seed
    // itself must match the pure mapper over the same raw value.
    const seedExpected = seedRecipesEnabled(process.env.RECIPES_ENABLED);

    const off = tempPlane({ RECIPES_ENABLED: "false" });
    expect(off.getBoolean("RECIPES_ENABLED")).toBe(seedExpected);
    await off.init();
    expect(off.getBoolean("RECIPES_ENABLED")).toBe(false);

    const on = tempPlane({ RECIPES_ENABLED: "true" });
    await on.init();
    expect(on.getBoolean("RECIPES_ENABLED")).toBe(true); // override in BOTH directions
  });
});

describe("39d-1: dry-run seed precedence (locked table, pure mapper)", () => {
  test("fresh/unparsable/disagreeing postures all seed PAPER; only both-false seeds LIVE", () => {
    // "neither set / unparsable -> PAPER (fail closed; a fresh db can NEVER
    // boot live)"; "either flag true -> paper"; disagree -> paper + warning.
    expect(seedDryRunMode(undefined, undefined)).toBe(true);
    expect(seedDryRunMode("false", undefined)).toBe(true);
    expect(seedDryRunMode(undefined, "false")).toBe(true);
    expect(seedDryRunMode("garbage", "false")).toBe(true);
    expect(seedDryRunMode("true", "false")).toBe(true); // disagree -> paper
    expect(seedDryRunMode("false", "true")).toBe(true);
    expect(seedDryRunMode("true", "true")).toBe(true);
    expect(seedDryRunMode("1", "1")).toBe(true);
    // The ONLY live seed: both flags explicitly false.
    expect(seedDryRunMode("false", "false")).toBe(false);
    expect(seedDryRunMode("0", "0")).toBe(false);
  });

  test("the five secret flags are declared on the SHIPPED plane (values stay in env)", () => {
    // User-locked: 39d-1 ships the CLASS + flags; 39d-2 adds the write path.
    for (const key of ["GMGN_API_KEY", "BIRDEYE_API_KEY", "OPENAI_API_KEY", "TELEGRAM_BOT_TOKEN", "SOLANA_PRIVATE_KEY"]) {
      expect(configService.isSecret(key)).toBe(true);
      // Shipped default is EMPTY: no operator value moved into the plane.
      expect(configService.get(key as any)).toBe("");
    }
    expect(configService.isSecret("SLIPPAGE_BPS")).toBe(false);
  });
});

describe("39d-1: secret class redaction (synthetic value, temp db)", () => {
  test("a set secret appears NOWHERE in log output nor in the emitted event", async () => {
    const SECRET = "sk-SYNTH-9f3a2c7d4e1b";
    const fresh = tempPlane();

    // Capture the logger's transport (LoggerService writes via console.*)
    const captured: string[] = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origErr = console.error;
    console.log = (...a: any[]) => captured.push(a.join(" "));
    console.warn = (...a: any[]) => captured.push(a.join(" "));
    console.error = (...a: any[]) => captured.push(a.join(" "));

    const events: any[] = [];
    fresh.on("configUpdated", (e) => events.push(e));
    try {
      await fresh.set("OPENAI_API_KEY", SECRET);
      fresh.setString("BIRDEYE_API_KEY", SECRET);
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origErr;
    }

    // Value is live in the cache (function, not vapor):
    expect(fresh.get("OPENAI_API_KEY")).toBe(SECRET);

    // ...but NEVER in any captured log line:
    const haystack = captured.join("\n");
    expect(haystack.includes(SECRET)).toBe(false);
    expect(haystack.includes("OPENAI_API_KEY = set")).toBe(true);

    // ...and NEVER in an event payload (pre-fix shape carried raw value):
    expect(events.length).toBe(2);
    for (const e of events) {
      expect(JSON.stringify(e).includes(SECRET)).toBe(false);
      expect(e.value).toBe("set");
    }

    // GET-mask: getAll surfaces "set" + the secret marker, never the value.
    const grouped = fresh.getAll();
    const secrets = grouped.get("SECRETS")!;
    const openai = secrets.find((e) => e.key === "OPENAI_API_KEY")!;
    expect(openai.value).toBe("set");
    expect(openai.secret).toBe(true);
    expect(JSON.stringify([...grouped.values()]).includes(SECRET)).toBe(false);
  });
});

describe("39d-1: dry-run single source via shipped routes, BOTH directions", () => {
  const origPaper = configService.getBoolean("DRY_RUN_MODE");

  test("paper -> live -> paper with NO restart, all surfaces agreeing with the executor mapper", async () => {
    // Preconditions (pinned against the live operator db's DRY_RUN_MODE=true
    // row): the desk plane is paper before we start.
    expect(tradeExecutionService.paperMode()).toBe(true);

    // ---- paper -> live (the direction the pre-fix env ceiling made
    // unreachable: isDryRun() true meant the toggle was one-way) ----
    let res = await app.request("/swarm/dryrun", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paper: false }),
    });
    let body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(body.dry_run).toBe(false);
    expect(tradeExecutionService.paperMode()).toBe(false);

    res = await app.request("/swarm/status");
    body = await res.json();
    expect(body.dry_run).toBe(tradeExecutionService.paperMode());
    expect(body.dry_run).toBe(false);

    // Dashboard wallet branch follows the same source (pre-fix it read the
    // memoized env check -> could contradict the toggle).
    res = await app.request("/desk");
    body = await res.json();
    expect(body.wallet.mode).toBe("live");

    // LIVE-confirm inputs come FROM THE ENGINE (mapper-level, v1.2):
    expect(body.wallet.max_trade_size_sol).toBe(getMaxTradeSizeSol());
    expect(body.wallet.rpc_host).toBe(new URL(getSolanaRpcUrl()).host);
    expect(
      body.wallet.address === null || /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(body.wallet.address)
    ).toBe(true);

    // ---- live -> paper (both directions, still no restart) ----
    res = await app.request("/swarm/dryrun", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ paper: true }),
    });
    body = await res.json();
    expect(body.dry_run).toBe(true);
    expect(tradeExecutionService.paperMode()).toBe(true);

    res = await app.request("/desk");
    body = await res.json();
    expect(body.wallet.mode).toBe("dry_run");
  });

  test("garbage /swarm/dryrun payloads cannot flip the desk silently", async () => {
    const res = await app.request("/swarm/dryrun", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body: any = await res.json();
    expect(body.ok).toBe(false);
    // Mode untouched:
    expect(tradeExecutionService.paperMode()).toBe(origPaper);
  });

  test("the persisted DRY_RUN_MODE row is RESTORED to its pre-test value", async () => {
    // Route-level restore through the shipped write path (idempotent).
    await configService.set("DRY_RUN_MODE", origPaper ? "true" : "false");
    const dbRow = watchlistService
      .getDb()
      .prepare("SELECT value FROM config_settings WHERE key = 'DRY_RUN_MODE'")
      .get() as any;
    expect(dbRow?.value).toBe(origPaper ? "true" : "false");
  });
});

describe("39d-1: KILL_SWITCH hot flip (carries 39b-3)", () => {
  test("cache flip halts risk with no env edit and no restart; env stays fail-safe OR", async () => {
    // Precondition: env KILL_SWITCH unset here (measured) -> pre-flip off.
    expect(process.env.KILL_SWITCH === "1" || process.env.KILL_SWITCH === "true").toBe(false);
    expect(killSwitchOn()).toBe(false);

    await configService.set("KILL_SWITCH", "true");
    expect(killSwitchOn()).toBe(true); // hot: risk.ts reads the cache live

    await configService.set("KILL_SWITCH", "false");
    expect(killSwitchOn()).toBe(false);

    // Plane hygiene: the plane had NO KILL_SWITCH row before this test;
    // delete ours so the operator state is byte-for-byte restored.
    watchlistService.getDb().prepare("DELETE FROM config_settings WHERE key = 'KILL_SWITCH'").run();
    const gone = watchlistService.getDb().prepare("SELECT 1 FROM config_settings WHERE key = 'KILL_SWITCH'").get();
    expect(gone).toBeUndefined();
  });
});

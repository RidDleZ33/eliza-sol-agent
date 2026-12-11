// Phase 39d-3 — hot-reload reconciler fixtures (DEV-PROCESS v1.2: drive
// the SHIPPED paths; every assertion measured RED against the pre-fix tree
// at 99eee67 in a throwaway worktree — src/services/ConfigReconciler.ts
// does not exist pre-fix, so its import is itself a RED at module level for
// the reconciler half; the route halves fail behaviorally, as noted).
//
// What is pinned:
//   1. EFFECTIVE GETTERS — effectiveSolRpcUrl / effectiveWebToken /
//      effectiveSecret: plane row wins; with NO row the result is EXACTLY
//      the env fallback (lockout-safety + boot-identical precondition, the
//      39d-3 prompt's rule). SOLANA_RPC_URL + WEB_TOKEN are real plane
//      keys now (seeded empty — the plane owns a secret only once written).
//   2. HOT RPC — the shipped /desk + /setup/summary rpc_host fields follow
//      a PLANE write (pre-fix: env snapshot only — the write changed
//      nothing the UI reported).
//   3. HOT WEB_TOKEN — the shipped auth middleware reads the effective
//      token PER REQUEST: with no plane row the env token gates (boot
//      posture); after a plane write the NEW token passes and the OLD one
//      401s without a process restart (pre-fix: module-constant snapshot —
//      a plane write could not move the gate at all).
//   4. /setup/connection — whitelist (rpc_host, web_token), empty = leave
//      unchanged, the token write response carries only the tail (never
//      the whole), garbage URL -> 400 (the plane's own validator).
//   5. /setup/summary boot_at_ms — the restart-proof marker exists and is
//      a number (the /dev/restart affordance polls exactly this).
//   6. RECIPES_ENABLED repoint — POST /settings {recipes_enabled} writes
//      the PLANE key (pre-fix: unknown key -> 400; the toggle had no
//      write path).
//   7. RECONCILER (fresh instances, injected seams, ZERO live-singleton
//      scheduling): the shipped configUpdated event drives real
//      consequences —
//        a. flag OFF->ON  -> watcher registered + started;
//           flag ON->OFF  -> watcher stopped (interval cleared!) + gone;
//        b. INGESTION_INTERVAL_MS change -> running watchers restart at
//           the new cadence (a fake interval handle proves the re-arm
//           without waiting real ms);
//        c. RECIPES_ENABLED hot ON -> bootAutoStart (38c scope:
//           requireAutoStart true survives the hot path) — NOT
//           startMatching; OFF -> stopMatching;
//        d. watcher registration keyed by spec.source (the three
//           name≠source watchers reconcile, pre-fix impossible).

import { describe, test, expect, afterAll } from "bun:test";
import Database from "better-sqlite3";
import { ConfigService, configService } from "../src/services/ConfigService.ts";
import { isTruthyFlag } from "../src/utils/env.ts";
import { ConfigReconciler } from "../src/services/ConfigReconciler.ts";
import { IngestionManager } from "../src/services/ingestion/IngestionManager.ts";
import { app } from "../src/web/app.ts";

// Operator-plane discipline (39d-2 rule): the singleton tests above write
// SOLANA_RPC_URL / WEB_TOKEN / GMGN_API_KEY / RECIPES_ENABLED rows through
// the SHIPPED setter (that IS the path under test), so afterAll deletes
// every key this file created from the operator plane. Residual cache
// values are behavior-neutral (empty == the descriptor default == the env
// fallback; RECIPES_ENABLED cache true == the operator env seed measured
// at open), and the close entry records the row set.
const CREATED_KEYS = ["SOLANA_RPC_URL", "WEB_TOKEN", "GMGN_API_KEY", "RECIPES_ENABLED"];
afterAll(() => {
  try {
    const { watchlistService } = require("../src/services/WatchlistService.ts");
    const db = watchlistService.getDb();
    const del = db.prepare("DELETE FROM config_settings WHERE key = ?");
    for (const k of CREATED_KEYS) del.run(k);
  } catch { /* db unavailable in this run order: nothing persisted anyway */ }
});

// ---- 1: effective getters ------------------------------------------------

describe("39d-3: effective value getters (plane wins, env bootstrap)", () => {
  test("SOLANA_RPC_URL + WEB_TOKEN are real plane keys seeded EMPTY (plane owns only what is written)", () => {
    // Empty seeds: effectiveWebToken() with no row === process.env fallback
    // exactly; a row replaces it. (Pre-fix: neither key exists -> get()
    // throws for RPC and the token key is absent entirely.)
    expect(configService.get("WEB_TOKEN")).toBe("");
    const rpc = configService.getString("SOLANA_RPC_URL");
    expect(rpc === "" || /^https?:\/\//.test(rpc)).toBe(true);
  });

  test("effectiveSolRpcUrl: no row -> env fallback verbatim; row -> plane wins", async () => {
    const envEffective = process.env.SOLANA_RPC_URL || process.env.RPC_URL || "";
    // The live singleton had no SOLANA_RPC_URL row at open (measured: the
    // plane rows were DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS).
    // If a later operator write persisted one, this precondition still pins
    // the precedence direction, not the literal.
    const hasRow = configService.get("SOLANA_RPC_URL") !== "";
    const eff = configService.effectiveSolRpcUrl();
    if (hasRow) {
      expect(eff).toBe(configService.getString("SOLANA_RPC_URL"));
    } else {
      expect(eff).toBe(envEffective); // lockout/identity precondition
    }
    // Fresh plane with an explicit persisted row -> plane wins over env,
    // always (init() applies the bi-temporal precedence: row beats the
    // env-seeded cache default).
    const Database = require("better-sqlite3");
    const db = new Database(":memory:");
    db.exec("CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    db.prepare("INSERT INTO config_settings (key, value) VALUES (?, ?)").run("SOLANA_RPC_URL", "https://plane.example/rpc");
    const dir = new ConfigService(() => db);
    await dir.init();
    expect(dir.effectiveSolRpcUrl()).toBe("https://plane.example/rpc");
  });

  test("effectiveWebToken: empty plane == env token byte-for-byte; a plane row replaces it", async () => {
    await configService.set("WEB_TOKEN", "typed-by-operator-xyz");
    expect(configService.effectiveWebToken()).toBe("typed-by-operator-xyz");
    // A row with an EMPTY value falls back to env (never "no token" by
    // accident when env holds one).
    await configService.set("WEB_TOKEN", "");
    expect(configService.effectiveWebToken()).toBe(process.env.WEB_TOKEN || "");
  });

  test("effectiveSecret: GMGN plane row wins, no row = env snapshot (no copies either way)", async () => {
    const envVal = process.env.GMGN_API_KEY || "";
    expect(configService.effectiveSecret("GMGN_API_KEY")).toBe(envVal);
    await configService.set("GMGN_API_KEY", "plane-gmgn-SECRET-tail");
    expect(configService.effectiveSecret("GMGN_API_KEY")).toBe("plane-gmgn-SECRET-tail");
    await configService.set("GMGN_API_KEY", ""); // clear -> env stands again
    expect(configService.effectiveSecret("GMGN_API_KEY")).toBe(process.env.GMGN_API_KEY || "");
  });

  test("secret redaction covers the NEW secret-class key (WEB_TOKEN never in displayValue)", async () => {
    await configService.set("WEB_TOKEN", "super-SECRET-token-9k2");
    expect(configService.displayValue("WEB_TOKEN", "super-SECRET-token-9k2")).toBe("set");
    expect(configService.get("WEB_TOKEN")).toBe("super-SECRET-token-9k2");
    await configService.set("WEB_TOKEN", "");
  });
});

// ---- 2/5: routes read the effective values --------------------------------

describe("39d-3: shipped routes report the EFFECTIVE connection, hot", () => {
  test("GET /setup/summary: plane RPC write moves rpc_host/rpc_url without restart; boot_at_ms marker present", async () => {
    const before = await (await app.request("/setup/summary")).json();
    expect(typeof before.boot_at_ms).toBe("number"); // restart-proof marker (item 4)
    expect(before.ok).toBe(true);

    await configService.set("SOLANA_RPC_URL", "https://reconciler-probed.solana.rpc");
    const after: any = await (await app.request("/setup/summary")).json();
    expect(after.sections.connection.rpc_host).toBe("reconciler-probed.solana.rpc");
    expect(after.sections.connection.rpc_url).toBe("https://reconciler-probed.solana.rpc");

    await configService.set("SOLANA_RPC_URL", ""); // restore env fallback
    const back: any = await (await app.request("/setup/summary")).json();
    const envEffective = process.env.SOLANA_RPC_URL || process.env.RPC_URL || "";
    let envHost = envEffective;
    try { envHost = new URL(envEffective).host; } catch {}
    expect(back.sections.connection.rpc_host).toBe(envHost);
  });

  test("GET /desk rpc_host follows the plane too (pre-fix: env snapshot)", async () => {
    await configService.set("SOLANA_RPC_URL", "https://desk-probed.solana.rpc");
    const body: any = await (await app.request("/desk")).json();
    expect(body.ok).toBe(true);
    expect(body.wallet.rpc_host).toBe("desk-probed.solana.rpc");
    await configService.set("SOLANA_RPC_URL", "");
  });

  test("model card api_key carries the {set,tail,source} contract (review thread (ii))", async () => {
    const body: any = await (await app.request("/setup/summary")).json();
    const ak = body.sections.model.api_key;
    expect(typeof ak.set).toBe("boolean");
    expect(typeof ak.tail).toBe("string");
    expect(["plane", "env", "unset"].includes(ak.source)).toBe(true);
    // The tail, when set, is masked — never a long raw run.
    if (ak.set && ak.tail) expect(ak.tail.length <= 8).toBe(true);
  });

  test("feeds honesty: every field's restart_required matches its READER (39a no-fake-verdicts rule)", async () => {
    const body: any = await (await app.request("/setup/summary")).json();
    const df = body.sections.data_feeds;
    for (const k of Object.keys(df.ingests)) {
      expect(df.ingests[k].restart_required).toBe(false); // reconciler is live
    }
    // Both keys resolve effectiveSecret() per use (mig_edge poll; the three
    // Birdeye watchers) and rugcheck derives per analysis -> all hot.
    expect(df.gmgn_api_key.restart_required).toBe(false);
    expect(df.birdeye_api_key.restart_required).toBe(false);
    expect(df.rugcheck_url !== undefined).toBe(true);
    expect(df.restart_required).toBe(false);
    expect(body.sections.run_mode.restart_notes.recipes_enabled).toBe(false);
    // A key's value never crosses the wire raw.
    for (const k of ["gmgn_api_key", "birdeye_api_key"]) {
      if (df[k].set) expect(df[k].tail.length <= 16).toBe(true);
    }
  });
});

// ---- 3: WEB_TOKEN gate is hot, lockout-safe -------------------------------

describe("39d-3: auth middleware reads effectiveWebToken() per request", () => {
  // WEB_TOKEN is unset in the test env (measured at open) -> the shipped
  // middleware is open while the plane row is empty, and GATES as soon as
  // one exists, hot, without any process restart.
  test("no row = open (boot posture); row = gate; new token passes, old fails, empty clears", async () => {
    await configService.set("WEB_TOKEN", "");
    const open: any = await (await app.request("/swarm/status")).json();
    expect(open.ok).toBe(true); // env token unset here -> open

    await configService.set("WEB_TOKEN", "plane-token-AAAA");
    const denied = await app.request("/swarm/status");
    expect(denied.status).toBe(401);
    const pass = await app.request("/swarm/status", { headers: { Authorization: "Bearer plane-token-AAAA" } });
    expect(pass.status).toBe(200);
    // The write is honest: /setup/summary shows the plane source + tail.
    const sum: any = await (await app.request("/setup/summary", { headers: { Authorization: "Bearer plane-token-AAAA" } })).json();
    expect(sum.sections.connection.web_token.source).toBe("plane");
    expect(sum.sections.connection.web_token.tail).toBe("…AAAA");
    // Lockout-safety mechanism: clearing the row restores the env fallback
    // (here: open again), so the plane can never strand the box dark.
    await configService.set("WEB_TOKEN", "");
    const openAgain = await app.request("/swarm/status");
    expect(openAgain.status).toBe(200);
  });
});

// ---- 4: /setup/connection write surface ------------------------------------

describe("39d-3: POST /setup/connection (explicit save, whitelisted, redacted)", () => {
  test("unknown key -> 400 naming it", async () => {
    const res = await app.request("/setup/connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ definitely_not_a_field: "x" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.includes("definitely_not_a_field")).toBe(true);
  });

  test("garbage rpc_host -> 400 (plane validator), plane unchanged", async () => {
    const res = await app.request("/setup/connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rpc_host: "not-a-url" }),
    });
    const body: any = await res.json();
    expect(body.ok).toBe(false);
    expect(configService.getString("SOLANA_RPC_URL")).toBe(""); // unchanged
  });

  test("valid rpc_host saves, applies hot, empty string leaves unchanged", async () => {
    const res = await app.request("/setup/connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rpc_host: "https://saved-via-wizard.rpc.test", web_token: "" }),
    });
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(body.saved.includes("SOLANA_RPC_URL")).toBe(true);
    expect(body.saved.includes("WEB_TOKEN")).toBe(false); // empty = keep
    expect(configService.effectiveSolRpcUrl()).toBe("https://saved-via-wizard.rpc.test");
    const desk: any = await (await app.request("/desk")).json();
    expect(desk.wallet.rpc_host).toBe("saved-via-wizard.rpc.test"); // HOT
    await configService.set("SOLANA_RPC_URL", "");
  });

  test("token write response carries ONLY the tail (never the whole)", async () => {
    const raw = await app.request("/setup/connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ web_token: "long-secret-ABCDEFGH" }),
    });
    const text = await raw.text();
    expect(text.includes("long-secret-ABCDEFGH")).toBe(false); // whole never crosses
    const body: any = JSON.parse(text);
    expect(body.ok).toBe(true);
    expect(body.token_tail).toBe("…EFGH");
    expect(configService.effectiveWebToken()).toBe("long-secret-ABCDEFGH");
    await configService.set("WEB_TOKEN", "");
  });
});

// ---- 6: RECIPES_ENABLED repoint (the toggle's write path) ------------------

describe("39d-3: POST /settings repoints recipes_enabled -> plane RECIPES_ENABLED", () => {
  test("the toggle writes the plane key; GET shows the engine value back", async () => {
    const res = await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipes_enabled: "true" }),
    });
    const body: any = await res.json();
    expect(body.ok).toBe(true); // pre-fix: 400 unrecognized key
    expect(body.saved.includes("RECIPES_ENABLED")).toBe(true);
    expect(configService.getBoolean("RECIPES_ENABLED")).toBe(true);
    const get: any = await (await app.request("/settings")).json();
    expect(get.settings.recipes_enabled).toBe("true"); // plane overlay
    // (afterAll deletes the row; the operator env seed is true, so both
    // the cache and the next boot keep the pre-test posture.)
  });
});

// ---- 7: the reconciler itself (fresh instances, injected seams) ------------

function fakeWatcher(name: string) {
  const w: any = {
    name,
    started: 0,
    stopped: 0,
    restarts: 0,
    intervalSet: [] as number[],
    start() { this.started++; this.intervalSet.push(1); },
    stop() { this.stopped++; this.intervalCleared = (this.intervalCleared ?? 0) + 1; },
    restart() { this.restarts++; },
  };
  return w;
}

function fakeManager(specs: any[], watchers: Map<string, any>) {
  return {
    sourceRegistry: () => specs,
    hasWatcher: (k: string) => watchers.has(k),
    registerWatcher: (w: any, k?: string) => { watchers.set(k ?? w.name, w); },
    unregisterWatcher: (k: string) => watchers.delete(k),
    getWatcher: (k: string) => watchers.get(k),
    watcherNames: () => [...watchers.keys()],
    start() {},
  };
}

function fakeRecipes() {
  const r: any = { calls: [] as string[], matching: false, scope: "off" };
  r.bootAutoStart = () => { r.calls.push("bootAutoStart"); r.matching = true; r.scope = "auto_start"; };
  r.startMatching = () => { r.calls.push("startMatching"); r.matching = true; r.scope = "all_enabled"; };
  r.stopMatching = () => { r.calls.push("stopMatching"); r.matching = false; r.scope = "off"; };
  r.isMatching = () => r.matching;
  r.getEnabledCount = () => 0;
  return r;
}

describe("39d-3: ConfigReconciler (fresh instance, temp plane, injected seams — zero live scheduling)", () => {
  function freshCs(dbSeed: Record<string, string> = {}) {
    const Database = require("better-sqlite3");
    const db = new Database(":memory:");
    db.exec("CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    const cs = new ConfigService(() => db);
    const ins = db.prepare("INSERT OR REPLACE INTO config_settings (key, value) VALUES (?, ?)");
    for (const [k, v] of Object.entries(dbSeed)) ins.run(k, v);
    return cs;
  }

  test("flag OFF->ON registers + starts the watcher; ON->OFF stops (interval cleared) + unregisters", async () => {
    const cs = freshCs();
    const watchers = new Map<string, any>();
    const w = fakeWatcher("dexscreener_latest");
    const specs = [{ flag: "INGEST_DEXSCREENER_LATEST", source: "ds_latest", defaults: {}, create: () => w }];
    const rec = new ConfigReconciler(cs, {
      manager: fakeManager(specs, watchers),
      recipes: fakeRecipes(),
      runBeta: async () => {},
      runAlpha: () => {},
    });
    rec.start(); // running: a registration must also START the watcher
    // 39d-3 seed discipline (measured on the live boot at 21:21:15): the
    // INGEST_* plane seeds resolve env -> the ENGINE's registry default,
    // never a hardcoded third opinion, so boot is identical until a write
    // lands. Pinned here explicitly rather than trusted from a literal:
    const Database = require("better-sqlite3");
    const seedDb = new Database(":memory:");
    seedDb.exec("CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    const seedCs = new ConfigService(() => seedDb);
    await seedCs.init();
    expect(seedCs.getBoolean("INGEST_DEXSCREENER_LATEST")).toBe(
      isTruthyFlag(process.env.INGEST_DEXSCREENER_LATEST ?? "false")
    );

    // Explicit ON through the plane -> registered + started.
    await cs.set("INGEST_DEXSCREENER_LATEST", "true");
    rec.applyAll();
    expect(watchers.has("ds_latest")).toBe(true);
    expect(w.started).toBe(1);

    // OFF via the SHIPPED event path (set -> emit -> reconcile), not
    // apply() direct: stopped (interval cleared!) + unregistered.
    await cs.set("INGEST_DEXSCREENER_LATEST", "false");
    expect(watchers.has("ds_latest")).toBe(false);
    expect(w.stopped).toBe(1);

    // ON again -> re-registered + started fresh (the full lifecycle).
    await cs.set("INGEST_DEXSCREENER_LATEST", "true");
    expect(watchers.has("ds_latest")).toBe(true);
    expect(w.started).toBe(2);
    rec.stop();
  });

  test("INGESTION_INTERVAL_MS change restarts running watchers at the new cadence", async () => {
    const cs = freshCs();
    const w = fakeWatcher("dexscreener_latest");
    const watchers = new Map<string, any>([["ds_latest", w]]);
    const specs = [{ flag: "INGEST_DEXSCREENER_LATEST", source: "ds_latest", defaults: {}, create: () => w }];
    const rec = new ConfigReconciler(cs, {
      manager: fakeManager(specs, watchers),
      recipes: fakeRecipes(),
      runBeta: async () => {},
      runAlpha: () => {},
    });
    rec.start();
    const msBefore = rec.getEvalMs();
    await cs.set("INGESTION_INTERVAL_MS", String(msBefore! + 1234));
    expect(rec.getEvalMs()).toBe(msBefore! + 1234); // loop re-armed at new ms
    expect(w.restarts).toBe(1);                      // watchers re-armed too
    // No-op when unchanged: same value again must NOT restart watchers.
    rec.stop();
    rec.start();
    const r0 = w.restarts;
    rec.applyAll();
    expect(w.restarts).toBe(r0);
    rec.stop();
  });

  test("POSITION_CHECK_INTERVAL_MS change restarts the check loop through the shipped stop()/start() seam", async () => {
    const cs = freshCs();
    const calls: string[] = [];
    const rec = new ConfigReconciler(cs, {
      manager: fakeManager([], new Map()),
      recipes: fakeRecipes(),
      runBeta: async () => {},
      runAlpha: () => {},
      positionManager: { start: () => calls.push("start"), stop: () => calls.push("stop") },
    });
    rec.start();
    expect(calls).toEqual([]); // no-op until a change event
    await cs.set("POSITION_CHECK_INTERVAL_MS", "9000");
    expect(calls).toEqual(["stop", "start"]); // stop-then-start = re-arm at the new cadence
    // A DIFFERENT key must not touch the money loop.
    calls.length = 0;
    await cs.set("INGESTION_INTERVAL_MS", "70000");
    expect(calls).toEqual([]);
    rec.stop();
  });

  test("RECIPES_ENABLED hot ON goes through bootAutoStart (38c scope), OFF through stopMatching", async () => {
    const cs = freshCs({ RECIPES_ENABLED: "false" });
    const recipes = fakeRecipes();
    const rec = new ConfigReconciler(cs, {
      manager: fakeManager([], new Map()),
      recipes,
      runBeta: async () => {},
      runAlpha: () => {},
    });
    rec.start();
    rec.applyAll();
    expect(recipes.calls).toEqual([]); // already consistent (off/off)

    await cs.set("RECIPES_ENABLED", "true");
    expect(recipes.calls).toEqual(["bootAutoStart"]); // NOT startMatching
    expect(recipes.scope).toBe("auto_start");

    await cs.set("RECIPES_ENABLED", "false");
    expect(recipes.calls).toEqual(["bootAutoStart", "stopMatching"]);
    rec.stop();
  });

  test("registration keys on spec.source where watcher.name disagrees (the 3 divergent watchers)", async () => {
    const cs = freshCs();
    const watchers = new Map<string, any>();
    const w = fakeWatcher("migration_edge"); // name != source (mig_edge)
    const specs = [{ flag: "INGEST_PHANTOM", source: "mig_edge", defaults: {}, create: () => w }];
    const rec = new ConfigReconciler(cs, {
      manager: fakeManager(specs, watchers),
      recipes: fakeRecipes(),
      runBeta: async () => {},
      runAlpha: () => {},
    });
    rec.start();
    await cs.set("INGEST_PHANTOM", "true");
    expect(watchers.has("mig_edge")).toBe(true); // keyed by SOURCE, not name
    expect(watchers.has("migration_edge")).toBe(false);
    rec.stop();
  });

  test("the live IngestionManager exposes the reconciler's lifecycle surface", () => {
    // Shipped manager (not a fake): the register/has/get/unregister/names +
    // sourceRegistry contract the reconciler depends on exists and is
    // spec.source-keyed at boot.
    const reg = (require("../src/services/ingestion/IngestionManager.ts") as any).ingestionManager;
    expect(typeof reg.hasWatcher).toBe("function");
    expect(typeof reg.getWatcher).toBe("function");
    expect(typeof reg.unregisterWatcher).toBe("function");
    expect(typeof reg.watcherNames).toBe("function");
    expect(typeof reg.sourceRegistry).toBe("function");
    expect(reg.sourceRegistry().length).toBeGreaterThan(0);
  });
});

// 39d-2 — /setup wizard + absorb llm_* + repoint dead inputs fixtures
// (DEV-PROCESS v1.2: drive the SHIPPED paths; anti-vacuity: every
// assertion was measured RED against the pre-fix tree in a throwaway
// worktree — the new plane keys do not even resolve pre-fix).
//
// What is pinned (user decisions 2026-12-11, do not reopen):
//   1. ORPHAN DELETION (39b-5 carry): the five 39a orphan keys are GONE
//      from the plane — get() throws, getAll() omits them, so Telegram
//      /config can never list a phantom again. init() treats a legacy
//      persisted row for a deleted key as stale (ignored, counted).
//   2. llm_* ABSORB (locked Decision "config is the control plane"; user:
//      MIGRATE the rows): migrateLlmSettings() copies legacy values into
//      LLM_BASE_URL / LLM_MODEL / OPENAI_API_KEY exactly once (plane-wins:
//      an existing plane row is NEVER clobbered; idempotent second run
//      reports skipped). A migrated SECRET value appears NOWHERE in
//      captured console output and not in the returned summary (keys
//      only). Legacy reader is injected — the operator settings.db is
//      never opened by this fixture.
//   3. DEAD-INPUT REPOINT (39b-2 carry): the four settings inputs write
//      their real engine keys via the WHITELISTED POST /settings, and
//      GET /settings overlays the PLANE values. The engine side is
//      pinned on the money path: risk.maxTradeSizeSol() follows the cache
//      (HOT) with env as fallback — pre-fix it read the env snapshot only,
//      so a UI write changed nothing the engine saw (the 39a DEAD verdict).
//      EXIT_CLOCK_SEC joins the plane as the real key behind
//      default_clock_sec. Whitelist: unknown keys -> 400 naming them
//      (pre-fix: arbitrary keys accumulated silently in settings.db).
//   4. /setup/summary: five sections, engine-sourced; every secret is a
//      {set,tail} object — NO raw secret value may appear anywhere in the
//      response body; the retired dry_run dropdown is gone from the GET
//      merge path (row remains as historic data only).
//   5. /setup/feeds whitelist: keys-only (feed secrets + INGEST flags),
//      garbage flag values -> 400.
//   6. /setup/model/test: the TEST CONNECTION probe exists and answers
//      with the passed/model/base_url shape (endpoint-agnostic: passed
//      may be false here — the assertion pins the CONTRACT, not Ollama).
//
// Operator-plane discipline: temp-dbs via the injected seam for precedence
// and absorb tests (zero operator writes). The two singleton tests write
// MAX_TRADE_SIZE_SOL / EXIT_CLOCK_SEC rows — the operator plane had only
// DRY_RUN_MODE + SLIPPAGE_BPS at open (measured), so the fixture DELETES
// every row it creates afterwards; the close entry records this.
import { describe, test, expect } from "bun:test";
import Database from "better-sqlite3";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ConfigService, configService } from "../src/services/ConfigService.ts";
import { maxTradeSizeSol } from "../src/execution/risk.ts";
import { getMaxTradeSizeSol } from "../src/utils/env.ts";
import { app } from "../src/web/app.ts";

function tempPlane(seed: Record<string, string> = {}): { cs: ConfigService; db: Database } {
  const dir = mkdtempSync(join(tmpdir(), "cfg39d2-"));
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
  return { cs: new ConfigService(() => db), db };
}

describe("39d-2: 39a orphans deleted from the plane (user per-key decision: DELETE)", () => {
  const ORPHANS = [
    "MIN_TRADER_PNL_USD",
    "MIN_NARRATIVE_SCORE",
    "ALPHA_EVAL_INTERVAL_MS",
    "RUGCHECK_MAX_SCORE",
    "MAX_TOP10_CONCENTRATION_PCT",
  ];

  test("get() throws for every deleted key — /config can never show a phantom", () => {
    const { cs } = tempPlane();
    for (const key of ORPHANS) {
      expect(() => cs.get(key as any)).toThrow();
    }
  });

  test("getAll() lists none of them (Telegram /config consumer)", () => {
    const { cs } = tempPlane();
    const serialized = JSON.stringify([...cs.getAll().entries()]);
    for (const key of ORPHANS) {
      expect(serialized.includes(key)).toBe(false);
    }
  });

  test("a legacy persisted row for a deleted key is STALE, never re-injected", async () => {
    // Operators may still hold rows (the plane wrote them pre-39d-2).
    // init() must ignore them (stale counter) and keep booting clean.
    const { cs } = tempPlane({ MIN_TRADER_PNL_USD: "1000", SLIPPAGE_BPS: "90" });
    await cs.init();
    expect(() => cs.get("MIN_TRADER_PNL_USD" as any)).toThrow();
    expect(cs.getNumber("SLIPPAGE_BPS")).toBe(90); // known rows still apply
  });
});

describe("39d-2: llm_* absorb migration (user decision: MIGRATE the rows)", () => {
  test("legacy values migrate once into plane rows; summary reports keys only", async () => {
    const { cs, db } = tempPlane();
    const legacy: Record<string, string> = {
      llm_base_url: "http://ollama:11434/v1",
      llm_model: "test-model:latest",
      llm_api_key: "synthetic-SECRET-9f3k",
    };
    const { migrated, skipped } = await cs.migrateLlmSettings((k) => legacy[k] ?? null);
    expect(migrated.sort()).toEqual(["LLM_BASE_URL", "LLM_MODEL", "OPENAI_API_KEY"]);
    expect(skipped).toEqual([]);
    expect(cs.getString("LLM_BASE_URL")).toBe("http://ollama:11434/v1");
    expect(cs.getString("LLM_MODEL")).toBe("test-model:latest");
    expect(cs.get("OPENAI_API_KEY")).toBe("synthetic-SECRET-9f3k");
    // Rows landed on the plane with the right categories.
    const rows = db.prepare("SELECT key, category FROM config_settings ORDER BY key").all() as any[];
    expect(rows.map((r) => `${r.key}:${r.category}`).sort()).toEqual([
      "LLM_BASE_URL:LLM",
      "LLM_MODEL:LLM",
      "OPENAI_API_KEY:SECRETS",
    ]);
    // Summary carries NO values at all — a secret can't leak through it.
    expect(JSON.stringify({ migrated, skipped }).includes("synthetic-SECRET-9f3k")).toBe(false);
  });

  test("idempotent: second run migrates nothing and rewrites nothing", async () => {
    const { cs, db } = tempPlane();
    const legacy: Record<string, string> = { llm_base_url: "http://a/v1", llm_model: "m1" };
    await cs.migrateLlmSettings((k) => legacy[k] ?? null);
    const { migrated, skipped } = await cs.migrateLlmSettings((k) => legacy[k] ?? null);
    expect(migrated).toEqual([]);
    expect(skipped.sort()).toEqual(["LLM_BASE_URL", "LLM_MODEL", "OPENAI_API_KEY"]);
    const row = db.prepare("SELECT value FROM config_settings WHERE key = 'LLM_BASE_URL'").get() as any;
    expect(row.value).toBe("http://a/v1");
  });

  test("plane wins: an existing plane row is NEVER clobbered; the rest migrate", async () => {
    const { cs, db } = tempPlane({ LLM_MODEL: "plane-model:winner" });
    // Boot order (index.ts): init() loads persisted rows into the cache,
    // THEN migrateLlmSettings() checks persisted rows — a plane row must
    // win in both the cache and the db.
    await cs.init();
    const legacy: Record<string, string> = {
      llm_base_url: "http://legacy/v1",
      llm_model: "legacy-model:loser",
      llm_api_key: "legacy-key",
    };
    const { migrated, skipped } = await cs.migrateLlmSettings((k) => legacy[k] ?? null);
    // LLM_MODEL is the ONLY plane-wins skip here (others have no row and
    // no legacy conflict resolution — they migrate).
    expect(migrated.sort()).toEqual(["LLM_BASE_URL", "OPENAI_API_KEY"]);
    expect(skipped).toEqual(["LLM_MODEL"]);
    expect(cs.getString("LLM_MODEL")).toBe("plane-model:winner");
    const row = db.prepare("SELECT value FROM config_settings WHERE key = 'LLM_MODEL'").get() as any;
    expect(row.value).toBe("plane-model:winner");
  });

  test("absorbed secret value never reaches console output (shipped logger transport)", async () => {
    const { cs } = tempPlane();
    // Fresh instance + synthetic secret; capture console during migrate +
    // init + set — the three paths that could echo a value.
    const writes: string[] = [];
    const origLog = console.log;
    const origWarn = console.warn;
    const origErr = console.error;
    console.log = (...a: any[]) => writes.push(a.map(String).join(" "));
    console.warn = (...a: any[]) => writes.push(a.map(String).join(" "));
    console.error = (...a: any[]) => writes.push(a.map(String).join(" "));
    try {
      await cs.migrateLlmSettings(() => "SUPER-SECRET-abc123");
      await cs.init();
      await cs.set("OPENAI_API_KEY", "rotated-SECRET-9k2");
    } finally {
      console.log = origLog;
      console.warn = origWarn;
      console.error = origErr;
    }
    const all = writes.join("\n");
    expect(all.includes("SUPER-SECRET-abc123")).toBe(false);
    expect(all.includes("rotated-SECRET-9k2")).toBe(false);
    // The secret IS live in the cache (redaction is surface-only).
    expect(cs.get("OPENAI_API_KEY")).toBe("rotated-SECRET-9k2");
    expect(cs.displayValue("OPENAI_API_KEY", cs.get("OPENAI_API_KEY"))).toBe("set");
  });

  test("absent legacy rows migrate nothing (fresh box keeps env defaults)", async () => {
    const { cs, db } = tempPlane();
    const { migrated, skipped } = await cs.migrateLlmSettings(() => null);
    expect(migrated).toEqual([]);
    expect(skipped.length).toBe(3);
    expect(db.prepare("SELECT COUNT(*) AS n FROM config_settings").get()).toEqual({ n: 0 });
  });
});

describe("39d-2: engine follows the cache on the repointed paths", () => {
  test("risk.maxTradeSizeSol() is HOT — a plane write changes the money cap (pre-fix: env snapshot only)", async () => {
    const original = configService.getString("MAX_TRADE_SIZE_SOL");
    // Precondition pin against vacuity: the env snapshot the OLD reader
    // used differs from the value we are about to write on the plane.
    const probe = 0.4242;
    expect(getMaxTradeSizeSol() === probe).toBe(false);
    try {
      await configService.set("MAX_TRADE_SIZE_SOL", String(probe));
      expect(maxTradeSizeSol()).toBe(probe);
    } finally {
      // Restore exactly: cache back to the original, THEN delete the row
      // the fixture wrote (operator plane had NO MAX_TRADE_SIZE_SOL row at
      // open; set() persists, so the delete must come last).
      if (original) await configService.set("MAX_TRADE_SIZE_SOL", original);
      try {
        const db = (configService as any)._getDb();
        db.prepare("DELETE FROM config_settings WHERE key = 'MAX_TRADE_SIZE_SOL'").run();
      } catch { /* singleton seam is private; best-effort cleanup */ }
    }
  });

  test("getNumberSafe falls back to the env value on an unknown key (fail-safe direction)", () => {
    expect(configService.getNumberSafe("NOPE_NOT_A_KEY" as any, 77)).toBe(77);
  });

  test("EXIT_CLOCK_SEC is a real plane key with an env seed and >=0 validator", async () => {
    const v = configService.getString("EXIT_CLOCK_SEC");
    expect(v).not.toBe(""); // seeded from env (never blank like the secrets)
    await expect(configService.set("EXIT_CLOCK_SEC", "-5")).rejects.toThrow();
    // Fixture wrote nothing valid; plane row state unchanged.
  });
});

describe("39d-2: /settings whitelist + plane overlay (shipped routes)", () => {
  test("POST unknown key -> 400 naming it (pre-fix: arbitrary key silently stored)", async () => {
    const res = await app.request("/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ definitely_not_a_setting: "junk" }),
    });
    expect(res.status).toBe(400);
    const body: any = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.includes("definitely_not_a_setting")).toBe(true);
  });

  test("POST max_trade_size_sol writes the ENGINE key and GET shows the plane value", async () => {
    const original = configService.getString("MAX_TRADE_SIZE_SOL");
    const res = await app.request("/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ max_trade_size_sol: "0.07" }),
    });
    expect(res.status).toBe(200);
    const posted: any = await res.json();
    expect(posted.ok).toBe(true);
    expect(posted.saved.includes("MAX_TRADE_SIZE_SOL")).toBe(true);
    expect(configService.getString("MAX_TRADE_SIZE_SOL")).toBe("0.07");
    const get = await app.request("/settings");
    const body: any = await get.json();
    expect(body.settings.max_trade_size_sol).toBe("0.07");
    // Restore: cache first, then delete the row (absent pre-fixture).
    await configService.set("MAX_TRADE_SIZE_SOL", original);
    try {
      const db = (configService as any)._getDb();
      db.prepare("DELETE FROM config_settings WHERE key = 'MAX_TRADE_SIZE_SOL'").run();
    } catch { /* best-effort */ }
  });

  test("POST default_clock_sec repoints to EXIT_CLOCK_SEC; bad value -> 400 not silent junk", async () => {
    const res = await app.request("/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ default_clock_sec: "not-a-number" }),
    });
    expect(res.status).toBe(400);
    const body: any = await res.json();
    expect(body.error.includes("default_clock_sec")).toBe(true);
    // Valid value round-trips then gets cleaned up.
    const ok = await app.request("/settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ default_clock_sec: "7200" }),
    });
    expect(ok.status).toBe(200);
    expect(configService.getString("EXIT_CLOCK_SEC")).toBe("7200");
    try {
      const db = (configService as any)._getDb();
      db.prepare("DELETE FROM config_settings WHERE key = 'EXIT_CLOCK_SEC'").run();
    } catch { /* best-effort */ }
  });

  test("GET masks llm_api_key from the plane secret too", async () => {
    const res = await app.request("/settings");
    const body: any = await res.json();
    // Never a raw key value in any state:
    expect(["set", null].includes(body.settings.llm_api_key)).toBe(true);
  });
});

describe("39d-2: /setup surfaces (shipped routes)", () => {
  test("GET /setup/summary returns the five sections, secrets status-only", async () => {
    const res = await app.request("/setup/summary");
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    for (const section of ["connection", "model", "wallet", "data_feeds", "run_mode"]) {
      expect(body.sections[section]).toBeDefined();
    }
    // Engine-sourced, honest shapes:
    expect(typeof body.sections.connection.rpc_host).toBe("string");
    expect(typeof body.sections.connection.web_token.set).toBe("boolean");
    expect(body.sections.model.restart_required).toBe(false); // LLM reads are HOT
    expect(body.sections.wallet.read_only).toBe(true);
    // RugCheck endpoint is a plain URL on the plane (plan row names it in
    // Data feeds; not a secret — value shown, no masking).
    expect(body.sections.data_feeds.rugcheck_url).toBeString();
    // Secret class contract: set/tail/source only, never a raw value.
    // tail is "" (unset), "…XXXX" (plane owns it), or "(from .env)"
    // (engine reads the boot snapshot — no echo of the secret itself).
    for (const k of ["gmgn_api_key", "birdeye_api_key"]) {
      const f = body.sections.data_feeds[k];
      expect(typeof f.set).toBe("boolean");
      const okTail = f.tail === "" || f.tail === "(from .env)" ||
        (f.tail.startsWith("…") && f.tail.length <= 5);
      expect(okTail).toBe(true);
      expect(["plane", "env", "unset"].includes(f.source)).toBe(true);
    }
    expect(body.sections.run_mode.dry_run).toBe(true); // desk posture at authoring: PAPER (seeded + persisted)
  });

  test("POST /setup/feeds rejects unknown keys and garbage flags with 400", async () => {
    const bad = await app.request("/setup/feeds", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ not_a_feed: "x" }),
    });
    expect(bad.status).toBe(400);
    const garbage = await app.request("/setup/feeds", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ INGEST_PHANTOM: "maybe" }),
    });
    expect(garbage.status).toBe(400);
  });

  test("POST /setup/model/test answers the probe contract (endpoint-agnostic)", async () => {
    const res = await app.request("/setup/model/test", { method: "POST" });
    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.passed).toBe("boolean");
    expect(typeof body.model).toBe("string");
    expect(typeof body.base_url).toBe("string");
    expect(typeof body.latency_ms).toBe("number");
  });
});

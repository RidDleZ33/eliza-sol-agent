// Phase 39f — finish the (b)-rows: the knobs whose plane rows fed ONLY the
// Telegram card while the engine read the env snapshot (repoint class), the
// knobs whose plane authority was already hot but had no browser input
// (input-only class), the two env-only exit knobs that join the plane, and
// the STALL_SEC declaration defect. Anti-vacuity: every behavioral
// assertion below was measured RED against the pre-fix tree (worktree at
// the 39e code sha 4f5f8d7, node_modules + .env symlinked, FINAL test
// files): POST /settings with any of the 12 new keys 400'd "unrecognized
// settings key(s)"; configService.get("POOL_DROP_PCT"/"STALL_SEC") threw
// "Configuration key not found"; a fresh plane resolved neither new key
// (no descriptor); EnvSchema.shape had no STALL_SEC and a fresh env.ts
// import ignored process.env.STALL_SEC (45s fallback — the 39a DEFECT row:
// the operator's .env STALL_SEC=0 parsed to NaN); on a token-SET box a
// header-free POST /setup/connection rewrote rpc_host (200) and GET
// /setup/connection was exempt from auth for every method. The textual
// source pins carry the repoint-class contracts (engine sites must follow
// the plane cache — an input-only wiring there would have LIED, the 39a
// FAKE class). NAMED-RED pattern.
//
// Operator-plane discipline: writes go through the shipped setters/routes;
// afterAll restores caches via the shipped setter FIRST, then deletes rows,
// then measures (the set-persists ordering from 39e). SLIPPAGE_BPS is an
// OPERATOR row (one of the 4 baseline keys) — it is restored to its
// original value, never deleted.
import { describe, test, expect, afterAll } from "bun:test";
import Database from "better-sqlite3";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ConfigService, configService } from "../src/services/ConfigService.ts";
import {
  getPoolDropPct,
  getStallSec,
  getMaxTrendingTokens,
  getMaxTopTraders,
  getMinLiquidityUsd,
  getJitoTipLamports,
  getTrailingStopPct,
  getStalePositionMinutes,
  getExitAtrK,
  getPositionCheckIntervalMs,
  getMaxConcurrentPositions,
  EnvSchema,
} from "../src/utils/env.ts";
import { app, SETTINGS_REPOINT } from "../src/web/app.ts";
import { watchlistService } from "../src/services/WatchlistService.ts";

// Keys this file creates rows for. SLIPPAGE_BPS pre-exists (operator row) —
// tracked separately with an original-value restore.
const CREATED_KEYS = [
  "POOL_DROP_PCT",
  "STALL_SEC",
  "SOLANA_RPC_URL",
  "WEB_TOKEN",
  "MAX_TRENDING_TOKENS",
  "MAX_TOP_TRADERS",
  "MIN_LIQUIDITY_USD",
  "JITO_TIP_LAMPORTS",
  // The /settings POST test also creates rows for these four: the operator
  // plane holds ONLY the 4 baseline keys (measured at open), so every
  // first-write key is a created key by the delete-what-you-wrote rule.
  "TRAILING_STOP_PCT",
  "EXIT_ATR_K",
  "STALE_POSITION_MINUTES",
  "POSITION_CHECK_INTERVAL_MS",
  "MAX_CONCURRENT_POSITIONS",
];
// Captured defensively: if the singleton is not initialized yet, the
// descriptor seed IS the value a delete would resolve to anyway.
let SLIPPAGE_ORIGINAL = "50";
try { SLIPPAGE_ORIGINAL = configService.getString("SLIPPAGE_BPS"); } catch { }

afterAll(async () => {
  try {
    const db = watchlistService.getDb();
    // 1) cache-restore LAST-value keys to the env-seeded defaults (each
    //    set persists a row, deleted in step 2).
    await configService.set("POOL_DROP_PCT", String(getPoolDropPct())).catch(() => {});
    await configService.set("STALL_SEC", String(getStallSec())).catch(() => {});
    await configService.set("MAX_TRENDING_TOKENS", String(getMaxTrendingTokens())).catch(() => {});
    await configService.set("MAX_TOP_TRADERS", String(getMaxTopTraders())).catch(() => {});
    await configService.set("MIN_LIQUIDITY_USD", String(getMinLiquidityUsd())).catch(() => {});
    await configService.set("JITO_TIP_LAMPORTS", String(getJitoTipLamports())).catch(() => {});
    await configService.set("TRAILING_STOP_PCT" as any, String(getTrailingStopPct())).catch(() => {});
    await configService.set("EXIT_ATR_K" as any, String(getExitAtrK())).catch(() => {});
    await configService.set("STALE_POSITION_MINUTES" as any, String(getStalePositionMinutes())).catch(() => {});
    await configService.set("POSITION_CHECK_INTERVAL_MS" as any, String(getPositionCheckIntervalMs())).catch(() => {});
    await configService.set("MAX_CONCURRENT_POSITIONS" as any, String(getMaxConcurrentPositions())).catch(() => {});
    // Operator row: back to exactly the value it held before this file.
    await configService.set("SLIPPAGE_BPS", SLIPPAGE_ORIGINAL).catch(() => {});
    // 2) row cleanup LAST (set() persists — 39e ordering rule).
    const del = db.prepare("DELETE FROM config_settings WHERE key = ?");
    for (const k of CREATED_KEYS) del.run(k);
  } catch { /* db unavailable in this run order: nothing persisted anyway */ }
});

// ---- 1: STALL_SEC — the 39a DEFECT row (item 2) ----------------------------

describe("39f item 2: STALL_SEC is declared, so the operator's value reaches the getter", () => {
  test("EnvSchema declares the key (pre-fix: zod stripped it -> always undefined)", () => {
    // EnvSchema is exported precisely so this stays checkable.
    expect((EnvSchema as any).shape.STALL_SEC !== undefined).toBe(true);
  });

  test("a fresh env.ts import honors process.env.STALL_SEC (pre-fix: stripped -> 45)", async () => {
    const prev = process.env.STALL_SEC;
    process.env.STALL_SEC = "7";
    try {
      const fresh = await import(`../src/utils/env.ts?probe39f=${Date.now()}`);
      // The parse-time snapshot keeps the declared value...
      expect(fresh.env.STALL_SEC).toBe("7");
      // ...and the shipped getter semantics resolve it (0=off, >0 as-is,
      // 45 ONLY when truly unset).
      expect(fresh.getStallSec()).toBe(7);
      process.env.STALL_SEC = "0";
      const fresh0 = await import(`../src/utils/env.ts?probe39f0=${Date.now()}`);
      expect(fresh0.getStallSec()).toBe(0); // the operator's OFF, honored
    } finally {
      if (prev === undefined) delete process.env.STALL_SEC;
      else process.env.STALL_SEC = prev;
    }
  });

  test("STALL_SEC joins the plane and PMS reads it hot (source contract)", async () => {
    expect(() => configService.get("STALL_SEC" as any)).not.toThrow();
    const src = await Bun.file(new URL("../src/services/PositionManagerService.ts", import.meta.url).pathname).text();
    expect(src.includes('configService.getNumberSafe("STALL_SEC", getStallSec())')).toBe(true);
  });
});

// ---- 2: the two env-only exit knobs join the plane (item 1) ----------------

describe("39f item 1: POOL_DROP_PCT + STALL_SEC plane keys, env-seeded, hot in PMS", () => {
  test("fresh plane resolves EXACTLY the env getters (39d-3 (a) discipline)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cfg39f-"));
    const db = new Database(join(dir, "settings.db"));
    db.exec(`CREATE TABLE config_settings (key TEXT PRIMARY KEY, value TEXT, category TEXT, description TEXT, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP);`);
    const fresh = new ConfigService(() => db);
    await fresh.init();
    expect(fresh.getNumberSafe("POOL_DROP_PCT" as any, -1)).toBe(getPoolDropPct());
    expect(fresh.getNumberSafe("STALL_SEC" as any, -1)).toBe(getStallSec());
    db.close();
  });

  test("set() lands and getNumberSafe follows (hot, no restart)", async () => {
    await configService.set("POOL_DROP_PCT" as any, "42");
    expect(configService.getNumberSafe("POOL_DROP_PCT" as any, -1)).toBe(42);
    await configService.set("STALL_SEC" as any, "11");
    expect(configService.getNumberSafe("STALL_SEC" as any, -1)).toBe(11);
  });

  test("PMS reads both from the plane cache (source contract)", async () => {
    const src = await Bun.file(new URL("../src/services/PositionManagerService.ts", import.meta.url).pathname).text();
    expect(src.includes('configService.getNumberSafe("POOL_DROP_PCT", getPoolDropPct())')).toBe(true);
    // No bare env call survives as the exit authority:
    expect(src.includes("const envPoolDropPct = getPoolDropPct();")).toBe(false);
  });

  test("Telegram exits card prints both from the plane (display follows engine)", async () => {
    const src = await Bun.file(new URL("../src/services/TelegramAdminBot.ts", import.meta.url).pathname).text();
    expect(src.includes('getNumber("POOL_DROP_PCT")')).toBe(true);
    expect(src.includes('getNumber("STALL_SEC")')).toBe(true);
  });
});

// ---- 3: repoint class — engine authority moved to the plane ----------------

describe("39f item 1: the FAKE-class knobs repoint to the plane BEFORE inputs", () => {
  test("every repointed authority site reads getNumberSafe(KEY, envGetter) (source contracts)", async () => {
    const reads: Array<[string, string]> = [
      ["../src/services/WatchlistService.ts", 'configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens())'],
      ["../src/services/WatchlistService.ts", 'configService.getNumberSafe("MAX_TOP_TRADERS", getMaxTopTraders())'],
      ["../src/services/ingestion/BirdeyeNewListingWatcher.ts", 'configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens())'],
      ["../src/services/ingestion/DexScreenerBoostsWatcher.ts", 'configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens())'],
      ["../src/services/ingestion/DexScreenerLatestWatcher.ts", 'configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens())'],
      ["../src/services/ingestion/DexScreenerTrendingWatcher.ts", 'configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens())'],
      ["../src/services/ingestion/DexScreenerProfilesWatcher.ts", 'configService.getNumberSafe("MAX_TRENDING_TOKENS", getMaxTrendingTokens())'],
      ["../src/evaluators/BetaContractEvaluator.ts", 'configService.getNumberSafe("MIN_LIQUIDITY_USD", getMinLiquidityUsd())'],
      ["../src/services/TradeExecutionService.ts", 'configService.getNumberSafe("JITO_TIP_LAMPORTS", getJitoTipLamports())'],
    ];
    for (const [file, needle] of reads) {
      const src = await Bun.file(new URL(file, import.meta.url).pathname).text();
      expect(src.includes(needle)).toBe(true);
    }
    // The constructor-cached env reads are GONE at both field sites (the
    // 39a "at CONSTRUCTION time" class the pre-flight census measured).
    const wls = await Bun.file(new URL("../src/services/WatchlistService.ts", import.meta.url).pathname).text();
    expect(wls.includes("this.maxTokens = getMaxTrendingTokens();")).toBe(false);
    expect(wls.includes("this.maxTraders = getMaxTopTraders();")).toBe(false);
    const bnlw = await Bun.file(new URL("../src/services/ingestion/BirdeyeNewListingWatcher.ts", import.meta.url).pathname).text();
    expect(bnlw.includes("this.maxTokens = getMaxTrendingTokens();")).toBe(false);
  });

  test("plane writes move the accessors the engine calls (behavioral, via the shipped setter)", async () => {
    // WatchlistService keeps the cap as a getter over the cache; prove the
    // CACHE side of that chain moves on a set — the accessor is one
    // getNumberSafe over the same cache the source contract pins.
    await configService.set("MAX_TRENDING_TOKENS" as any, "3");
    expect(configService.getNumberSafe("MAX_TRENDING_TOKENS" as any, -1)).toBe(3);
    await configService.set("MIN_LIQUIDITY_USD" as any, "777");
    expect(configService.getNumberSafe("MIN_LIQUIDITY_USD" as any, -1)).toBe(777);
  });
});

// ---- 4: input-only class + all 12 inputs through POST/GET /settings --------

describe("39f item 1: the 12 new /settings inputs write plane keys the engine reads", () => {
  const KEYS_39F = [
    "slippage_bps",
    "max_concurrent_positions",
    "trailing_stop_pct",
    "exit_atr_k",
    "stale_position_minutes",
    "position_check_interval_ms",
    "max_trending_tokens",
    "max_top_traders",
    "min_liquidity_usd",
    "jito_tip_lamports",
    "pool_drop_pct",
    "stall_sec",
  ];

  test("each input names a real plane key with a descriptor (get() does not throw)", () => {
    for (const input of KEYS_39F) {
      const planeKey = SETTINGS_REPOINT[input];
      expect(typeof planeKey).toBe("string");
      expect(() => { configService.get(planeKey as any); }).not.toThrow();
    }
  });

  test("POST /settings accepts the 12 keys (pre-fix: every one 400'd) and the plane follows", async () => {
    const res = await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slippage_bps: "60",
        max_concurrent_positions: "4",
        trailing_stop_pct: "12",
        exit_atr_k: "2",
        stale_position_minutes: "20",
        position_check_interval_ms: "7000",
        max_trending_tokens: "8",
        max_top_traders: "9",
        min_liquidity_usd: "5000",
        jito_tip_lamports: "200000",
        pool_drop_pct: "25",
        stall_sec: "60",
      }),
    });
    const b: any = await res.json();
    expect(res.status).toBe(200);
    expect(b.ok).toBe(true);
    expect(configService.getNumber("SLIPPAGE_BPS")).toBe(60);
    expect(configService.getNumber("POSITION_CHECK_INTERVAL_MS")).toBe(7000);
    expect(configService.getNumber("POOL_DROP_PCT" as any)).toBe(25);
    expect(configService.getNumber("STALL_SEC" as any)).toBe(60);
    // GET /settings overlays the plane (engine truth, not the legacy store).
    const get: any = await (await app.request("/settings")).json();
    for (const input of KEYS_39F) {
      expect(typeof get.settings[input]).toBe("string");
    }
    expect(get.settings.slippage_bps).toBe("60");
  });

  test("the shipped UI binds all 12: input id + load array + save array", async () => {
    const html = await Bun.file(new URL("../src/web/public/index.html", import.meta.url).pathname).text();
    for (const input of KEYS_39F) {
      expect(html.includes(`id="settings-${input}"`)).toBe(true);
      // The load (f39) and save (b39) arrays each name the input.
      const quoted = `'${input}'`;
      expect(html.split(quoted).length - 1).toBeGreaterThanOrEqual(2);
    }
    // No new bare-fetch sites: the 45-site wrapper contract still holds.
    expect(html.split("await deskFetch(").length - 1).toBe(45);
  });
});

// ---- 5: item 3 — comment-vs-behavior + the auth boundary -------------------

describe("39f item 3: honest bind prose, method-strict adoption, interlock reads the plane", () => {
  test("the orphaned second bind is GONE (no server.ts, no bun-run-web script)", async () => {
    const orphan = await Bun.file(new URL("../src/web/server.ts", import.meta.url).pathname).exists();
    expect(orphan).toBe(false);
    const pkg = await Bun.file(new URL("../package.json", import.meta.url).pathname).text();
    expect(pkg.includes('"web": "bun src/web/server.ts"')).toBe(false);
  });

  test("interlock refuse-live reads the PLANE for the trade-size floor (source contract)", async () => {
    const src = await Bun.file(new URL("../src/boot/interlock.ts", import.meta.url).pathname).text();
    expect(src.includes('configService.getNumberSafe("MAX_TRADE_SIZE_SOL", parseFloat(env.MAX_TRADE_SIZE_SOL))')).toBe(true);
    // The stale env-only floor read is gone; the prose names its source.
    expect(src.includes("const maxSol = parseFloat(env.MAX_TRADE_SIZE_SOL);")).toBe(false);
  });

  test("the bind comment no longer claims the middleware guarantees 127.0.0.1", async () => {
    const src = await Bun.file(new URL("../src/web/app.ts", import.meta.url).pathname).text();
    expect(src.includes("Otherwise open on 127.0.0.1 only.")).toBe(false);
    expect(src.includes("127.0.0.1 ONLY BY DEFAULT")).toBe(true);
  });

  test("token set: header-free POST may ONLY write web_token; rpc_host 401s (pre-fix: rewrote the plane)", async () => {
    const TOKEN = "fixture-39f-XXQZ";
    // precondition: open boot (no token) — measured.
    expect(await (await app.request("/setup/summary")).status).toBe(200);
    await configService.set("WEB_TOKEN", TOKEN);
    try {
      // rpc_host rewrite without the bearer: REFUSED (the 39e review vector).
      const rpcAttempt = await app.request("/setup/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rpc_host: "https://evil.example/v1/leak" }),
      });
      expect(rpcAttempt.status).toBe(401);
      const row = watchlistService
        .getDb()
        .prepare("SELECT value FROM config_settings WHERE key = 'SOLANA_RPC_URL'")
        .get() as any;
      // better-sqlite3 .get() yields undefined for no row (not null).
      expect(!row || row.value !== "https://evil.example/v1/leak").toBe(true);
      // WITH the bearer the same write works (the operator's own path).
      const withAuth = await app.request("/setup/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOKEN}` },
        body: JSON.stringify({ rpc_host: "https://authorized.example/v1/ok" }),
      });
      expect(withAuth.status).toBe(200);
      expect(configService.effectiveSolRpcUrl()).toBe("https://authorized.example/v1/ok");
      // GET is no longer exempt (pre-fix: exempt for EVERY method via the
      // unmethod-checked path match; it 404'd only because no GET route
      // exists — the data leak class is closed at the gate).
      const getConn = await app.request("/setup/connection");
      expect(getConn.status).toBe(401);
      // The reset path stays open: overwrite the token header-free...
      const reset = await app.request("/setup/connection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ web_token: "fixture-39f-YYQA" }),
      });
      expect(reset.status).toBe(200);
      // ...and the new token is live immediately (the operator holds it).
      expect((await app.request("/setup/summary")).status).toBe(401);
      const ok2 = await app.request("/setup/summary", { headers: { Authorization: "Bearer fixture-39f-YYQA" } });
      expect(ok2.status).toBe(200);
    } finally {
      await configService.set("WEB_TOKEN", "");
      await configService.set("SOLANA_RPC_URL" as any, "").catch(() => {});
      const del = watchlistService.getDb().prepare("DELETE FROM config_settings WHERE key = ?");
      del.run("WEB_TOKEN");
      del.run("SOLANA_RPC_URL");
    }
    expect(await (await app.request("/setup/summary")).status).toBe(200); // restored
  });

  test("the middleware exemption is EXPLICIT and method-strict (contract, not order luck)", async () => {
    const src = await Bun.file(new URL("../src/web/app.ts", import.meta.url).pathname).text();
    expect(src.includes('c.req.path === "/ui"')).toBe(true);
    expect(src.includes('c.req.method === "POST" && c.req.path === "/setup/connection"')).toBe(true);
    // The handler-side guard names the boundary (defense in depth).
    expect(src.includes('some((k) => k !== "web_token")')).toBe(true);
  });
});

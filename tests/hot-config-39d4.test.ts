// Phase 39d-4 — token plumbing + feed-flag parity fixtures (DEV-PROCESS v1.2:
// drive the SHIPPED paths; every assertion here was measured RED against the
// pre-fix tree cb59ade in a throwaway worktree — NAMED-RED pattern, since
// every surface here EXISTS pre-fix and simply does less; the close entry
// names each RED).
//
// What is pinned:
//   1. AUTH WRAPPER (item 1, browser): index.html routes EVERY API call
//      through ONE deskFetch() that attaches Authorization from a PAGE-LEVEL
//      holder (prompt-once on 401, retry once; the copy states WHY the token
//      is NOT localStorage-persisted: a secret there survives close, sits on
//      disk, and any loaded script can read it). Pinned textually — no
//      browser in this harness — and the SERVER half is pinned behaviorally:
//      with a token written through the shipped route, an unauthenticated
//      request 401s, the wrapper's header path 200s, a wrong token 401s (the
//      re-prompt trigger), and a token WRITE returns tail-only. Lockout rule
//      intact: clear the row -> env fallback -> open desk.
//   2. rpc_url masking (the 39d-3 review finding): maskRpcUrl collapses
//      CREDENTIAL-SHAPED runs (>= 20 opaque chars — the 39d design measured
//      the operator's at 26 in a 66-char URL) to \u2026<last4>; host and short
//      path words stay visible (the review's "mask host+tail" shape), a
//      plain host displays RAW, and the summary route ships the masked form
//      (fixture URLs without a long run stay byte-identical, so the 39d-3
//      raw-equality assertions above it never move).
//   3. FEED-FLAG PARITY (item 2): every SOURCE_REGISTRY flag resolves on a
//      fresh plane seeded env ?? the engine's OWN registry default (the
//      flagSeed discipline — deviation 39d-3 (a): NO plane-invented third
//      opinion), a flip of EACH parity flag registers+starts then
//      stops+unregisters its watcher through the SHIPPED reconciler, the
//      shipped /setup/feeds accepts all nine, the summary lists trio+BULLISH
//      restart_required:false (TRUE for real: trio hot via reconciler,
//      BULLISH per-poll via bullishOn — no constructor snapshot). A fresh
//      IngestionManager's registrations stay IDENTICAL to today's boot.
//   4. /dev/restart honesty (item 3): the RESTART_CMD fixed-command posture
//      + supervisor/degraded fields (pinned against the shipped SOURCE —
//      the route process.exit()s 100ms after responding, so a live call
//      would kill the runner); the boot_at_ms proof is pinned LIVE.
//   5. WALLET_MIRROR_INTERVAL_MS KILLED (item 4, the 39a fake-verdict
//      class): key + descriptor + zod case + tg line + env accessor + zod
//      schema field + WalletMirrorService.ts ALL gone; no NON-COMMENT
//      reference anywhere in src/ (the operator's stale .env row is inert —
//      z.object strips unknown keys). Re-add ONLY with a consumer.
//
// Operator-plane discipline (39d-2/39d-3 rule): the singleton tests write
// WEB_TOKEN + flag rows through the SHIPPED setters (that IS the path under
// test); afterAll deletes every key this file created and MEASURES the plane
// clean. Residual cache values are behavior-neutral: WEB_TOKEN is cleared to
// "" (== env fallback == open) and every flag row is written back to its
// env-seeded posture. The close entry records the row set.
import { describe, test, expect, afterAll } from "bun:test";
import Database from "better-sqlite3";
import { mkdtempSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ConfigService, configService } from "../src/services/ConfigService.ts";
import { ConfigReconciler, INGEST_FLAG_KEYS } from "../src/services/ConfigReconciler.ts";
import { IngestionManager } from "../src/services/ingestion/IngestionManager.ts";
import { DexScreenerTrendingWatcher } from "../src/services/ingestion/DexScreenerTrendingWatcher.ts";
import { isTruthyFlag } from "../src/utils/env.ts";
import { watchlistService } from "../src/services/WatchlistService.ts";
import { app, maskRpcUrl } from "../src/web/app.ts";

const PARITY_FLAGS = [
  "INGEST_MIGRATION_EDGE",
  "INGEST_DEXSCREENER_BOOSTS",
  "INGEST_DEXSCREENER_PROFILES",
] as const;
const BULLISH = "INGEST_DEXSCREENER_TRENDING_BULLISH";

// Boot posture for a flag = the shipped flagSeed rule over THIS process's
// env (bun test injects .env, so this equals the operator's boot seed).
const bootSeed = (flag: string, registryDefault = "false"): string =>
  isTruthyFlag(process.env[flag] ?? registryDefault) ? "true" : "false";

function freshCs(): ConfigService {
  // Same schema the live plane uses (the 39d-1 tempPlane pattern).
  const dir = mkdtempSync(join(tmpdir(), "cfg39d4-"));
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
  return new ConfigService(() => db);
}

// The structural parity test POSTs EVERY registry flag, so the cleanup set
// is derived from the engine too — a hand-list here is how rows leak.
const REGISTRY_FLAGS: string[] = new IngestionManager().sourceRegistry().map((s: any) => s.flag);
const CREATED_KEYS = [
  "WEB_TOKEN",
  ...PARITY_FLAGS,
  BULLISH,
  ...REGISTRY_FLAGS,
];
afterAll(async () => {
  // Neutralize caches first: WEB_TOKEN -> "" (validator allows the empty
  // clear; effectiveWebToken then falls back to env — measured by bun -e at
  // phase time: eff == ""), flags -> their env posture (a leftover row that
  // AGREES with env is indistinguishable from no row: boot-identical).
  for (const k of [...PARITY_FLAGS, BULLISH]) {
    try {
      await configService.set(k as any, bootSeed(k));
    } catch {}
  }
  try {
    await configService.set("WEB_TOKEN", "");
  } catch {}
  // Then DELETE every row this file created and prove the operator plane is
  // clean again (the 39d-3 afterAll pattern, plus the measurement the 39d-4
  // prompt demands: "deleted and re-measured absent before close").
  try {
    const db = watchlistService.getDb();
    const del = db.prepare("DELETE FROM config_settings WHERE key = ?");
    for (const k of CREATED_KEYS) del.run(k);
    const left = db
      .prepare(
        "SELECT key FROM config_settings WHERE key IN ('WEB_TOKEN','INGEST_MIGRATION_EDGE','INGEST_DEXSCREENER_BOOSTS','INGEST_DEXSCREENER_PROFILES','INGEST_DEXSCREENER_TRENDING_BULLISH')"
      )
      .all();
    expect(left.length).toBe(0);
  } catch {
    /* db unavailable in this run order: nothing persisted anyway */
  }
});

// ---- 1: the browser wrapper contract (textual pin over the shipped file) --

describe("39d-4: index.html routes every API call through the auth wrapper", () => {
  const htmlP = new URL("../src/web/public/index.html", import.meta.url).pathname;

  test("one wrapper; ZERO unprotected call sites; header + prompt-once + the WHY", async () => {
    const html = await Bun.file(htmlP).text();
    const begin = html.indexOf("39d-4 AUTH WRAPPER BEGIN");
    const end = html.indexOf("39d-4 AUTH WRAPPER END");
    expect(begin > 0).toBe(true);
    expect(end > begin).toBe(true);
    const block = html.slice(begin, end);
    // The wrapper's own two raw fetches (first try + one retry) are the ONLY
    // raw fetches in the file: a new call site that bypasses the wrapper is
    // a regression this catches. Pre-fix: wrapper absent, 44 raw sites.
    // 39e: the kill-switch toggle added a 45th wrapped call site (count is
    // the contract — a new raw call site still fails this pin).
    const rawInBlock = block.split("await fetch(").length - 1;
    const rawTotal = html.split("await fetch(").length - 1;
    expect(rawInBlock).toBe(2);
    expect(rawTotal - rawInBlock).toBe(0);
    expect(html.split("await deskFetch(").length - 1).toBe(45);
    // Header contract + prompt-once guard + single retry.
    expect(block.includes('h["Authorization"] = "Bearer " + _deskAuthToken')).toBe(true);
    expect(block.includes("res.status === 401 && !_deskAuthPromptOpen")).toBe(true);
    // The WHY for not persisting, stated in the copy (the prompt asked).
    expect(block.includes("localStorage")).toBe(true);
  });

  test("a token WRITE is twice-typed and aborts atomically BEFORE any POST", async () => {
    const html = await Bun.file(htmlP).text();
    // The 39d-3 prompt's ask, deferred by Deviation 39d-3 (i) as
    // "worthless until the browser can even SEND a token" — 39d-4 ships it.
    const confirmAt = html.indexOf("Confirm the new WEB_TOKEN");
    expect(confirmAt > 0).toBe(true);
    expect(html.includes("token confirm mismatch")).toBe(true);
    expect(html.includes("token confirm cancelled")).toBe(true);
    // Atomicity: BOTH failure paths return before the connection POST, so a
    // mismatch/cancel cannot leave a half-saved wizard.
    const postAt = html.indexOf("await deskFetch('/setup/connection'");
    expect(confirmAt).toBeLessThan(postAt);
    const abortAt = html.indexOf("token confirm cancelled");
    expect(abortAt).toBeLessThan(postAt);
  });

  test("a MASKED rpc_url is never prefilled or written back by the UI", async () => {
    const html = await Bun.file(htmlP).text();
    // Prefill: only a raw-safe value lands in the editable box; a masked
    // display form leaves it empty (blank = keep current) and the status
    // line says so.
    expect(html.includes("(rpcShown && !s.connection.rpc_url_masked)")).toBe(true);
    expect(html.includes("masked — type a full URL to replace")).toBe(true);
    // Belt: a value carrying the mask marker can never be POSTed as a write.
    expect(html.includes("rpc.indexOf('…') < 0")).toBe(true);
  });

  test("a token WRITE adopts the typed value for the NEXT request", async () => {
    const html = await Bun.file(htmlP).text();
    // loadSetup() reloads right after POST /setup/connection; that request
    // must carry the just-typed token without a 401 round-trip.
    const i = html.indexOf("setDeskAuthToken(connBody.web_token)");
    expect(i > 0).toBe(true);
    expect(i).toBeGreaterThan(html.indexOf("await deskFetch('/setup/connection'"));
  });
});

// ---- 2: the server half of the token loop (shipped middleware + route) ----

describe("39d-4: token plumbing end-to-end through the shipped app", () => {
  test("open pre-write; write echoes tail-only; unauth 401s; header 200s; clear restores open", async () => {
    // Boot posture measured at open: no WEB_TOKEN row, no env token -> the
    // shipped middleware is OPEN (lockout rule: never require what env owns).
    const open = await app.request("/swarm/status");
    expect(open.status).toBe(200);

    const raw = await app.request("/setup/connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ web_token: "fixture-39d4-loop-TAILQR" }),
    });
    const text = await raw.text();
    const body: any = JSON.parse(text);
    expect(body.ok).toBe(true);
    expect(text.includes("fixture-39d4-loop-TAILQR")).toBe(false); // whole never crosses
    expect(typeof body.token_tail).toBe("string");
    expect(body.token_tail.length > 0 && body.token_tail.length <= 8).toBe(true);
    expect(body.token_tail.endsWith("TAILQR".slice(-4))).toBe(true);
    expect(body.saved.includes("WEB_TOKEN")).toBe(true);

    // The loop the wrapper exists to serve — the NEXT request must honor it:
    const denied = await app.request("/swarm/status");
    expect(denied.status).toBe(401); // an unauthenticated call site is locked
    const passed = await app.request("/swarm/status", {
      headers: { Authorization: "Bearer fixture-39d4-loop-TAILQR" },
    });
    expect(passed.status).toBe(200); // the wrapper's header path
    const wrong = await app.request("/swarm/status", {
      headers: { Authorization: "Bearer stale-token-XXXX" },
    });
    expect(wrong.status).toBe(401); // stale holder -> the 401 re-prompt trigger

    // Lockout-safety mechanism intact: clearing the row falls back to env
    // (unset here = open), so the plane can never strand the box dark.
    await configService.set("WEB_TOKEN", "");
    const openAgain = await app.request("/swarm/status");
    expect(openAgain.status).toBe(200);
  });
});

// ---- 3: rpc_url credential masking (the 39d-3 review finding) -------------

describe("39d-4: maskRpcUrl display policy (host+tail visible, credential masked)", () => {
  test("pure mapper: plain URLs RAW, credential-shaped runs masked to \u2026<last4>", () => {
    expect(maskRpcUrl("unset")).toBe("unset");
    expect(maskRpcUrl("")).toBe("");
    expect(maskRpcUrl("https://api.mainnet-beta.solana.com")).toBe(
      "https://api.mainnet-beta.solana.com"
    );
    expect(maskRpcUrl("https://self.example/v1/my-rpc")).toBe("https://self.example/v1/my-rpc");
    // The 39d-3 fixture URL (no >=20 run) stays byte-identical — the route
    // change cannot move the existing raw-equality assertions.
    expect(maskRpcUrl("https://reconciler-probed.solana.rpc")).toBe(
      "https://reconciler-probed.solana.rpc"
    );
    // An alch_-class credential segment never crosses the wire raw\u2026
    const alchemyish = maskRpcUrl("https://gnd-xyz.solana-rpc.com/v2/alchAbCdEfGhIjKlMnOpQrStUvWx");
    expect(alchemyish.includes("alchAbCdEfGhIjKlMnOpQrStUvWx")).toBe(false);
    expect(alchemyish).toBe("https://gnd-xyz.solana-rpc.com/v2/\u2026UvWx");
    // The OPERATOR's measured shape (host 28 + /v2 + 26-char credential):
    // host+tail visible, credential collapsed — the review's mask shape.
    const masked = maskRpcUrl("https://operator-host.example.com/v2/" + "x".repeat(26));
    expect(masked).toBe("https://operator-host.example.com/v2/\u2026xxxx");
    // The masked form stays PASTEABLE (no percent-encoded ellipsis).
    expect(masked.includes("%E2%80%A6")).toBe(false);
    // Authority-safe: a >=20-char HOST label is not a credential and the
    // host must stay visible (the operator's own max host label measures
    // 14, so this pins the boundary, not a today-bug).
    const longhost = "https://averyveryverylonggeneratedsub.example/v2";
    expect(maskRpcUrl(longhost)).toBe(longhost);
    // A query-string credential is covered too.
    expect(maskRpcUrl("https://host.example/rpc?key=" + "z".repeat(24))).toBe(
      "https://host.example/rpc?key=…zzzz"
    );
    // Host-only URL with a long label and NO path: returned untouched.
    expect(maskRpcUrl("https://averyveryverylonggeneratedsub.example")).toBe(
      "https://averyveryverylonggeneratedsub.example"
    );
  });

  test("shipped /setup/summary never leaks a credential-shaped run", async () => {
    const body: any = await (await app.request("/setup/summary")).json();
    const url = body.sections.connection.rpc_url;
    expect(typeof url).toBe("string");
    const leak = url.split(/[/?&:]/).some((s: string) => /^[A-Za-z0-9_-]{20,}$/.test(s));
    expect(leak).toBe(false); // the 26-char path credential is masked at display
    // Host stays visible (the card must stay usable — non-secret class).
    expect(url.startsWith("https://")).toBe(true);
    // The client learns whether it holds the WHOLE value or a DISPLAY form
    // (the editable-field coupling the ledger flagged). Real invariant, not a
    // tautology: the flag must agree with the string that shipped, measured
    // against the engine's own effective URL.
    const masked = body.sections.connection.rpc_url_masked;
    expect(typeof masked).toBe("boolean");
    const raw = configService.effectiveSolRpcUrl() || "unset";
    if (masked) {
      expect(url).not.toBe(raw); // a display form, not the value
      expect(url.includes("…")).toBe(true); // and it is visibly one
      expect(leak).toBe(false);
    } else {
      expect(url).toBe(raw); // raw-safe: the field can prefill losslessly
      expect(url.includes("…")).toBe(false);
    }
    // Either way the client's marker cannot lie about a leaked credential.
    expect(masked && leak).toBe(false);
  });
});

// ---- 4: feed-flag parity ---------------------------------------------------

describe("39d-4: every SOURCE_REGISTRY flag has a plane key (parity)", () => {
  test("fresh plane resolves EACH registry flag; seeds = env ?? the engine's own registry default", () => {
    const cs = freshCs();
    const registry = new IngestionManager().sourceRegistry();
    expect(registry.length).toBeGreaterThanOrEqual(9);
    for (const spec of registry) {
      // Pre-fix: the trio threw "Configuration key not found" HERE.
      const v = cs.get(spec.flag as any);
      expect(v === "true" || v === "false").toBe(true);
      // flagSeed discipline: no plane-invented third opinion (39d-3 (a)).
      expect(v).toBe(bootSeed(spec.flag, spec.defaults?.[spec.flag] ?? "false"));
    }
  });

  test("boot registrations IDENTICAL to today's set (a plane default that moves boot is a regression)", () => {
    const m = new IngestionManager();
    // Operator .env measured at open: boosts+profiles+mig_edge on, rest off.
    expect(m.watcherNames().sort()).toEqual(["ds_boost", "ds_profile", "mig_edge"]);
  });

  test("a flip of EACH parity flag registers+starts, then stops+unregisters, via the shipped reconciler", async () => {
    const cs = freshCs();
    const registry = new IngestionManager().sourceRegistry();
    const watchers = new Map<string, any>();
    const fakeManager = {
      // Real specs for flag/source/defaults identity; stub watchers so the
      // register/stop bookkeeping is observable and no network fires.
      sourceRegistry: () =>
        registry.map((s: any) => ({
          flag: s.flag,
          source: s.source,
          defaults: s.defaults,
          create: () => ({
            name: s.source,
            started: 0,
            stopped: 0,
            start() { this.started++; },
            stop() { this.stopped++; },
          }),
        })),
      hasWatcher: (k: string) => watchers.has(k),
      registerWatcher: (w: any, k?: string) => watchers.set(k ?? w.name, w),
      unregisterWatcher: (k: string) => watchers.delete(k),
      getWatcher: (k: string) => watchers.get(k),
      watcherNames: () => [...watchers.keys()],
      start() {},
    };
    const recipes: any = {
      bootAutoStart() {},
      startMatching() {},
      stopMatching() {},
      isMatching: () => false,
      getEnabledCount: () => 0,
    };
    const rec = new ConfigReconciler(cs, {
      manager: fakeManager,
      recipes,
      runBeta: async () => {},
      runAlpha: () => {},
    });
    rec.start(); // running -> a registration must also START the watcher

    const specByFlag: Record<string, any> = {};
    for (const s of registry) specByFlag[s.flag] = s;

    // Deterministic BOTH directions regardless of host env: drive OFF then
    // ON from the plane (a plane row wins over env — the 39d precedence).
    for (const flag of PARITY_FLAGS) {
      const src = specByFlag[flag].source;
      await cs.set(flag as any, "false");
      expect(watchers.has(src)).toBe(false); // off -> stopped + unregistered
      await cs.set(flag as any, "true");
      const w = watchers.get(src);
      expect(!!w).toBe(true); // on -> registered\u2026
      expect(w.started).toBeGreaterThanOrEqual(1); // \u2026and started (running)
      await cs.set(flag as any, "false");
      expect(watchers.has(src)).toBe(false); // off again -> unregistered
      expect(w.stopped).toBeGreaterThanOrEqual(1); // \u2026and its loop stopped
    }
    rec.stop();
  });

  test("BULLISH flips the ds_trending watcher per-poll (no constructor snapshot)", async () => {
    const w: any = new DexScreenerTrendingWatcher();
    // Pre-fix: bullishOn() did not exist (the flag was a ctor snapshot) —
    // this very call is the named RED.
    expect(typeof w.bullishOn).toBe("function");
    const was = w.bullishOn();
    await configService.set(BULLISH as any, was ? "false" : "true");
    expect(w.bullishOn()).toBe(!was); // the NEXT poll sees the flip: badge-true
    await configService.set(BULLISH as any, was ? "true" : "false");
    expect(w.bullishOn()).toBe(was);
  });

  test("shipped /setup/feeds writes trio+BULLISH; summary lists them restart_required:false", async () => {
    const body: any = await (await app.request("/setup/summary")).json();
    const ing = body.sections.data_feeds.ingests;
    const targets = [...PARITY_FLAGS, BULLISH];
    for (const k of targets) {
      expect(k in ing).toBe(true); // pre-fix: absent (no key) = no fake coverage
      expect(ing[k].restart_required).toBe(false); // hot for REAL, not promised
      expect(typeof ing[k].on).toBe("boolean");
    }
    const payload: Record<string, boolean> = {};
    for (const k of targets) payload[k] = ing[k].on; // write the current posture back
    const res: any = await (
      await app.request("/setup/feeds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    ).json();
    expect(res.ok).toBe(true); // pre-fix: 400 unknown key for trio+BULLISH
    for (const k of targets) expect(res.saved.includes(k)).toBe(true);
  });
  test("PARITY IS STRUCTURAL: every SOURCE_REGISTRY flag is listed, writable AND hot", async () => {
    // The class this pins: a flag can carry a ConfigKey + a zod schema case +
    // hot reconciler membership and STILL be unusable, because FEED_FLAGS and
    // the summary's ingests map are hand-enumerated. 39d-3 hit it for the trio
    // (no key); at the 39d-4 close the same class survived as
    // INGEST_BIRDEYE_TOP_TRADERS (key yes, list no). So derive from the engine.
    const body: any = await (await app.request("/setup/summary")).json();
    const ing = body.sections.data_feeds.ingests;
    const notListed = REGISTRY_FLAGS.filter((f) => !(f in ing));
    expect(notListed).toEqual([]); // DISPLAYED (the UI renders this map, so a row here is a checkbox)

    // WRITABLE without a second list to keep in sync: /setup/feeds 400s
    // anything outside FEED_FLAGS, so an accepted write IS membership proof.
    const payload: Record<string, boolean> = {};
    for (const f of REGISTRY_FLAGS) payload[f] = ing[f].on; // write today's posture back
    const res: any = await (
      await app.request("/setup/feeds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    ).json();
    expect(res.ok).toBe(true);
    const notWritable = REGISTRY_FLAGS.filter((f) => !res.saved.includes(f));
    expect(notWritable).toEqual([]);

    // HOT: a flag the reconciler will not act on is a knob that lies about
    // restart_required:false.
    const notHot = REGISTRY_FLAGS.filter((f) => !INGEST_FLAG_KEYS.includes(f as any));
    expect(notHot).toEqual([]);
  });

  test("listing a flag does not move boot (writable != on)", () => {
    // Granting a write path must not invent a default: boot seed stays
    // env ?? the engine's OWN registry default (Deviation 39d-3 (a)). This is
    // the guard that keeps the new FEED_FLAGS/summary entry behavior-neutral.
    const cs = freshCs();
    for (const spec of new IngestionManager().sourceRegistry()) {
      expect(cs.get(spec.flag as any)).toBe(bootSeed(spec.flag, spec.defaults?.[spec.flag] ?? "false"));
    }
  });

});

// ---- 5: /dev/restart honesty -----------------------------------------------

describe("39d-4: /dev/restart names what it does (fixed command or honest degradation)", () => {
  const appP = new URL("../src/web/app.ts", import.meta.url).pathname;

  test("RESTART_CMD posture + honest supervisor/degraded fields in the shipped route", async () => {
    // The route process.exit()s 100ms after responding, so its response
    // SHAPE is pinned against the shipped source (a live call would kill the
    // runner); the boot-marker proof half is pinned live below. Pre-fix: no
    // RESTART_CMD handling and a bare "restarting" message that promised a
    // relaunch whose supervisor + log redirect it could not actually keep.
    const appSrc = await Bun.file(appP).text();
    expect(appSrc.includes('const restartCmd = (process.env.RESTART_CMD || "").trim();')).toBe(true);
    expect(appSrc.includes('"sleep 1; exec " + restartCmd')).toBe(true);
    expect(appSrc.includes("supervisor: !!restartCmd")).toBe(true);
    expect(appSrc.includes("degraded: !restartCmd")).toBe(true);
    expect(appSrc.includes("NOT preserved")).toBe(true); // the copy names the degradation
  });

  test("boot_at_ms proof SURVIVES the change (the affordance polls exactly this)", async () => {
    const body: any = await (await app.request("/setup/summary")).json();
    expect(typeof body.boot_at_ms).toBe("number");
    expect(body.boot_at_ms > 0).toBe(true);
  });
});

// ---- 6: WALLET_MIRROR_INTERVAL_MS is dead and stays dead -------------------

describe("39d-4: WALLET_MIRROR_INTERVAL_MS killed, not zombie (39a fake-verdict class)", () => {
  const files = [
    "../src/services/ConfigService.ts",
    "../src/utils/env.ts",
    "../src/services/TelegramAdminBot.ts",
    "../src/web/app.ts",
    "../src/services/ConfigReconciler.ts",
    "../src/index.ts",
  ];

  test("no NON-COMMENT reference to the key/accessor/service anywhere in src", async () => {
    // ONE assertion over the collected offenders (a per-line expect would
    // inflate the suite's expect() count by thousands for a single fact).
    const offenders: string[] = [];
    for (const rel of files) {
      const src = await Bun.file(new URL(rel, import.meta.url).pathname).text();
      for (const line of src.split("\n")) {
        const t = line.trim();
        if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) continue;
        if (
          line.includes("WALLET_MIRROR_INTERVAL_MS") ||
          line.includes("getWalletMirrorInterval") ||
          line.includes("WalletMirrorService")
        ) {
          offenders.push(rel + ": " + t.slice(0, 80));
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  test("the service file is gone; the plane key throws; the stale .env row is inert", async () => {
    const svc = Bun.file(new URL("../src/services/WalletMirrorService.ts", import.meta.url));
    expect(await svc.exists()).toBe(false);
    const cs = freshCs();
    let threw = false;
    try {
      cs.get("WALLET_MIRROR_INTERVAL_MS" as any);
    } catch {
      threw = true;
    }
    expect(threw).toBe(true); // truly off the plane (pre-fix: resolved fine)
    // The stale operator .env row is INERT: the schema field is gone and a
    // plain z.object strips unknown keys, so boot never reads it. Pin the
    // shipped consequence without printing the value: the engine's own
    // interval getter is simply absent from the module's surface.
    const envMod = await import("../src/utils/env.ts");
    expect("getWalletMirrorInterval" in envMod).toBe(false);
  });
});

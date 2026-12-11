// 39d-3 anti-vacuity PROBE (run ONLY in the 99eee67 worktree): pins the
// behavioral REDs without importing ConfigReconciler (which doesn't exist
// pre-fix). Expect ALL to report RED here and GREEN on the phase tree.
import { describe, test, expect, afterAll } from "bun:test";
import { app } from "../src/web/app.ts";
import { configService } from "../src/services/ConfigService.ts";

// Operator-plane discipline (39d-2 rule): this probe writes RECIPES_ENABLED
// through the shipped route -> delete every key it may have created.
afterAll(() => {
  try {
    const { watchlistService } = require("../src/services/WatchlistService.ts");
    const del = watchlistService.getDb().prepare("DELETE FROM config_settings WHERE key = ?");
    for (const k of ["RECIPES_ENABLED", "WEB_TOKEN", "SOLANA_RPC_URL", "GMGN_API_KEY"]) del.run(k);
  } catch { /* db unavailable: nothing persisted */ }
});

describe("39d-3 probe (pre-fix: everything RED)", () => {
  test("effectiveSolRpcUrl exists on the service", () => {
    expect(typeof (configService as any).effectiveSolRpcUrl).toBe("function");
  });

  test("effectiveWebToken exists on the service", () => {
    expect(typeof (configService as any).effectiveWebToken).toBe("function");
  });

  test("POST /setup/connection route exists", async () => {
    const res = await app.request("/setup/connection", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    // Pre-fix: no such route -> 404. Post-fix: 200 {ok:true,saved:[]}.
    expect(res.status).not.toBe(404);
  });

  test("POST /settings accepts recipes_enabled (the toggle write path)", async () => {
    const res = await app.request("/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recipes_enabled: "true" }),
    });
    const body: any = await res.json();
    expect(body.ok).toBe(true); // pre-fix: 400 unrecognized key
  });

  test("/setup/summary carries boot_at_ms + connection.rpc_url + api_key.source", async () => {
    const body: any = await (await app.request("/setup/summary")).json();
    expect(typeof body.boot_at_ms).toBe("number");
    expect(typeof body.sections.connection.rpc_url).toBe("string");
    expect(["plane", "env", "unset"].includes(body.sections.model.api_key.source)).toBe(true);
  });
});

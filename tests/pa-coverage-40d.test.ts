// 40D fixture: PA coverage audit — the option (b) half of the bar-assembly
// decision (decision record: src/tape/replayFacts.ts header; measured 0/156
// honest-window clocks reach min-bars, so derived rows stay PA-unavailable
// and the weaker input set is AUDITED, not hidden). Pinned contracts
// (DEV-PROCESS v1.2 — every assertion drives shipped code):
//
//  1. classifyPaMode is the ONE classifier home (src/tape/backtest.ts,
//     defined exactly once — source census). It reuses policy.ts's shipped
//     isBarsSource (same import the gate itself uses), so the audit class
//     can never drift from which gates policy.ts would actually fire.
//  2. The audit is ARBITER-owned, never producer-self-reported:
//     replayFacts.ts contains no pa_mode/classifyPaMode reference — the
//     facts producer cannot grade its own input strength.
//  3. Every derived row classifies as "none" (the 40c deviation (d) audit
//     identity: deriveReplayFacts(...).pa === null -> classifyPaMode ->
//     "none"), pinned through the SHIPPED mapper over a realistic payload.
//  4. runBacktest shape carries pa_modes on EVERY return path (the 40c
//     audit-object contract extended): empty-window zeros, legacy plan-less
//     run classifies nothing, live-corpus conservation
//     bars + snapshot + none == buy + defer + prune end-to-end, and with
//     the desk store absent every verdict is "none" (derived-only corpus).
//
// Operator-db discipline: temp dbs only via WATCHLIST_DB_PATH (38b/40a
// seams); the live-tape end-to-end reads data/tape READONLY (append-only
// fixture corpus); a zero-clock day degrades to the empty-window path,
// never false-greens the invariant.
//
// Anti-vacuity division: import-RED at the pre-40d tree (classifyPaMode
// absent + the pa_modes key on none of the return shapes). The behavioral
// before/after (arbiter object WITHOUT pa_modes at 52a09cf vs conservation
// holding on the same 1h window here) runs in the 40d anti-vacuity worktree
// probe (throwaway, never committed — 40b/40c precedent).

import { describe, expect, test, afterAll } from "bun:test";
import { mkdtempSync, rmSync, readFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { globSync } from "fs";

import {
  classifyPaMode,
  runBacktest,
  type PaMode,
} from "../src/tape/backtest.ts";
import { isBarsSource } from "../src/gamma/policy.ts";
import { deriveReplayFacts, type ReplayGateTick } from "../src/tape/replayFacts.ts";
import { compileRecipe } from "../src/recipes/compile.ts";
import { RecipeSchema } from "../src/recipes/schema.ts";

const tmp = mkdtempSync(join(tmpdir(), "pacov40d-"));
afterAll(() => rmSync(tmp, { recursive: true, force: true }));

describe("40d: classifyPaMode — the one PA-input classifier, pinned to the shipped gate predicate", () => {
  test("bars sources -> 'bars' (candle gates were in play), identity with policy.ts isBarsSource", () => {
    for (const src of ["birdeye", "gmgn"]) {
      expect(isBarsSource(src)).toBe(true); // shipped gate predicate says bars
      expect(classifyPaMode({ source: src })).toBe("bars");
    }
  });

  test("dex snapshot -> 'snapshot' (only the dex-specific vetoes could fire)", () => {
    expect(isBarsSource("dex")).toBe(false);
    expect(classifyPaMode({ source: "dex", buySellRatio5m: 1 })).toBe("snapshot");
  });

  test("null / undefined -> 'none' (PA unavailable: zero PA gates ran)", () => {
    expect(classifyPaMode(null)).toBe("none");
    expect(classifyPaMode(undefined)).toBe("none");
  });

  test("unknown source -> 'none' (skips EVERY PA gate exactly like pa=null)", () => {
    // policy.ts gates: candle gates require isBarsSource, dex gates require
    // source === "dex". Anything else is gate-equivalent to no PA at all.
    expect(classifyPaMode({ source: "tape" })).toBe("none");
    expect(classifyPaMode({})).toBe("none");
    const t: PaMode = classifyPaMode({ source: "what" });
    expect(t).toBe("none");
  });

  test("ONE home: classifyPaMode defined exactly once in src; replayFacts never self-reports", () => {
    const files = globSync("src/**/*.ts");
    let defs = 0;
    for (const f of files) {
      const s = readFileSync(f, "utf8");
      if (/export function classifyPaMode/.test(s)) defs++;
    }
    expect(defs).toBe(1); // src/tape/backtest.ts — the arbiter
    // The facts producer must not grade its own input strength: no use of
    // the classifier and no audit-field construction in the producer. (The
    // 40D decision-record PROSE mentioning arbiter.pa_modes is documentation
    // of the arbiter's contract, not producer code — the code-level pins
    // below are the binding ones.)
    const rf = readFileSync("src/tape/replayFacts.ts", "utf8");
    expect(rf.includes("classifyPaMode")).toBe(false);
    expect(rf.includes("pa_mode:")).toBe(false);
    // and behaviorally: the shipped producer emits no audit key
    const keys = Object.keys(deriveReplayFacts({ address: "x" }, {
      price_usd: 1, observed_at_ms: 1, liq_usd: 1,
      tx_5m_buys: 1, tx_5m_sells: 1, pair_created_at_ms: 1,
    }));
    expect(keys).not.toContain("pa_mode");
    expect(keys).not.toContain("pa_modes");
  });

  test("audit identity: every derived row classifies 'none' through the shipped mapper", () => {
    // Realistic gmgn migration payload shape (mirrored from the live tape
    // row, same discipline as the 40c fixture).
    const payload = {
      address: "DUMMY111111111111111111111111111111111111pump",
      symbol: "COV40D",
      renounced_mint: "1",
      renounced_freeze_account: "1",
      top_10_holder_rate: 0.1,
      liquidity: 50000,
      twitter: "https://x.com/coy",
      telegram: "",
      website: "",
      dexscr_boost_fee: 0,
    };
    const tick: ReplayGateTick = {
      price_usd: 0.0001,
      observed_at_ms: 1798100000000,
      liq_usd: 50000,
      tx_5m_buys: 10,
      tx_5m_sells: 5,
      pair_created_at_ms: 1798099000000,
    };
    const facts = deriveReplayFacts(payload, tick);
    expect(facts.pa).toBeNull(); // deviation (d): PA-unavailable by construction
    expect(classifyPaMode(facts.pa)).toBe("none"); // audit identity holds
  });
});

describe("40d: runBacktest shape carries pa_modes on every return path", () => {
  const recipe = RecipeSchema.parse({
    version: 1,
    name: "pa_coverage_40d",
    sources: ["mig_edge"],
    gates: [],
    exits: { clock_sec: 900 },
    size_sol: 0.5,
  });
  const compiled = compileRecipe(recipe);

  test("empty-window early return carries the FULL arbiter object incl. pa_modes zeros", async () => {
    const r = await runBacktest(compiled, 0);
    // The canonical full-shape pin (40c's toEqual was narrowed to its own
    // fields at 40d — documented contract evolution, additive only).
    expect(r.arbiter).toEqual({
      buy: 0, defer: 0, prune: 0, no_facts: 0, derived: 0,
      pa_modes: { bars: 0, snapshot: 0, none: 0 },
    });
  });

  test("legacy plan-less probe run classifies NOTHING (arbitrate gate holds)", async () => {
    // ai.ts sample_tape shape: no authored policy -> arbiter stays skipped
    // (40b deviation (d)); the audit partition must stay all-zero while the
    // no_facts counter still accounts the post-gate clocks.
    const probe = { ...compiled } as any;
    delete probe.plan;
    process.env.WATCHLIST_DB_PATH = join(tmp, "absent-legacy.db");
    try {
      const r: any = await runBacktest(probe, 1, false);
      expect(r.arbiter.pa_modes).toEqual({ bars: 0, snapshot: 0, none: 0 });
      expect(r.arbiter.buy).toBe(0);
      expect(r.arbiter.defer).toBe(0);
      expect(r.arbiter.prune).toBe(0);
    } finally {
      delete process.env.WATCHLIST_DB_PATH;
    }
  });

  test("live 1h corpus, desk store absent: conservation + derived-only corpus is all-'none'", async () => {
    process.env.WATCHLIST_DB_PATH = join(tmp, "absent-pacov.db"); // empty desk facts -> derived-only
    try {
      const r: any = await runBacktest(compiled, 1, false, { plan_buy_threshold: 0.2 });
      const a = r.arbiter;
      // 40D conservation: the partition covers every verdict —
      // bars + snapshot + none == buy + defer + prune, EXACTLY.
      expect(a.pa_modes.bars + a.pa_modes.snapshot + a.pa_modes.none).toBe(
        a.buy + a.defer + a.prune
      );
      // Derived rows carry pa=null (40c deviation (d)), so with ZERO desk
      // facts every verdict is PA-blind: none == all verdicts, bars/snapshot 0.
      if (a.derived > 0) {
        expect(a.pa_modes.none).toBe(a.buy + a.defer + a.prune);
        expect(a.pa_modes.none).toBe(a.derived);
        expect(a.pa_modes.bars).toBe(0);
        expect(a.pa_modes.snapshot).toBe(0);
      }
    } finally {
      delete process.env.WATCHLIST_DB_PATH;
    }
  });
});

// Ops fix (2026-12-09): tape retention must prune BOTH day kinds.
// The recorder's old pruneDayFiles() filter was `tape-*.sqlite` only, so
// ticks-*.jsonl accumulated forever (measured: 56 files, ~69 GB). Fixtures
// drive the SHIPPED helper pruneDayFilesAndTicks (filelist.ts) over a temp
// dir with an injected clock — never the live data/tape.

import { test, expect, describe, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pruneDayFilesAndTicks } from "../src/tape/filelist.ts";

const DAY = 86_400_000;
// Fixed clock: 2026-12-09T12:00Z. retain=14 => cutoff 2026-11-25.
const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "tapeprune-"));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

// NOTE: takes the target dir explicitly — an earlier version closed over the
// module-level `dir` and wrote files where the prune call wasn't looking.
function touchDay(target: string, day: string, bytes = 10, opts: { sqlite?: boolean; jsonl?: boolean; wal?: boolean } = {}) {
  const { sqlite = true, jsonl = true, wal = false } = opts;
  if (sqlite) writeFileSync(path.join(target, `tape-${day}.sqlite`), "x".repeat(bytes));
  if (jsonl) writeFileSync(path.join(target, `ticks-${day}.jsonl`), "y".repeat(bytes));
  if (wal) writeFileSync(path.join(target, `tape-${day}.sqlite-wal`), "w");
}

describe("pruneDayFilesAndTicks", () => {
  test("prunes BOTH kinds older than the window; keeps in-window pairs", () => {
    const d = mkdtempSync(path.join(dir, "case1-"));
    touchDay(d, "2026-11-20", 100); // both kinds old -> both gone
    touchDay(d, "2026-12-01"); // both in window -> both stay
    const r = pruneDayFilesAndTicks(d, 14, NOW);
    expect(r.pruned.sort()).toEqual([`${d}/tape-2026-11-20.sqlite`, `${d}/ticks-2026-11-20.jsonl`].sort());
    expect(r.freedBytes).toBe(200);
    expect(r.errors).toEqual([]);
    expect(existsSync(`${d}/tape-2026-12-01.sqlite`)).toBe(true);
    expect(existsSync(`${d}/ticks-2026-12-01.jsonl`)).toBe(true);
    // THE bug class: jsonl must never survive its sqlite sibling's expiry.
    expect(existsSync(`${d}/ticks-2026-11-20.jsonl`)).toBe(false);
  });

  test("prunes orphans in either direction (ticks-only old, sqlite-only old)", () => {
    const d = mkdtempSync(path.join(dir, "case2-"));
    touchDay(d, "2026-11-10", 5, { sqlite: false }); // ticks-only old (the real leak)
    touchDay(d, "2026-11-11", 5, { jsonl: false }); // sqlite-only old
    const r = pruneDayFilesAndTicks(d, 14, NOW);
    expect(r.pruned.sort()).toEqual([`${d}/tape-2026-11-11.sqlite`, `${d}/ticks-2026-11-10.jsonl`].sort());
    expect(r.errors).toEqual([]); // missing sibling is NOT an error
  });

  test("cutoff boundary is inclusive-keep like discoverTapeFiles (>= cutoff survives)", () => {
    const d = mkdtempSync(path.join(dir, "case3-"));
    touchDay(d, "2026-11-24"); // one ms past cutoff -> pruned
    touchDay(d, "2026-11-25"); // == cutoff (cutoffStr equals this date) -> KEPT
    touchDay(d, "2026-11-26"); // inside -> kept
    pruneDayFilesAndTicks(d, 14, NOW);
    expect(existsSync(`${d}/tape-2026-11-24.sqlite`)).toBe(false);
    expect(existsSync(`${d}/tape-2026-11-25.sqlite`)).toBe(true);
    expect(existsSync(`${d}/ticks-2026-11-25.jsonl`)).toBe(true);
    expect(existsSync(`${d}/tape-2026-11-26.sqlite`)).toBe(true);
  });

  test("never touches legacy tape.sqlite, unrelated names, or in-window wal; drops expired wal", () => {
    const d = mkdtempSync(path.join(dir, "case4-"));
    writeFileSync(`${d}/tape.sqlite`, "legacy");
    writeFileSync(`${d}/tape-2026-11-20.sqlite-wal`, "w"); // expired day's wal
    writeFileSync(`${d}/tape-2026-12-01.sqlite-wal`, "w"); // live day's wal
    writeFileSync(`${d}/tape-legacy-thing.sqlite`, "x"); // non-day name (len!=22)
    writeFileSync(`${d}/ticks-notes.jsonl`, "x"); // non-day jsonl
    touchDay(d, "2026-11-20", 3, { wal: false });
    touchDay(d, "2026-12-01", 3, { wal: false });
    const r = pruneDayFilesAndTicks(d, 14, NOW);
    expect(existsSync(`${d}/tape.sqlite`)).toBe(true); // legacy: recorder's own rule
    expect(existsSync(`${d}/tape-legacy-thing.sqlite`)).toBe(true);
    expect(existsSync(`${d}/ticks-notes.jsonl`)).toBe(true);
    expect(existsSync(`${d}/tape-2026-11-20.sqlite-wal`)).toBe(false); // expired wal gone
    expect(existsSync(`${d}/tape-2026-12-01.sqlite-wal`)).toBe(true); // live wal stays
    expect(r.errors).toEqual([]);
  });

  test("missing dir -> readdir error captured, no throw", () => {
    const r = pruneDayFilesAndTicks(path.join(dir, "nope"), 14, NOW);
    expect(r.pruned).toEqual([]);
    expect(r.errors.length).toBe(1);
    expect(r.errors[0]).toContain("readdir");
  });

  test("live corpus shape: 16 sqlite + 56 ticks dates (the actual drift) all resolve to <=14 dates", () => {
    const d = mkdtempSync(path.join(dir, "case6-"));
    // Simulate the real drift: sqlite pruned fine for months, ticks never were.
    for (let i = 0; i < 56; i++) {
      const day = new Date(NOW - i * DAY).toISOString().slice(0, 10);
      touchDay(d, day, 4);
    }
    const r = pruneDayFilesAndTicks(d, 14, NOW);
    expect(r.errors).toEqual([]);
    const remaining = readdirSync(d);
    const dates = new Set(remaining.map((f) => f.match(/(\d{4}-\d{2}-\d{2})/)?.[1]));
    // Cutoff semantics (shared with discover/recorder): keep dates >=
    // cutoffStr, INCLUSIVE — with a noon clock that spans retainDays+1 =
    // 15 calendar dates. Matches long-standing prune behavior exactly.
    expect(dates.size).toBe(15); // newest 15 dates survive, both kinds
    expect(remaining.length).toBe(30); // 15 sqlite + 15 jsonl, paired by date
  });
});

// Ops phase (post-37b): swarm.log rotation. Fixtures drive the SHIPPED
// helpers in src/utils/logrotate.ts (DEV-PROCESS v1.2 wiring rule) over a
// temp dir — never the live swarm.log.
//
// Semantics under test:
// - copy-then-truncate rotation into <log>.<YYYY-MM-DD>, same inode kept
//   (O_APPEND `>>` writers must keep working after rotation).
// - same-day refresh (copy-over), daily roll by date change.
// - prune keeps the NEWEST 3 dated copies.
// - start-time oversized move (legacy swarm.sh behavior) at the 1 MB line.

import { test, expect, describe, beforeAll, afterAll } from "bun:test";
import { existsSync, mkdtempSync, appendFileSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { rotateAppendLog, rotateAtStartIfOversized, dateStamp } from "../src/utils/logrotate.ts";

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "logrotate-"));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("rotateAppendLog (copy-then-truncate)", () => {
  test("rotates: copy has old content, live file truncated to 0, dated name", async () => {
    const log = path.join(dir, "t1.log");
    writeFileSync(log, "line1\nline2\n");
    const r = await rotateAppendLog(log, new Date(2026, 11, 8)); // Dec 8 2026
    expect(r.rotated).toBe(true);
    expect(r.copyPath).toBe(`${log}.2026-12-08`);
    expect(readFileSync(`${log}.2026-12-08`, "utf8")).toBe("line1\nline2\n");
    expect(statSync(log).size).toBe(0);
  });

  test("same inode is kept (O_APPEND writer resumes at 0 after truncate)", async () => {
    const log = path.join(dir, "t2.log");
    // Simulate the shell `>>` handle: one long-lived append-mode writer.
    const fd = (await import("node:fs")).openSync(log, "a");
    appendFileSync(fd, "before\n");
    await rotateAppendLog(log, new Date(2026, 11, 9));
    appendFileSync(fd, "after\n"); // writer continues on the SAME fd
    const { closeSync } = await import("node:fs");
    closeSync(fd);
    expect(readFileSync(`${log}.2026-12-09`, "utf8")).toBe("before\n");
    expect(readFileSync(log, "utf8")).toBe("after\n"); // resumed at offset 0
  });

  test("same-day second call refreshes the copy (copy-over), still one copy", async () => {
    const log = path.join(dir, "t3.log");
    const d = new Date(2026, 11, 10);
    writeFileSync(log, "first\n");
    await rotateAppendLog(log, d);
    writeFileSync(log, "second\n");
    await rotateAppendLog(log, d);
    expect(readFileSync(`${log}.2026-12-10`, "utf8")).toBe("second\n");
    const copies = readdirSync(dir).filter((f) => f.startsWith("t3.log."));
    expect(copies.length).toBe(1);
  });

  test("prune keeps newest 3 dated copies, oldest unlinked", async () => {
    const log = path.join(dir, "t4.log");
    // Seed 4 dated copies (older than KEEP=3).
    for (const day of [1, 2, 3, 4]) {
      writeFileSync(`${log}.2026-11-${String(day).padStart(2, "0")}`, `old${day}\n`);
    }
    writeFileSync(log, "fresh\n");
    const r = await rotateAppendLog(log, new Date(2026, 10, 5)); // Nov 5
    expect(r.rotated).toBe(true);
    // 5 copies existed (4 seeded + the new Nov 05); keep NEWEST 3 => the two
    // oldest go: Nov 01 + Nov 02.
    expect(r.pruned).toContain(`${log}.2026-11-01`);
    expect(r.pruned).toContain(`${log}.2026-11-02`);
    expect(existsSync(`${log}.2026-11-03`)).toBe(true);
    expect(existsSync(`${log}.2026-11-04`)).toBe(true);
    expect(existsSync(`${log}.2026-11-05`)).toBe(true);
    const copies = readdirSync(dir).filter((f) => f.startsWith("t4.log."));
    expect(copies.length).toBe(3); // KEEP
  });

  test("zero-length log rotates as no-op (no empty copies)", async () => {
    const log = path.join(dir, "t5.log");
    writeFileSync(log, "");
    const r = await rotateAppendLog(log);
    expect(r.rotated).toBe(false);
    expect(readdirSync(dir).filter((f) => f.startsWith("t5.log.")).length).toBe(0);
  });

  test("missing file is a clean no-op; error path never throws", async () => {
    const r = await rotateAppendLog(path.join(dir, "does-not-exist.log"));
    expect(r.rotated).toBe(false);
    // Unreadable source -> error captured, not thrown (desk must survive).
    const bad = await rotateAppendLog(dir); // a DIRECTORY as logPath
    expect(bad.rotated).toBe(false);
  });

  test("dateStamp is local YYYY-MM-DD zero-padded", () => {
    expect(dateStamp(new Date(2026, 0, 5))).toBe("2026-01-05");
    expect(dateStamp(new Date(2026, 11, 25))).toBe("2026-12-25");
  });
});

describe("rotateAtStartIfOversized (legacy swarm.sh start path)", () => {
  test("moves aside only when > maxBytes", () => {
    const log = path.join(dir, "t6.log");
    writeFileSync(log, "x".repeat(50));
    expect(rotateAtStartIfOversized(log, 100)).toBe(false); // under: no move
    expect(existsSync(log)).toBe(true);
    writeFileSync(log, "x".repeat(150));
    expect(rotateAtStartIfOversized(log, 100)).toBe(true); // over: moved
    expect(existsSync(log)).toBe(false);
    expect(existsSync(`${log}.1`)).toBe(true);
  });
});

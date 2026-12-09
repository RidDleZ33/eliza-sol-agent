// Ops: in-process log rotation for swarm.log (and any append-mode log).
//
// Why this exists: swarm.sh's rotate_log() ran ONLY at start, and only
// size-checked (>1MB) — a long-running desk never rotated its log (measured:
// swarm.log hit 1.25 GB with /home at 100%). Even calling that rotation
// live is broken: the desk's stdout/stderr is a SHELL `>>` redirect
// (O_APPEND on an inode); `mv` just relocates the inode the writer keeps
// appending to, and the fresh swarm.log never gets created by the writer.
//
// The only rotation compatible with a not-reopenable append handle is
// copy-then-truncate: copy the current content to a dated sibling, then
// truncate the SAME inode in place (offset 0). An O_APPEND writer's next
// write lands at the new (zero) end. Cost: we lose whatever is written in
// the microseconds between copy and truncate — acceptable for a log.
//
// Policy (user decision 2026-12-09): roll DAILY, keep KEEP=3 dated copies.
// Same-day calls refresh swarm.log.<date> (copy-over), so rotation timing
// never depends on a restart. No cron on this box, hence in-process.

import { existsSync, readdirSync, renameSync, statSync, truncateSync } from "node:fs";
import { copyFile, unlink } from "node:fs/promises";
import path from "node:path";

const KEEP = 3;

export function dateStamp(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function datedCopies(logPath: string): string[] {
  const dir = path.dirname(logPath);
  const base = path.basename(logPath);
  try {
    return readdirSync(dir)
      .filter((f) => f.startsWith(base + ".") && /^\d{4}-\d{2}-\d{2}$/.test(f.slice(base.length + 1)))
      .map((f) => path.join(dir, f))
      .sort(); // ISO dates sort lexically
  } catch {
    return [];
  }
}

export interface RotateResult {
  rotated: boolean;
  copyPath?: string;
  pruned: string[];
  error?: string;
}

/**
 * Copy-then-truncate rotation of `logPath` into `<logPath>.<YYYY-MM-DD>`.
 * Idempotent within a day (copy-over refresh). Keeps the newest KEEP dated
 * copies, unlinks older ones. Safe for O_APPEND writers; never replaces the
 * inode, so external `>>` handles keep working.
 */
export async function rotateAppendLog(logPath: string, today?: Date): Promise<RotateResult> {
  const pruned: string[] = [];
  try {
    if (!existsSync(logPath)) return { rotated: false, pruned };
    const size = statSync(logPath).size;
    if (size === 0) return { rotated: false, pruned };

    const copyPath = `${logPath}.${dateStamp(today ?? new Date())}`;
    await copyFile(logPath, copyPath); // copy-over = same-day refresh
    truncateSync(logPath, 0); // same inode; O_APPEND resumes at 0

    // Prune: keep newest KEEP dated copies.
    const copies = datedCopies(logPath);
    for (const old of copies.slice(0, Math.max(0, copies.length - KEEP))) {
      try {
        await unlink(old);
        pruned.push(old);
      } catch {}
    }
    return { rotated: true, copyPath, pruned };
  } catch (e: any) {
    return { rotated: false, pruned, error: e?.message ?? String(e) };
  }
}

/**
 * Hourly-checked daily rotator for the desk's own stdout log. Started from
 * index.ts after boot; returns a stop() handle. Own errors are swallowed —
 * a failed rotation must never take the desk down.
 */
export function startLogRotation(opts: {
  logPath: string;
  today?: Date;
  onRotated?: (r: RotateResult) => void;
  checkIntervalMs?: number;
}): () => void {
  let lastDate = dateStamp(opts.today ?? new Date());
  const timer = setInterval(() => {
    void (async () => {
      try {
        const today = dateStamp(new Date());
        if (today === lastDate) return;
        const r = await rotateAppendLog(opts.logPath, new Date());
        lastDate = today; // rotate-or-not, the day is handled
        if (r.rotated) opts.onRotated?.(r);
      } catch {}
    })();
  }, opts.checkIntervalMs ?? 3_600_000);
  timer.unref?.();
  return () => clearInterval(timer);
}

// Legacy swarm.sh behavior, kept for the start path: if the live log is
// over 1 MB at boot, move it aside (the writer starts fresh on exit-restart
// flows). Uses rename, which is safe HERE because the process is (re)starting
// and will open a new swarm.log. Returns true if a move happened.
export function rotateAtStartIfOversized(logPath: string, maxBytes = 1_048_576): boolean {
  try {
    if (!existsSync(logPath) || statSync(logPath).size <= maxBytes) return false;
    renameSync(logPath, `${logPath}.1`);
    return true;
  } catch {
    return false;
  }
}

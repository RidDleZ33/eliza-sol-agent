// Shared tape file discovery for read-only tools
// Discovers day files in the retention window and optionally legacy file.

import { existsSync, readdirSync, statSync, unlinkSync } from "fs";
import { getTapeRetainDays } from "../utils/env";

const TAPE_DIR = "data/tape";
const LEGACY_DB = "data/tape/tape.sqlite";

export function dateFilename(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function dayFilePath(dateStr: string): string {
  return `${TAPE_DIR}/tape-${dateStr}.sqlite`;
}

export interface PruneResult {
  pruned: string[];
  freedBytes: number;
  errors: string[];
}

// Ops fix (user 2026-12-09): retention must cover BOTH day-file kinds.
// recorder.ts pruneDayFiles() only matched `tape-*.sqlite`, so the
// ticks-YYYY-MM-DD.jsonl sidecars accumulated forever (measured: 56 files,
// ~69 GB of 89 GB on a 100%-full disk). Policy: ticks retention MATCHES
// sqlite retention (TAPE_RETAIN_DAYS, default 14) — the user's call.
// Cutoff semantics identical to discoverTapeFiles (datePart < cutoffStr),
// so pruning and discovery can never disagree on which days exist; the
// legacy `tape.sqlite` is NOT touched here (recorder prunes it by its own
// newest-tick rule). Day-prefix + length-guarded so unrelated files are
// never matched.
export function pruneDayFilesAndTicks(
  dir: string = TAPE_DIR,
  retainDays = getTapeRetainDays(),
  now = Date.now(),
): PruneResult {
  const pruned: string[] = [];
  let freedBytes = 0;
  const errors: string[] = [];

  let names: string[];
  try {
    names = readdirSync(dir);
  } catch (e: any) {
    return { pruned, freedBytes, errors: [`readdir: ${e.message}`] };
  }

  const cutoffStr = dateFilename(new Date(now - retainDays * 86400000));

  const dayDates = new Set<string>();
  for (const f of names) {
    if (f.startsWith("tape-") && f.length === 22 && f.endsWith(".sqlite")) {
      dayDates.add(f.slice(5, 15));
    } else if (f.startsWith("ticks-") && f.length === 22 && f.endsWith(".jsonl")) {
      dayDates.add(f.slice(6, 16));
    }
  }

  for (const datePart of dayDates) {
    if (datePart >= cutoffStr) continue;
    for (const p of [`${dir}/tape-${datePart}.sqlite`, `${dir}/ticks-${datePart}.jsonl`]) {
      try {
        if (existsSync(p)) {
          freedBytes += statSync(p).size;
          unlinkSync(p);
          pruned.push(p);
        }
      } catch (e: any) {
        errors.push(`${p}: ${e.message}`);
      }
    }
    // SQLite sidecars (-wal / -shm) only ever belong to day files.
    for (const ext of ["-wal", "-shm"]) {
      const sidecar = `${dir}/tape-${datePart}.sqlite${ext}`;
      try {
        if (existsSync(sidecar)) unlinkSync(sidecar);
      } catch (e: any) {
        errors.push(`${sidecar}: ${e.message}`);
      }
    }
  }

  return { pruned, freedBytes, errors };
}

export interface TapeFile {
  path: string;
  kind: "day" | "legacy";
}

export function discoverTapeFiles(includeLegacy?: boolean): TapeFile[] {
  const retainDays = getTapeRetainDays();
  const cutoff = new Date(Date.now() - retainDays * 86400000);
  const cutoffStr = dateFilename(cutoff);
  const files: TapeFile[] = [];

  if (!existsSync(TAPE_DIR)) return files;

  try {
    const allFiles = readdirSync(TAPE_DIR).filter(
      (f: string) => f.endsWith(".sqlite")
    );

    for (const f of allFiles) {
      const path = `${TAPE_DIR}/${f}`;

      // Day file: tape-YYYY-MM-DD.sqlite (len 22; the old === 27 guard
      // never matched a real name — measured: discover returned 0 files
      // against the live 16-file corpus, 2026-12-09 fix).
      if (f.startsWith("tape-") && f.length === 22) {
        const datePart = f.slice(5, 15);
        if (datePart >= cutoffStr) {
          files.push({ path, kind: "day" });
        }
      }

      // Legacy file
      if (f === "tape.sqlite" && includeLegacy) {
        files.push({ path, kind: "legacy" });
      }
    }
  } catch (e: any) {
    console.log(`[tape] discover failed: ${e.message}`);
  }

  return files;
}
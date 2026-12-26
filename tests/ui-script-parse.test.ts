// 40d-REVIEW permanent guard fixture (operator request 2026-12-26): the
// desk UI shipped DEAD for 12 days (5e2eea2..dc2c2e6, all form factors)
// because an unescaped apostrophe in index.html:2592 killed the ENTIRE
// inline script at parse time — and the suite stayed green the whole time.
// Root cause class: JS syntax validity is invisible to grep-style pins and
// to `bun test` (the UI script is never imported/executed by tests).
// This fixture makes a syntax-broken index.html RED at test time:
//
//  1. Every <script> block in src/web/public/index.html is extracted and
//     fed to the engine's own `node --check` (spawned; bun cannot
//     node-check itself). This is the exact check the 40d review ran by
//     hand — now permanent.
//  2. The 12-day incident is PINNED: the desk's restart help text must
//     carry the escaped apostrophe `desk\'s` (the original defect).
//     Reverting the fix re-breaks this fixture.
//  3. The deskFetch pin lives in plan-sweep-40b.test.ts (await-prefixed
//     count = 45); this fixture does not duplicate it — it adds the axis
//     that fixture cannot see: does the script PARSE at all?
//
// If this ever fails: the desk UI is dead (or about to die) for every
// visitor — treat as a deploy-stopper, not a cosmetic failure.

import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdtempSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const HTML = readFileSync(join(import.meta.dir, "..", "src", "web", "public", "index.html"), "utf8");

function extractScriptBlocks(html: string): string[] {
  // Inline <script> blocks only (no src= attr): those are the ones whose
  // syntax can kill the page without any network involvement.
  const out: string[] = [];
  const re = /<script>([\s\S]*?)<\/script>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) out.push(m[1]);
  return out;
}

function nodeCheck(js: string): { ok: boolean; stderr: string } {
  const dir = mkdtempSync(join(tmpdir(), "uiparse-"));
  const file = join(dir, "block.js");
  writeFileSync(file, js);
  try {
    execFileSync("node", ["--check", file], { stdio: ["ignore", "pipe", "pipe"] });
    return { ok: true, stderr: "" };
  } catch (e: any) {
    return { ok: false, stderr: String(e.stderr || e.message) };
  }
}

test("every inline <script> block in index.html PARSES (the 12-day dead-UI guard)", () => {
  const blocks = extractScriptBlocks(HTML);
  expect(blocks.length).toBeGreaterThan(0);
  for (const [i, block] of blocks.entries()) {
    const { ok, stderr } = nodeCheck(block);
    expect(ok).toBe(true);
    if (!ok) {
      // Surface the failing block's head so the fix is obvious in the log.
      console.error(`inline <script> block #${i} FAILED node --check:\n${block.slice(0, 400)}\n${stderr}`);
    }
  }
});

test("the 12-day incident itself is pinned: desk's restart help carries the escaped apostrophe", () => {
  // The defect text (unescaped) must NOT appear; the escaped form must.
  expect(HTML.includes("in the desk's environment")).toBe(false);
  expect(HTML.includes("in the desk\\'s environment")).toBe(true);
});

test("served-vs-disk stays cheap to prove: index.html has no absolute localhost URLs", () => {
  // Mobile clients hit the desk over the network; an absolute
  // http://localhost:3000 URL baked into the page is a latent failure
  // mode distinct from the parse class this fixture guards.
  expect(HTML.includes("localhost:3000")).toBe(false);
  expect(HTML.includes("127.0.0.1:3000")).toBe(false);
});
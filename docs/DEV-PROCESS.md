# DEV-PROCESS — eliza-sol-agent (v1.1, 2026-12-08 — engraphis session ritual added)

Contract for the ledger-chained multi-session dev loop. The process itself is
in-repo and reviewable; it is not folklore held by whichever chat is active.

## State hierarchy (higher wins)

1. **Code + test suites** — the suites ARE current behavior.
2. **STATUS.md** (repo root) — the ONLY file that says what to do next.
   (Root, not `.eliza/` — that dir is gitignored and holds runtime state.)
3. **Design docs** — `PROJECT_SPEC.MD`, `RECORDER_SCHEMA.md`: what was decided and why.
4. **Agent memories / chats / engraphis session handoffs** — orientation only.
   Never act on memory over the ledger.

Conflict rule: a mismatch is a finding. Stop, record it under "Deviations from
plan", fix the losing side in the same commit.

## Verification suites (definition of done)

| Suite | Command | Tripwire |
|-------|---------|----------|
| Fast | `bun test` | counts must match STATUS.md (145/0 after 36b-2) |
| Boot smoke | dry-run `bun src/index.ts`, then `curl localhost:3000/health` | ok:true, no crash-loop, clean log tail |
| Tape status | `curl localhost:3000/dev/tape/status` | responds |

Run the fast suite at OPENING, not just at close. This repo runs **live daemons
against the checkout** (desk + tape): a pushed red boot can restart the
operator's live desk into a crash loop. Never push mid-red. After boot-path
phases, tell the user to restart the daemons.

## Opening ritual (every session)

1. `git log --oneline -5 && git status --short` — HEAD must match the ledger's
   last-green claim (or the ledger names the newer commits).
2. `bun test` — compare to the ledger's counts. Mismatch = stale tree:
   stop and report; do not "fix" blindly.
3. Read STATUS.md fully: current phase checkboxes, open threads, NEXT-PROMPT.
4. **engraphis session start** — workspace `eliza-sol-agent`, one-line phase
   goal. Use the returned context packet for orientation only (it can be
   stale; the ledger wins). If the next chat is a fresh execution of the
   NEXT-PROMPT, this call is what makes it warm rather than cold.
5. Do exactly the NEXT-PROMPT. One phase slice per session.

## Closing ritual (the phase did not happen unless ALL are true)

- Suites green (fast always; boot smoke when boot/exec touched).
- STATUS.md updated: checkbox, deviations (write "none" explicitly — deviations
  are gold for the next chat), new open threads, last-green commit + suite
  counts, and a NEW NEXT-PROMPT written by THIS chat (it knows the real
  starting state better than any pre-drafted prompt).
- One clean commit including the ledger. Push. Phase tag optional as rollback anchor.
- Tell the user if running daemons need a restart.
- **engraphis session end** — AFTER the commit+push: same handoff summary you
  wrote into STATUS.md (sha, counts, deviations, threads) + outcome label.
  Handoff mirrors the ledger; it never replaces it.

Self-containedness rule: a fresh chat needs NOTHING but the injection prompt +
the NEXT-PROMPT text. If that fails, the prompt isn't done. The engraphis
session pair is an enhancement on top of that floor, never a dependency.

## Engraphis ritual (session memory)

- **Open:** `engraphis_session` start (workspace `eliza-sol-agent`, repo
  `eliza-sol-agent`, the phase as goal) → bounded relevant context.
  **Close:** `engraphis_session` end with the handoff summary (sha, suite
  counts, deviations, open threads) + outcome.
- **Mid-phase:** `engraphis_remember` discoveries, measurements, and locked
  decisions as they happen — one tight memory each, never a log dump. This is
  how a discovery in phase N is still visible to phase N+3's opening context.
- **Authority:** memories are layer-4 caches. Commit first, then remember —
  memory follows git, never leads it. Anything uncommitted dies with the
  session; if it matters, it goes in STATUS.md and the commit.
- **Hygiene:** stale memories are findings, same as stale ledger lines —
  correct or supersede them in the same session (a superseding memory naming
  the old one is fine; silent contradiction is not).
- One session per phase: start at opening, end at closing. The end-handoff is
  the warm-boot path for the next phase's session.

## Git rules

- Branch: `master`. Targeted edits only — never rewrite whole files.
- Commit message: `phase-<NN><letter>: <short imperative>` (established convention).
- Never track `*.log*`, `*.tar.gz`, `.env`, `.eliza/`, `*.db`. If a blob is
  already tracked and .gitignore misses it, `git rm --cached` in a hygiene phase.
- Secrets never enter diffs, logs, or commit messages.

## Product invariants (from PROJECT_SPEC.MD; phases may add, not reopen)

- Code owns facts and money; LLM owns interpretation of ambiguous text only.
- One executor (`TradeExecutionService`), one exit engine (`PositionManagerService`),
  one dry-run truth (`DRY_RUN`/`DRY_RUN_MODE` aliasing in ConfigService).
- No `execute_trade` LLM tool, no plugin signing; ElizaOS stays off the hot path.
- Paper and live blotters never mix; house wallet is the only spender.
- Tape schema v1 locked; ticks append-only, never UPDATE.
- Watch-set from computed holders/flow, not prose. No scraping X without a bearer.
- Desk boots dark when no strategy auto-starts (locked 2026-12-08, see STATUS.md).

## Anti-drift rules

- No scope creep: discoveries go to "Open threads", not into the diff.
- New claims need a measurement (a script run or file:line citation, not vibes).
- User-facing docs (`README.md`, `PROJECT_SPEC.MD`) are caches of repo state:
  audit against shipped code when touching their area; fix tense-slippage and
  overclaims on sight, in-scope only.
- Pivots are recorded as deviations WITH the re-measurements that justify them;
  old reasoning kept as marked provenance, not deleted.
- Reserved namespaces: phase ids 36–39 per the plan table in STATUS.md; new
  phases extend the numbering, never renumber.

## Injection prompt (~100 tokens, paste into any agent's project context)

```
eliza-sol-agent (Bun + TS, repo root /home/user/eliza-sol-agent, branch master).
Read STATUS.md before editing — it is the only source of what's next. Run
`bun test` and compare counts to the ledger; mismatch = stale tree, stop and
report. One phase per session: do the NEXT-PROMPT, nothing more. Close: update
STATUS.md (checkbox, deviations, open threads, last-green sha + counts, new
NEXT-PROMPT), commit `phase-XX: ...`, push, stop. Live daemons run on this
checkout: never push mid-red. Secrets never in diffs. Ritual also includes an
engraphis session: start at open (workspace eliza-sol-agent), end at close
with the handoff summary; memories are orientation caches, never the ledger.
```

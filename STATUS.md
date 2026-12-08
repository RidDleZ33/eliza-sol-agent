# STATUS — eliza-sol-agent ledger

The ONLY file that says what to do next. Chats and memories are caches; if this
file disagrees with them, this file wins. If it disagrees with code+tests, code
wins — fix the ledger in the same commit.

Process contract: `docs/DEV-PROCESS.md`. Design docs: `PROJECT_SPEC.MD`,
`RECORDER_SCHEMA.md`.

## Last verified green

- commit: `e06bffd` (master, 2026-12-08) — phase-25S-fix
- `bun test`: **143 pass / 2 fail** (301 expects, 20 files). Causes measured:
  - `ingest source flag helpers > default flags match expected matrix` —
    `test/ingest-sources.test.ts:47`. NOT a stale default: the test asserts
    *code defaults* but `ingestFlag` reads `env.*` after `dotenv.config()`
    (`src/utils/env.ts:3`), and the operator `.env` sets
    `INGEST_BIRDEYE_TRENDING=false` → expected true, received false. The test
    is env-sensitive; fix = isolate it (clear the matrix keys for the test) —
    do NOT flip the shipped default to satisfy it.
  - `trade book aggregation > formatBook header has n=5 and total pnl` —
    `src/services/trade-book.test.ts:154`. Genuine stale assertion: header is
    now `BOOK  n=5  pnl=-0.03  net=-0.03 SOL  wr=60%`; expectation
    `pnl=-0.03 SOL` predates the pnl/net split. Fix the expectation.
  - **36b-2** sets the tripwire to 145/0.
- boot smoke: not yet scripted (36b-2 adds it); manual smoke = dry-run `bun src/index.ts` reaches `GET /health` :3000.
- CAUTION: live daemons (desk + tape, running since 2026-11-30) run against this
  checkout. Never push a red boot. Restart daemons after boot-path phases.

## Decisions (locked — do not reopen)

- **Fallback death (2026-12-08, user):** the nameless hardcoded path in
  `MigrationEdgeWatcher` (`tradeSize = 0.75`, `MIN_LIQUIDITY`/`MAX_LIQUIDITY`
  consts, used when no recipe enabled) is pre-recipe-engine legacy. It becomes a
  real named strategy `mig-edge-v1` in `recipes.db`. It is **not** auto-enabled
  on restart. Auto-start is a per-strategy option (`strategies.auto_start`);
  if none auto-start, the desk boots **dark** (fail-closed). Never magic-trade.
- `recipes.db` is gitignored → fresh db = zero strategies = dark desk. By design.
- Existing invariants stand: code owns money, one executor, one exit engine
  (`PositionManagerService`), tape append-only, ElizaOS off the hot path.

## Current phase: 36b-1 — seed the dev loop

- [x] STATUS.md ledger exists (this file)
- [x] docs/DEV-PROCESS.md contract committed
- [x] plan table with reserved namespace 36–39 + draft NEXT-PROMPTs
- [ ] **NEXT — 36b-2**: green the two stale tests + untrack log/tarballs; tripwire 145/0

## Plan (goals stable; work-prompts volatile — regenerate at each close)

| ID | Deliverable | What it proves |
|----|-------------|----------------|
| 36a | Eliza detach: delete `src/utils/dex.ts`, `src/utils/warRoom.ts`, `src/plugins/*` (consensus, watchlist, trading-execution, telegramTelemetry), `characters/`, `eliza.json`; strip 8 `@elizaos/*` deps + devDep + build externals | Runtime story is one file: Bun, no Eliza |
| 36b | Loop artifacts (done 36b-1) + green tests + `git rm --cached` the 4 tracked junk blobs (36b-2) | Loop runs cold on a fresh chat |
| 37a | Recipe-gate drift closed: `nuke_ratio`, `pool_age_sec`, `vol_1h` real through compile → evaluator → backtest, or hidden from UI | UI promises = compiler enforces |
| 37b | `rules` decision: wire `src/execution/rule-engine.ts` `evaluateRules()` into PositionManager exits, or cut the field from schema/UI | No half-dead contract in the editor |
| 38a | Strategy attribution: every BUY persists `strategy_id`; backtest + tape join by strategy | Evidence layer attributes PnL per strategy |
| 38b | Kill fallback per locked decision; `auto_start` column + UI toggle; `mig-edge-v1` migration script | Web UI is the desk's brain; dark ≠ default |
| 39a | Web-only audit: enumerate env-only knobs (`POSITION_CHECK_INTERVAL_MS`, slippage, daily-loss…), decide config-vs-UI each | Nothing important needs .env edit + restart |
| 39b | Close gaps: UI shows active strategy + reason for every DEFER; live matching state first-class | Full control + observability from :3000 |

## Open threads (parking lot — discoveries, NOT scope)

- Two test dirs coexist after 35an: `test/` and `tests/` (recipes tests in `tests/`). Fold into one when convenient.
- `web/app.ts` `/strategies` list open-codes a `better-sqlite3` connection instead of using `recipes/db.ts` helpers (~L211).
- `web/app.ts` `/swarm/*` routes (L536–570) still speak retired committee vocabulary; rename/remove in 39a.
- `RecipesEvaluator.restartMatching()` matching-flag dance is effectively a no-op; simplify with 37a.
- `CandidateFacts` uses `[key: string]: any`; tighten types when 37a adds gates.
- `PROJECT_SPEC.MD` L18 ("no recipe match means no buy") will need a tense fix when 38b lands.
- `.env` has both `DRY_RUN` and `DRY_RUN_MODE` (fail-closed alias exists in ConfigService; leave alone unless 39a says otherwise).

## Deviations from plan

none (36b-1 seeded the ledger; 36a was reordered to run after 36b-1 by user choice on 2026-12-08)

## Draft NEXT-PROMPTs (starting points — the operative one is always regenerated at close)

**36a — Eliza detach.**
```
CONTEXT: eliza-sol-agent, master, ledger green per STATUS.md. ElizaOS is retired
(2025-09 committee spec); PROJECT_SPEC.MD documents it as not the boot path.
TASK: delete dead Eliza surface and prove nothing live depended on it.
1. Confirm zero live importers first: grep -rn "utils/dex|utils/warRoom|plugins/consensus|plugins/watchlist/index|plugins/trading-execution|telegramTelemetry" src --include=*.ts must show only self/references (verified 2026-12-08: only string coincidences).
2. git rm src/utils/dex.ts src/utils/warRoom.ts && git rm -r src/plugins
   characters && git rm eliza.json (keep .agents/skills/elizaos — that is
   agent tooling, not runtime).
3. package.json: drop the 8 @elizaos/* deps + @elizaos/cli devDep + all
   --external:@elizaos/* from the build script.
4. bun install (lockfile update), bun test green, boot smoke /health ok.
5. Close ledger; commit "phase-36a: detach ElizaOS from dead modules and deps";
   push; tell user to restart daemons (node_modules changed).
```

**37a — recipe gate drift.** `nuke_ratio`, `pool_age_sec`, `vol_1h` appear in
recipe schema/UI/backtest but not in `RecipesEvaluator.evaluateOneRecipe`
(src/services/RecipesEvaluator.ts — only entry_delay/liq/holders/top10/creator
are gated). Wire the missing gates compile → evaluator → backtest with
bun:test fixtures, or hide the ingredients from the UI. One direction or the
other; no half-dead promise.

**37b — rules decision.** `src/execution/rule-engine.ts` has `evaluateRules()`
and recipe schema carries `rules`, but PositionManager never calls it. Either
wire per-position rule exits into `PositionManagerService` (the ONE exit
engine — rules run inside it, not as a second engine) or remove `rules` from
schema + editor UI. Decide by checking tape/backtest evidence for rule-shaped
setups; record the decision + measurement in the ledger as a deviation-free
deliverable.

**38a — strategy attribution.** Every BUY must persist `strategy_id`
(positions column exists, `executeBuy` accepts it — audit all call sites for
undefined), backtest groups results by strategy, tape ticks gain a strategy
field WITHOUT touching locked schema v1 (additive column or sidecar, never
UPDATE tick rows).

**38b — kill the fallback (locked decision, see Decisions).** In
`MigrationEdgeWatcher.maybeBuy`, when no recipe matches/enabled → log
`reason=no_strategy` and DEFER; delete `tradeSize = 0.75` + `MIN_LIQUIDITY`/
`MAX_LIQUIDITY` consts. Add `strategies.auto_start INTEGER DEFAULT 0` via the
migration pattern already in recipes/db.ts; boot starts only auto_start=1
recipes; web UI gets the toggle + an "import mig-edge-v1" seed JSON mirroring
the deleted consts (liq 25k–100k, size 0.75) shipped in repo, NOT auto-inserted.
Fixture-based tests (temp db), never the operator .eliza db.

**39a — web-only audit.** Enumerate env-only runtime knobs (grep env getters in
utils/env.ts + ConfigService; known: POSITION_CHECK_INTERVAL_MS, SLIPPAGE_BPS,
MAX_DAILY_LOSS_SOL, KILL_SWITCH…). Per knob: UI-control now / stays env (state
why in ledger). Deliverable is a decision table in STATUS.md + the moved knobs
implemented in 39b.

**39b — close the gaps.** Implement 39a's UI knobs in web/app.ts + index.html;
show active strategy + DEFER reason (from tape/journal) on the dashboard;
rename /swarm/* vocabulary per open thread.

## NEXT-PROMPT — 36b-2 (operative; regenerate at close)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md + docs/DEV-PROCESS.md first. HEAD should be the 36b-1 commit;
bun test = 143/2 (both stale assertions). Live daemons run against the checkout.

TASK: make `bun test` 145/0 and clean the tree.
1. test/ingest-sources.test.ts "default flags match expected matrix" fails at
   line 47 (INGEST_BIRDEYE_TRENDING expected true, got false) because the
   operator .env leaks in via dotenv at src/utils/env.ts:3. Check how `env` is
   bound in utils/env.ts (live process.env reference vs snapshot); if live,
   delete the seven matrix keys from process.env inside the test (restore in a
   finally). If snapshot, move the assertion to the source-registry `defaults`
   maps instead. Never edit the operator .env; never flip shipped defaults.
2. src/services/trade-book.test.ts:154 — update expectation to the current
   header format (pnl/net split). Fix the test, not formatBook.
3. git rm --cached swarm.log.1 tape.log.1 vector.tar.gz fuzzystrmatch.tar.gz
   (*.log.* + *.tar.gz already in .gitignore; leave the working files on disk).
4. Verify: bun test = 145 pass / 0 fail; git status shows no *.log*/tar.gz.
5. Close STATUS.md: tick 36b-2, set last-green commit + 145/0, write the real
   36a NEXT-PROMPT (the drafts are starting points only), commit:
   "phase-36b: green suites + untrack log blobs"
   Then push and tell the user to restart the daemons when convenient.
```

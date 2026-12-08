# STATUS — eliza-sol-agent ledger

The ONLY file that says what to do next. Chats and memories are caches; if this
file disagrees with them, this file wins. If it disagrees with code+tests, code
wins — fix the ledger in the same commit.

Process contract: `docs/DEV-PROCESS.md`. Design docs: `PROJECT_SPEC.MD`,
`RECORDER_SCHEMA.md`.

## Last verified green

- commit: the **36b-2 close commit is HEAD** at next open (`git rev-parse
  HEAD` to confirm); last published green before it: `17aeef8` (phase-36b-1).
  Suite state above was measured on the 36b-2 tree before commit.
- `bun test`: **145 pass / 0 fail** (306 expects, 20 files). The two former red
  tests were fixed at 36b-2, not suppressed:
  - `default flags match expected matrix` now asserts DECLARED defaults via
    `EnvSchema.parse({})` (`EnvSchema` newly exported from `src/utils/env.ts`);
    the operator `.env` can no longer leak in (`env` is a post-dotenv snapshot,
    `env.ts:35`, so clearing `process.env` inside the test would not have worked).
  - trade-book header expectation updated to the pnl/net split
    (`pnl=-0.03` + `net=-0.03 SOL` + `wr=60%`), matching
    `TradeBookService.ts:158`. Test fixed, not formatBook.
- boot smoke: still not scripted; manual smoke = `curl localhost:3000/health`
  against the live desk (36b-2 touched no boot path: tests, env.ts export,
  git index only — running daemons unaffected).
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
- [x] 36b-2: both stale tests green (145/0, measured); 4 blobs untracked via
  `git rm --cached` (swarm.log.1, tape.log.1, vector.tar.gz, fuzzystrmatch.tar.gz —
  working files left on disk, already gitignored)
- [ ] **NEXT — 36a**: Eliza detach (operative prompt below; NOTE: it has a
  measured blocker, see step 1)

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
- **36a blocker (measured 36b-2)**: `src/evaluators/GammaConsensusEvaluator.ts:4`
  imports `WAR_ROOM_ID` from `src/utils/warRoom.ts`, and `src/index.ts:7` imports
  `evaluateGammaConsensus` — deleting `warRoom.ts` as drafted boot-breaks the
  live desk. Decide in 36a: delete the evaluator from `index.ts` too (if dead),
  or keep `warRoom.ts` / inline the const. The old "verified: only string
  coincidences" claim in the 36a draft is false as of this close.
- Ledger tense fix: web surface is `src/web/` (app served by desk :3000), NOT a
  root `web/` — threads below say `web/app.ts`; paths mean `src/web/app.ts`.
- `web/app.ts` `/strategies` list open-codes a `better-sqlite3` connection instead of using `recipes/db.ts` helpers (~L211).
- `web/app.ts` `/swarm/*` routes (L536–570) still speak retired committee vocabulary; rename/remove in 39a.
- `RecipesEvaluator.restartMatching()` matching-flag dance is effectively a no-op; simplify with 37a.
- `CandidateFacts` uses `[key: string]: any`; tighten types when 37a adds gates.
- `PROJECT_SPEC.MD` L18 ("no recipe match means no buy") will need a tense fix when 38b lands.
- `.env` has both `DRY_RUN` and `DRY_RUN_MODE` (fail-closed alias exists in ConfigService; leave alone unless 39a says otherwise).

## Deviations from plan

- 36b-2: ledger said the ingest-flag fix was "clear the matrix keys"; measurement
  showed `env` is a parse-time SNAPSHOT (`env.ts:35`), so the ledger's own
  if-snapshot branch applied instead — assertion moved to `EnvSchema.parse({})`.
  One new export (`EnvSchema`) shipped in `src/utils/env.ts` to enable it.
- 36b-2: 36a draft's import-verification found stale (see open threads); 36a
  NEXT-PROMPT regenerated to account for it rather than silently re-drafting.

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

## NEXT-PROMPT — 36a (operative; regenerate at close)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md + docs/DEV-PROCESS.md first. HEAD = the 36b-2 commit; bun test =
145/0 (306 expects, 20 files). Live daemons on this checkout: `bun --watch
src/index.ts` (:3000) + `src/tape/index.ts`. ElizaOS is retired (2025-09
committee spec); PROJECT_SPEC.MD documents it as not the boot path.

TASK: delete dead Eliza surface and prove nothing live depended on it.
1. RE-MEASURE importers before deleting (the old "only string coincidences"
   claim is FALSE — measured 36b-2):
   grep -rn "utils/warRoom|utils/dex|plugins/|characters|eliza.json|GammaConsensus"
   src --include=*.ts
   Known live edge: src/index.ts:7 imports evaluateGammaConsensus from
   src/evaluators/GammaConsensusEvaluator.ts, which imports WAR_ROOM_ID from
   src/utils/warRoom.ts (line 4). Decide with evidence: read src/index.ts to
   see whether the Gamma-consensus call is actually on the boot path (ElizaOS
   retired => committee consensus likely vestigial). If vestigial, delete the
   evaluator + its index.ts wiring in the same commit; if live, keep warRoom.ts
   (or inline the SHARED_ROOM const) and record why. utils/dex.ts: verify
   importers separately — do not trust prior claims.
2. git rm src/utils/dex.ts (conditional on step 1) && git rm -r src/plugins
   characters && git rm eliza.json (keep .agents/skills/elizaos — that is agent
   tooling, not runtime).
3. package.json: drop the 8 @elizaos/* deps + @elizaos/cli devDep + all
   --external:@elizaos/* from the build script (deps at package.json L26-32,
   devDep L44, externals L9).
4. bun install (lockfile update), bun test = 145/0, then BOOT SMOKE is
   mandatory (boot path touched): bun --watch runs against the checkout, so
   either let the watcher pick up the change and tail its log clean, or have
   the user restart; then curl localhost:3000/health => ok:true. Never push
   mid-red. Secrets never in diffs (deleting eliza.json/characters: check they
   hold no tokens before committing; if they do, note it, still fine — they're
   being removed).
5. Close ledger; commit "phase-36a: detach ElizaOS from dead modules and deps";
   push; tell the user to restart daemons (node_modules changed).
```

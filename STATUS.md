# STATUS — eliza-sol-agent ledger

The ONLY file that says what to do next. Chats and memories are caches; if this
file disagrees with them, this file wins. If it disagrees with code+tests, code
wins — fix the ledger in the same commit.

Process contract: `docs/DEV-PROCESS.md`. Design docs: `PROJECT_SPEC.MD`,
`RECORDER_SCHEMA.md`.

## Last verified green

- commit: the **36a close commit is HEAD** at next open (`git rev-parse HEAD`
  to confirm); last green before it: `5c5050d` (phase-36b-2).
- `bun test`: **145 pass / 0 fail** (306 expects, 20 files) — unchanged at 36a
  (pure deletions + index wiring removal; no test referenced the removed surface).
- boot smoke (36a, mandatory — boot path touched): live desk is `bun --watch
  src/index.ts` (PID 7, dry-run, DRY_RUN+DRY_RUN_MODE both true). The watcher
  reloaded the post-36a tree on its own: clean boot log, zero gamma lines,
  no errors, `curl localhost:3000/health` => `{"ok":true}`. `bun run build`
  also succeeds post-externals-strip (1.64 MB bundle).
- CAUTION: live daemons (desk + tape, running since 2026-11-30) run against this
  checkout. Never push a red boot. Restart daemons after boot-path phases —
  36a removed 8 packages from node_modules; **restart the desk + tape** so the
  process image matches the pruned tree (watcher reload is not a full restart).
  Also restart picks up the RECIPES_ENABLED fix (see Open threads).

## Decisions (locked — do not reopen)

- **Gamma LLM consensus retired (2026-12-08, user):** the committee/consensus
  buy path (`evaluateGammaConsensus`, `synthesizeCommitteeSignals`) is deleted.
  **Only recipe-driven strategies may buy.** Alpha/Beta LLM evaluators stay
  (they label watchlist candidates); gamma-as-buy-decider does not. The
  social-presence/LLM-war-room framing was an experiment and is dropped.
  `postWarRoomMessage` (Telegram telemetry, zero Eliza deps, used by Alpha +
  Beta) is NOT part of this and stays.

- **Fallback death (2026-12-08, user):** the nameless hardcoded path in
  `MigrationEdgeWatcher` (`tradeSize = 0.75`, `MIN_LIQUIDITY`/`MAX_LIQUIDITY`
  consts, used when no recipe enabled) is pre-recipe-engine legacy. It becomes a
  real named strategy `mig-edge-v1` in `recipes.db`. It is **not** auto-enabled
  on restart. Auto-start is a per-strategy option (`strategies.auto_start`);
  if none auto-start, the desk boots **dark** (fail-closed). Never magic-trade.
- `recipes.db` is gitignored → fresh db = zero strategies = dark desk. By design.
- Existing invariants stand: code owns money, one executor, one exit engine
  (`PositionManagerService`), tape append-only, ElizaOS off the hot path.

## Current phase: 37a — recipe gate drift

- [x] STATUS.md ledger exists (36b-1)
- [x] docs/DEV-PROCESS.md contract committed
- [x] plan table with reserved namespace 36–39 + draft NEXT-PROMPTs
- [x] 36b-2: both stale tests green (145/0, measured); 4 blobs untracked via
  `git rm --cached`
- [x] **36a**: Eliza detach complete — deleted `src/utils/dex.ts`,
  `src/utils/warRoom.ts`, `src/plugins/*`, `characters/`, `eliza.json`, AND
  `src/evaluators/GammaConsensusEvaluator.ts` + its two `index.ts` call sites
  (gamma LLM-consensus loop retired by user direction, see Decisions).
  8 `@elizaos/*` deps + `@elizaos/cli` devDep + build externals stripped;
  lockfile pruned (16 installed / 8 removed). 145/0 green, boot smoke clean.
- [ ] **NEXT — 37a**: recipe gate drift (operative prompt below)

## Plan (goals stable; work-prompts volatile — regenerate at each close)

| ID | Deliverable | What it proves |
|----|-------------|----------------|
| 36a | Eliza detach (done): dead surface + GammaConsensusEvaluator + 9 `@elizaos/*` deps removed | Runtime story is one file: Bun, no Eliza |
| 36b | Loop artifacts (done 36b-1) + green tests + `git rm --cached` the 4 tracked junk blobs (36b-2) | Loop runs cold on a fresh chat |
| 37a | Recipe-gate drift closed: `nuke_ratio`, `pool_age_sec`, `vol_1h` real through compile → evaluator → backtest, or hidden from UI | UI promises = compiler enforces |
| 37b | `rules` decision: wire `src/execution/rule-engine.ts` `evaluateRules()` into PositionManager exits, or cut the field from schema/UI | No half-dead contract in the editor |
| 38a | Strategy attribution: every BUY persists `strategy_id`; backtest + tape join by strategy | Evidence layer attributes PnL per strategy |
| 38b | Kill fallback per locked decision; `auto_start` column + UI toggle; `mig-edge-v1` migration script | Web UI is the desk's brain; dark ≠ default |
| 39a | Web-only audit: enumerate env-only knobs (`POSITION_CHECK_INTERVAL_MS`, slippage, daily-loss…), decide config-vs-UI each | Nothing important needs .env edit + restart |
| 39b | Close gaps: UI shows active strategy + reason for every DEFER; live matching state first-class | Full control + observability from :3000 |

## Open threads (parking lot — discoveries, NOT scope)

- Two test dirs coexist after 35an: `test/` and `tests/` (recipes tests in `tests/`). Fold into one when convenient.
- **RECIPES_ENABLED mismatch (found 36a):** the live desk process (PID 7)
  carries `RECIPES_ENABLED=0` in its environment; `.env` has `=1` but
  `dotenv.config()` does NOT overwrite already-set vars, so the desk boots with
  **recipe matching disabled** — i.e. with gamma now deleted, the live desk is
  DARK (no buy path at all). Fix = restart desk without the stale var (or with
  `RECIPES_ENABLED=1`). Pairs with 38b auto_start; confirm intent at restart.
- Watchlist rows can sit in `GAMMA_EVALUATING` forever (only gamma moved them
  out; `getTokensForGammaConsensus()` in WatchlistService.ts:462 is now
  uncalled). Check live db for stranded rows + status handling in 37a/38b if
  the queue matters, or prune the dead method.
- `characters/*` files (deleted 36a) had carried `SOLANA_RPC_URL`/
  `SOLANA_PUBLIC_KEY` for the retired Eliza Solana plugin. Runtime RPC comes
  from `SOLANA_RPC_URL`/`RPC_URL` env (`env.ts:196`, interlock) — unaffected.
- Ledger tense fix: web surface is `src/web/` (app served by desk :3000), NOT a
  root `web/` — threads below say `web/app.ts`; paths mean `src/web/app.ts`.
- `web/app.ts` `/strategies` list open-codes a `better-sqlite3` connection instead of using `recipes/db.ts` helpers (~L211).
- `web/app.ts` `/swarm/*` routes (L536–570) still speak retired committee vocabulary; rename/remove in 39a. The startup/shutdown Telegram banners in `index.ts` still say "AI Committee War Room ... Agents: Alpha, Beta, Gamma" — vocabulary-only fix rides 39a.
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
- 36a: scope grew by user direction mid-phase — GammaConsensusEvaluator +
  `index.ts` gamma wiring deleted alongside the Eliza surface (was the 36a
  open-thread decision; resolved toward delete: the loop was live but the user
  retired the approach). `warRoom.ts` deleted (Eliza-typed); `WarRoomService.ts`
  kept (pure Telegram telemetry, live for Alpha/Beta). `bun run build` added to
  the smoke set since build externals changed.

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

## NEXT-PROMPT — 37a (operative; regenerate at close)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md + docs/DEV-PROCESS.md first. HEAD = the 36a close commit; bun
test = 145/0 (306 expects, 20 files). ElizaOS + Gamma LLM consensus are
DELETED (see Decisions): recipe strategies are the only intended buy path. Live
desk = bun --watch src/index.ts (:3000, DRY_RUN). WARNING: the desk process
carries RECIPES_ENABLED=0 in its env (overrides .env=1 via dotenv semantics),
so live recipe matching is currently OFF — ask the user before restarting with
it enabled; do not flip live behavior unasked.

TASK: close recipe-gate drift — `nuke_ratio`, `pool_age_sec`, `vol_1h` appear
in the recipe schema/UI/backtest but NOT in
src/services/RecipesEvaluator.evaluateOneRecipe (only entry_delay/liq/holders/
top10/creator are gated). Wire the missing gates compile -> evaluator ->
backtest, OR hide the ingredients from the UI. One direction or the other; no
half-dead promise.
1. Measure first: grep the recipe schema/compiler (src/recipes/), the evaluator,
   the backtest, and the web UI editor for the three gate names; confirm exact
   asymmetry before choosing a direction. CandidateFacts `[key: string]: any`
   (open thread) will bite when typing the new gates — tighten minimally.
2. Preferred direction: wire the gates (schema already promises them; UI edit
   cost is sunk). Each gate needs: real data source in the evaluator (where do
   nuke_ratio/pool_age_sec/vol_1h come from at match time? tape? DexScreener
   payload? birdeye?), compiler pass-through, backtest replay parity, and a
   bun:test fixture per gate (temp db / stub facts, never the operator db).
   If a data source does not exist at match time, that specific gate gets
   HIDDEN from UI+schema instead — record per-gate decisions in the ledger.
3. Keep RecipesEvaluator.restartMatching() simplification (open thread) in
   scope only if the matching-flag dance actually touched by the wiring; else
   leave.
4. bun test green (145 baseline + new), boot smoke (watcher reload clean +
   /health ok). Never push mid-red.
5. Close ledger (checkbox, deviations, open threads, last-green sha + counts,
   new NEXT-PROMPT); commit "phase-37a: ..."; push; stop.
```

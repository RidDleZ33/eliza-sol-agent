# STATUS — eliza-sol-agent ledger

The ONLY file that says what to do next. Chats and memories are caches; if this
file disagrees with them, this file wins. If it disagrees with code+tests, code
wins — fix the ledger in the same commit.

Process contract: `docs/DEV-PROCESS.md`. Design docs: `PROJECT_SPEC.MD`,
`RECORDER_SCHEMA.md`.

## Last verified green

- commit: the **37a-1 close commit is HEAD** at next open (`git rev-parse HEAD`
  to confirm); 37a-1 is ledger-only (read-only scout: gate-data census +
  per-gate decision table). No code changed.
- `bun test`: **145 pass / 0 fail** (306 expects, 20 files) — re-measured live
  at 37a-1; matches the 36a/36c/37a-0 counts.
- boot smoke unchanged since 36c (live-verified then): `Scheduling Gamma
  evaluator (every 30s)`, loop ticks (`[GAMMA] ... queue candidates=0`),
  `/health` => `{"ok":true}`. `bun run build` succeeds (1.64 MB bundle).
- CAUTION: live daemons (desk + tape, running since 2026-11-30) run against this
  checkout. Never push a red boot. Restart daemons after boot-path phases —
  also restart picks up the RECIPES_ENABLED fix (see Open threads).

## Decisions (locked — do not reopen)

- **Single arbiter: gamma signs every buy (2026-12-08, user):** ALL buys route
  through Gamma. A recipe is the **policy input** (gates, alpha on/off, beta
  on/off, conviction weights, buy threshold, size, exits); gamma is the **sole
  entry arbiter** (vetoes + weighted conviction + PA timing + risk caps). The
  watcher-direct recipe buy in `MigrationEdgeWatcher.maybeBuy` (36c-era Path B)
  is **retired** in 40a — watchers feed candidates into a plan, they do not buy.
  Rationale (measured 2026-12-08): today there are two buy paths that never
  talk — Path A committee (alpha→beta→gamma, buys with `strategy_id:
  undefined`) and Path B recipe-direct (watcher → `evaluateCandidate` →
  `executeBuy`, no beta, no gamma). Unification buys: deterministic replay
  (post-37c the whole entry path is pure functions over tape facts), per-
  strategy attribution, one decision-tape surface, shared risk budget.
- **Target pipeline order (2026-12-08):** per candidate —
  (1) fact gates (instant, numeric, from source payload/tape),
  (2) beta contract forensics (default-on, see next decision),
  (3) alpha social/narrative scorer (only if the recipe includes it;
  deterministic post-37c),
  (4) gamma arbiter: hard vetoes + weighted conviction (per-recipe weights,
  **renormalized over present scorers** — never `?? 0.5` phantom defaults) +
  PA gates + risk caps → BUY(size = recipe size ∩ risk caps, `strategy_id`)
  / DEFER / PRUNE. The state machine entry (`PENDING_ALPHA`) becomes
  plan-driven (`PENDING_EVAL`, beta-first) in 40a.
- **Beta security: editable gate, defaults ON (2026-12-08, user):** the recipe
  editor shows a beta toggle; on by default; author may disable it (honeypot
  risk accepted knowingly). When ON, beta's hard vetoes (mint/freeze active,
  liquidity unknown/thin) are absolute. Its env knobs (MIN_LIQUIDITY_USD) stay
  env until 39a's config audit says otherwise.
- **Alpha is an optional ingredient (2026-12-08, user):** a recipe may include
  or omit alpha. Safe only after 37c (deterministic scorer). Measured coupling
  today: alpha's only money-consumer is gamma's 0.45 conviction weight + the
  organicity<0.35 veto — when alpha is absent gamma must renormalize weights
  and skip the organicity veto (the veto belongs to the alpha ingredient, not
  to gamma).
- **Committee consensus is the core buy path (2026-12-08, user correction —
  supersedes the 36a misread):** Alpha, Beta, and Gamma all have a part.
  Gamma-as-buyer (`evaluateGammaConsensus` / `synthesizeCommitteeSignals`,
  deterministic: hard vetoes + conviction `0.45·(alphaScore·alphaConf) +
  0.55·(betaScore·betaConf)` + PA gates) is **live and mandatory** — restored
  at 36c after being deleted in error at 36a. The single-arbiter decision above
  keeps gamma mandatory and makes recipes configure it.
- **What may die is the LLM social-viability call, not gamma.** Confirmed
  measurement: GammaConsensusEvaluator contains ZERO LLM/prompt/model refs
  (pure deterministic). The LLM calls live in (1) Alpha's narrative/organicity
  scoring (`alphaEvaluateNarrative` → `llmComplete`, Qwen2.5:3b) — user says
  this experiment "can go away", replacement scorer TBD (see 37c open thread);
  (2) `web/ai.ts` assistant (stays); (3) Eliza war-room boot intros
  (`warRoom.ts` `generateText`) — already gone with the detach, stays gone.
  `postWarRoomMessage` (Telegram telemetry, zero Eliza deps) stays.
- **Alpha scorer: deterministic heuristic approved (2026-12-08, user):**
  replace `alphaEvaluateNarrative`'s `llmComplete` call with a scored
  heuristic over the SAME SocialTelemetry, emitting the identical verdict
  shape gamma consumes. Scope boundary the user drew: recipes do NOT need
  alpha — measured true (`RecipesEvaluator.ts` has zero alpha/organicity/
  narrative refs; gates on liq_usd/holders/top10_rate/creator_status only),
  and no web UI surface reads alpha fields either — alpha's ONLY consumer is
  gamma's conviction formula + organicity veto. Social/organicity become
  opt-in *recipe ingredients* in 40a; absent = not checked (the `v == null`
  pattern).
- **Committee ordering is unchanged by the heuristic:** Alpha still runs on
  its tick and feeds watchlist rows; only the scorer inside
  `alphaEvaluateNarrative` is swapped. `LlmClient.ts` stays (web/ai.ts
  assistant imports it); `web/ai.ts` itself is NOT in the removal scope.

- **Fallback death (2026-12-08, user):** the nameless hardcoded path in
  `MigrationEdgeWatcher` (`tradeSize = 0.75`, `MIN_LIQUIDITY`/`MAX_LIQUIDITY`
  consts, used when no recipe enabled) is pre-recipe-engine legacy. It becomes a
  real named strategy `mig-edge-v1` in `recipes.db`. It is **not** auto-enabled
  on restart. Auto-start is a per-strategy option (`strategies.auto_start`);
  if none auto-start, the desk boots **dark** (fail-closed). Never magic-trade.
- `recipes.db` is gitignored → fresh db = zero strategies = dark desk. By design.
- Existing invariants stand: code owns money, one executor, one exit engine
  (`PositionManagerService`), tape append-only, ElizaOS off the hot path.

## Current phase: 37a-2 — generic gate map + per-gate wiring (code)

- [x] STATUS.md ledger exists (36b-1)
- [x] docs/DEV-PROCESS.md contract committed
- [x] plan table with reserved namespace 36–39 + draft NEXT-PROMPTs
- [x] 36b-2: both stale tests green (145/0, measured); 4 blobs untracked via
  `git rm --cached`
- [x] **36a**: Eliza detach complete — deleted `src/utils/dex.ts`,
  `src/utils/warRoom.ts`, `src/plugins/*`, `characters/`, `eliza.json`;
  8 `@elizaos/*` deps + `@elizaos/cli` devDep + build externals stripped;
  lockfile pruned (16 installed / 8 removed). 36a ALSO deleted
  `GammaConsensusEvaluator.ts` — that part was a misread, reverted at 36c.
- [x] **36c**: gamma buyer restored — evaluator back (`git checkout HEAD~1`),
  `WAR_ROOM_ID` inlined (no Eliza-typed `warRoom.ts` return), both `index.ts`
  call sites rewired. Live desk re-verified ticking gamma. 145/0, /health ok.
- [x] **37a-0 (architect)**: single-arbiter + beta-toggle + alpha-ingredient
  decisions locked (see Decisions); plan restructured; scout measurement
  recorded (see 37a-0 measurements below).
- [x] **37a-1**: migration-grid scout (read-only) — gate-data census + per-gate
  decision table recorded below ("37a-1 data census"). Verdicts: pool_age_sec
  **WIRE-LIVE**; nuke_ratio + vol_1h **TAPE-ONLY-GATE**.
- [ ] **NEXT — 37a-2**: generic gate map in compile.ts (every `gates[]` entry →
  checkable predicate, NOT more switch cases); wire pool_age_sec live; nuke/vol
  tape-only (`gate_unavailable:<field>` + v==null skip); backtest parity per
  gate; ingredients.ts + web/ai.ts description fixes; tighten CandidateFacts.
  Operative prompt at bottom.

## 37a-0 measurements (architect scout, 2026-12-08)

- **Two buy paths, measured:** Path A (watchlist state machine):
  `addDiscoveredToken` → `PENDING_ALPHA` → Alpha tick → `ALPHA_PASSED` →
  Beta tick (queue = `status='ALPHA_PASSED'` only, `WatchlistService.ts:452`)
  → `BETA_PASSED` → Gamma tick (queue requires BOTH `alpha_decision IS NOT
  NULL AND beta_decision IS NOT NULL`, `WatchlistService.ts:462`) → BUY ≥ 0.72
  → `executeBuy(..., strategyId = undefined)`. Path B (recipe): mig_edge watcher
  `maybeBuy` → `recipesEvaluator.evaluateCandidate` → first passing recipe →
  `executeBuy(size_sol, "mig_edge", strategyId)` — **no beta, no alpha, no
  gamma**. Mint/freeze authority is never checked on Path B.
- **Recipe engine surface:** `src/recipes/schema.ts` (36 lines, zod v1:
  sources/gates/exits/rules/entry_delay/size), `compile.ts` (98 lines:
  `applyGate` switch handles ONLY liq_usd/holders/top10/creator_close;
  `default:` silently drops everything else), `ingredients.ts` (54 lines: the
  UI catalog — advertises `nuke_ratio`/`pool_age_sec`/`vol_1h` the compiler
  drops), `db.ts` (loadEnabledRecipes). Evaluator
  (`src/services/RecipesEvaluator.ts`, 137 lines): `evaluateOneRecipe` checks
  entry_delay/liq_min/liq_max/holders_min/top10_required/creator_required and
  NOTHING else. UI: `GET /ingredients` (`web/app.ts:810`) feeds
  `index.html:834+` gate-row pickers straight from INGREDIENTS — users can
  author gates that silently pass.
- **Dead-gate data census (the 37a-1 questions):** the tape DOES record these:
  `nuke_ratio` REAL column in the `migrations` table (`tape/schema.ts:191`,
  added by migration list at :222; populated by the tape dexscreener poller
  `tape/pollers/dexscreener.ts:385` from GMGN nuke data, `top_holder_sol/
  pool_sol` at :539); `vol_1h_usd` REAL in ticks (`tape/schema.ts:52`;
  normalized from dexscreener `volume.h1` in `tape/normalize.ts:89`);
  `pool_created_at_ms` in ticks → `pool_age_sec` derivable. The LIVE recipe
  path has none of it in `CandidateFacts` (watcher builds facts from the GMGN
  trenches payload: liq/holders/top10/creator only, `MigrationEdgeWatcher.ts:
  181–201`; `maybeBuy` even forwards `nuke_ratio: facts.nuke_ratio` which is
  always undefined, :408). Open question 37a-1 answers: (a) can the watcher
  read the day-file tape row at match time (desk→tape cross-process read —
  `tape/paths.ts` exists), (b) does the GMGN trenches payload itself carry
  nuke/age/vol fields we're just not mapping, (c) backtest parity: today
  `backtest.ts` gates on liq only (:284–289), ticks carry vol_1h_usd +
  pair_created_at_ms, but nuke_ratio lives on `migrations` rows, not ticks —
  replay parity needs a join.
- **Exits already per-strategy:** `PositionManagerService` reads
  `position.strategy_id` → `recipe.compiled.exits` (tp/stop/trail/clock/stall/
  pool_drop) with env fallback (`PositionManagerService.ts:95–280`). The
  strategy→exit linkage is the strongest existing piece of the target design;
  40a needs nothing new on the exit side, only real `strategy_id` on every buy
  (38a).

## 37a-1 data census (scout, 2026-12-08; read-only, zero src/ edits)

Method: read-only `bun:sqlite` opens of `tape-2026-12-07.sqlite` (578
migrations) + live `tape-2026-12-08.sqlite` (157 @ 06:14, WAL safe readonly),
`raw_json` key census (n=657–660 payload rows), `tape.log` marker scan, live
desk code read. Scripts run from /tmp; nothing written to the repo except this
ledger.

- **GMGN trenches payload census (migrations.raw_json, 123 keys, n=660):**
  carries **no `nuke_ratio`** (0/660) — tape-derived by design. Carries no
  1h-window volume (only `volume_24h` 100%, `new_wallet_volume`,
  `buys_24h`/`sells_24h`). **Does carry, present-rate:** `created_timestamp`
  100% (token) · `pool_address` 100% · `renounced_mint` 89.5% ·
  `renounced_freeze_account` 89.5% · `rug_ratio` 100% · `complete_cost_time`
  89.4% · `sniper_count` 1.2% (mostly absent) — and the already-mapped seven.
  The watcher discards ALL of it except address/symbol/liquidity/holder_count/
  top_10_holder_rate/creator_token_status/complete_timestamp.
- **Q1b cross-process read:** desk→tape day-file readonly is cheap and safe —
  2 day files, 549 migrations rows with nuke+raw_json, **13 ms** wall; the
  live file opens readonly despite its WAL (+shm/+wal present).
- **Q3 FRESHNESS (the binding constraint):** migration row lands
  `observed_at_ms − complete_timestamp` = **2–21 s, median ~10 s** (tape poll
  20s, desk poll 60s). But `nuke_ratio` is NOT at insert — it is a deferred
  RPC `UPDATE` (`getTokenLargestAccounts` → top_holder_sol/pool_sol), due at
  **clock+5min**, **ONE snapshot per poll**, RPC-gated (60s backoff). Measured
  null-rates: yday recent-500 **93.6% null**; live today 31.8% null of which
  **98.0% are >6 min old** (missed the 5-min due window, requeued oldest-
  first); first pumpswap tick (carrier of vol_1h/age) arrives median **+52 s**
  after migration clock, 81.9% within 5 min, **18.1% never within-file**
  (`reason=no_tick` 395,074 log hits + `no_pool_sol` 251,251; only **527**
  fills EVER in tape.log, 205 filled mints across both day files).
- **Gate moment ≠ t=0:** recipe `entry_delay_sec` (default 300s, enforced in
  `RecipesEvaluator` via `source_clock_ms`) puts the effective live gate at
  clock+5min — exactly when nuke is merely DUE, not present. pool_age/vol
  measured there = the same moment backtest scores them = **parity**.
- **Q2 REPLAY:** join is free — `collectRecentClocks` (backtest.ts:56) already
  reads migrations per file; adding `nuke_ratio` to that SELECT costs ~0 (13ms
  incl). Ticks already carry `vol_1h_usd` + `pair_created_at_ms` (null-rate
  28.1%/41.0% across all ticks — first pumpswap tick only 7.3% vol-null,
  0.0% age-null). No second file scan needed.
- **Predictive-value spot-check (nuke, n=205 filled, 60m outcome from
  clock+5m first tick):** tp30-first 21.8% (nuke<0.3) / 31.5% (0.3–1) /
  **59.4% (≥1)**; rug50-first 19.3/31.5/15.6%. On this biased slice (fills =
  tick+RPC survivors) high nuke does NOT predict rugs — the ingredient's
  advertised meaning ("max supply in single wallet" = rug risk) is unproven
  on current data. Not re-litigating in 37a-2; recorded for the 40b sweep.

### 37a-1 decision table (37a-2 consumes, never re-litigates)

| field | live source at gate | live null at gate | tape lag at match | replay parity path | verdict |
|---|---|---|---|---|---|
| pool_age_sec | GMGN payload `created_timestamp` (100%) → `now − created_timestamp` at match; cross-check tape `pair_created_at_ms` (0% null) | ~0% at gate | 10s (row) | `entry.observed_at_ms − tick pair_created_at_ms` (already loaded) | **WIRE-LIVE** |
| vol_1h | desk polls dexscreener; first pumpswap tick median +52s, **18.1% no tick at all**; gate (delay≥300s) mostly has it | 7.3% on first tick; higher at t=0 | 20s (tick cadence) | ticks carry vol_1h_usd (gate at same delay = parity) | **TAPE-ONLY-GATE** |
| nuke_ratio | payload: absent; tape deferred UPDATE due clock+5min, 1/poll, RPC-gated | **≥93% null** at gate; 98% of open nulls >6min (queue-starved, 527 fills ever) | ≥5 min + queue starvation | `migrations.nuke_ratio` join free (add to collectRecentClocks SELECT) | **TAPE-ONLY-GATE** |

TAPE-ONLY semantics (the sanctioned third option): gate compiles and backtest
honors it; live evaluator logs `gate_unavailable:<field>` once per candidate
and treats the value absent per the `v == null` pattern (absent = not
checked). HIDE is reserved for fields with no credible path — none qualify.
WIRE-LIVE pool_age: watcher adds `pool_age_sec` (and `pool_created_at_ms`) to
facts from `item.created_timestamp`; evaluator predicate `now −
created_timestamp`; backtest computes from tick `pair_created_at_ms` at the
same delay — both measure pool age at the same clock+delay moment.

## Plan (goals stable; work-prompts volatile — regenerate at each close)

| ID | Deliverable | What it proves |
|----|-------------|----------------|
| 36a | Eliza detach (done; 36c reverted the gamma collateral): dead surface + 9 `@elizaos/*` deps removed | Runtime story is one file: Bun, no Eliza |
| 36b | Loop artifacts (done 36b-1) + green tests + `git rm --cached` the 4 tracked junk blobs (36b-2) | Loop runs cold on a fresh chat |
| 37a-0 | (done) architecture scout + single-arbiter/beta/alpha decisions locked | Plan matches code reality |
| 37a-1 | (done) Migration-grid scout (read-only): census + decision table above — pool_age_sec WIRE-LIVE, nuke_ratio + vol_1h TAPE-ONLY-GATE | Wire-vs-hide decided by measurement, per gate |
| 37a-2 | Gate drift closed: compile every `gates[]` entry to a checkable predicate over `CandidateFacts` (generic gate map, NOT three more switch cases); wire wired gates evaluator → backtest parity; hidden gates removed from UI+ingredients+ai.ts prompt | UI promises = compiler enforces; the generic gate map IS the ingredient mechanism |
| 37b | `rules` decision: wire `src/execution/rule-engine.ts` `evaluateRules()` into PositionManager exits, or cut the field from schema/UI | No half-dead contract in the editor |
| 37c | Alpha heuristic scorer replaces the LLM social-viability call (user-approved shape, see Decisions) | Buy path runs with zero LLM in the hot loop |
| 38a | Strategy attribution: every BUY persists `strategy_id` (gamma buys carry the recipe that configured them, never `undefined`); backtest + tape join by strategy | Evidence layer attributes PnL per strategy |
| 38b | Kill fallback per locked decision; `auto_start` column + UI toggle; `mig-edge-v1` migration script | Web UI is the desk's brain; dark ≠ default |
| 39a | Web-only audit: enumerate env-only knobs (`POSITION_CHECK_INTERVAL_MS`, slippage, daily-loss…), decide config-vs-UI each | Nothing important needs .env edit + restart |
| 39b | Close gaps: UI shows active strategy + reason for every DEFER; live matching state first-class | Full control + observability from :3000 |
| 40a | **Unify behind gamma** (locked decision above): `EvaluationPlan` in compiler (fact gates, beta toggle default-on, alpha ingredient on/off, conviction weights, buy_threshold, size, exits); plan-driven pipeline replaces `PENDING_ALPHA`-first state machine (`PENDING_EVAL`, beta-first, alpha conditional, gamma sole arbiter with renormalized weights); `mig_edge` watcher stops buying — feeds candidates; per-recipe weights/threshold consumed | One entry door; recipe = policy, gamma = signature |
| 40b | Follow-through: conviction-weight + threshold param sweep wired into backtest over the now-replayable path; UI editor exposes alpha/beta toggles + weights (retire `/swarm/*` vocabulary) | Tunable per-recipe policy from :3000, verified by replay |

## Open threads (parking lot — discoveries, NOT scope)

- Two test dirs coexist after 35an: `test/` and `tests/` (recipes tests in `tests/`). Fold into one when convenient.
- **nuke backfill queue starvation (found 37a-1, tape side):** one RPC
  snapshot per 20s poll, due clock+5min, oldest-first queue — fills only ~527
  rows ever; 98% of open nulls are already past-due. If TAPE-ONLY nuke gates
  prove useful in 40b replay, the tape-side fix is a snapshot budget knob
  (`MIGRATIONS_MAX_PER_POLL` is the insert cap, NOT the snapshot cap) or
  multi-snapshot per poll. Not desk scope; parking until the sweep says
  otherwise.
- **GMGN payload carries beta inputs (37a-1 census):** `renounced_mint` /
  `renounced_freeze_account` (89.5% present) + `rug_ratio` (100%) arrive in
  the SAME trenches item the watcher already reads and discards. 40a's beta
  forensics needs no new RPC — map these into facts (cheap, payload-only,
  present-rate measured). Also: `complete_cost_time` 89.4% (grad-speed gate
  candidate), `sniper_count` 1.2% present — do NOT gate on sniper_count
  without a source fix.
- **nuke predictive value unproven on current data (37a-1 spot-check, n=205
  filled, selection-biased):** nuke≥1 bucket had the HIGHEST tp30-first rate
  (59.4%) and lower rug rate than 0.3–1. Ingredient doc ("max supply in
  single wallet" → rug risk) is folklore until the 40b sweep runs on a
  complete nuke corpus (tape-side queue fix first).
- **RECIPES_ENABLED mismatch (found 36a, still true):** the live desk process
  (PID 7) carries `RECIPES_ENABLED=0` in its environment; `.env` has `=1` but
  `dotenv.config()` does NOT overwrite already-set vars, so **recipe matching
  is OFF live**. The desk is no longer dark (gamma buyer restored at 36c is
  the active buy path), but recipes still never match until a restart honors
  `.env`. Pairs with 38b auto_start; confirm intent at restart.
- 37c (alpha heuristic scorer, shape approved — see Decisions) open
  sub-problems: (a) threshold table for the heuristic (organicity from
  botLikelihoodScore/cashtagSpamRatio/tweetVolume1h; narrative from
  platforms/dexBoosted/txAcceleration/buySellRatio5m) — propose from the
  LLM prompt's own guidelines, then get user sign-off in-phase; (b) the
  social-unknown DISSENT fallback (8C) and trade-verb DEFER die with the LLM
  path — decide which survive as heuristic branches; (c) existing watchlist
  rows carry LLM-era alpha scores — mixed-era data, note in tape analysis,
  no migration.
- 40a pre-work discovered at 37a-0: gamma queue requires BOTH decisions
  (`WatchlistService.ts:462`) — the plan-driven queue replaces that query;
  `?? 0.5` defaults in `synthesizeCommitteeSignals` must become explicit
  renormalization when a scorer is absent (fixture-proven in 40a).
- 40a note: `web/ai.ts` prompt (`:47–49`) advertises `pool_age_sec`/`vol_1h`
  as live gate fields to the recipe-assistant LLM while the compiler drops
  them — RESOLVED DIRECTION by 37a-1 table: land the ai.ts + ingredients.ts
  description fixes inside 37a-2 (pool_age=live; nuke/vol = "backtest-only,
  not enforced live" wording), per-gate, not a separate phase.
- `characters/*` files (deleted 36a) had carried `SOLANA_RPC_URL`/
  `SOLANA_PUBLIC_KEY` for the retired Eliza Solana plugin. Runtime RPC comes
  from `SOLANA_RPC_URL`/`RPC_URL` env (`env.ts:196`, interlock) — unaffected.
- Ledger tense fix: web surface is `src/web/` (app served by desk :3000), NOT a
  root `web/` — threads below say `web/app.ts`; paths mean `src/web/app.ts`.
- `web/app.ts` `/strategies` list open-codes a `better-sqlite3` connection instead of using `recipes/db.ts` helpers (~L211).
- `web/app.ts` `/swarm/*` routes (L536–570) still speak retired committee vocabulary; fold into 40b. The startup/shutdown Telegram banners in `index.ts` still say "AI Committee War Room ... Agents: Alpha, Beta, Gamma" — vocabulary-only fix rides 39a.
- `RecipesEvaluator.restartMatching()` matching-flag dance is effectively a no-op; simplify with 37a-2.
- `CandidateFacts` uses `[key: string]: any`; tighten types when 37a-2 adds gates.
- `PROJECT_SPEC.MD` L18 ("no recipe match means no buy") will need a tense fix when 38b lands.
- `.env` has both `DRY_RUN` and `DRY_RUN_MODE` (fail-closed alias exists in ConfigService; leave alone unless 39a says otherwise).
- Live desk runs with `DRY_RUN=true` (paper) — all phase smoke stays paper until the user flips it.

## Deviations from plan

- 37a-1: scout answered all three questions; two structural discoveries
  shaped the table beyond the prompt's binary: (1) `nuke_ratio` is a
  **deferred UPDATE** (RPC snapshot due clock+5min, one/poll, oldest-first
  queue) — not a poll-time payload field, so null-rate is 93.6% and the
  "wiring cost" is queue throughput (raise `MIGRATIONS_MAX_PER_POLL`/snapshot
  budget or accept staleness), not a missing SELECT — logged as open thread
  for the tape owner; (2) the GMGN payload already carries **beta-relevant
  security flags** (`renounced_mint`/`renounced_freeze_account` 89.5%)
  plus `rug_ratio` 100% and `complete_cost_time` 89.4% — 37a-1 scope kept
  them out of the gate table (not advertised ingredients) but 40a's beta
  forensics + 37a-2's facts-building should use them; recorded in open
  threads. Also measured: `sniper_count` is 98.8% absent in this endpoint's
  completed feed — do not wire it as a gate without a source fix.

- 37a-0: this session was an architect session (plan rewrite, no code). The
  original 37a prompt assumed the fix direction (wire-or-hide) was one
  decision for all three gates; measurement shows data availability differs
  per gate (tape has them all, live facts have none) — split 37a into 37a-1
  (read-only scout) + 37a-2 (mechanism). The locked single-arbiter decision
  adds namespace 40; the old "37d+ social ingredients" placeholder is
  superseded by 40a.
- 36b-2: ledger said the ingest-flag fix was "clear the matrix keys"; measurement
  showed `env` is a parse-time SNAPSHOT (`env.ts:35`), so the ledger's own
  if-snapshot branch applied instead — assertion moved to `EnvSchema.parse({})`.
  One new export (`EnvSchema`) shipped in `src/utils/env.ts` to enable it.
- 36b-2: 36a draft's import-verification found stale (see open threads); 36a
  NEXT-PROMPT regenerated to account for it rather than silently re-drafting.
- 36a: scope grew mid-phase — GammaConsensusEvaluator + `index.ts` gamma wiring
  deleted alongside the Eliza surface. **That growth was a misread of user
  intent** ("remove the LLM social check" ≠ "remove gamma"); 36c restored the
  evaluator byte-identical except the inlined `WAR_ROOM_ID` const, and the
  Decisions section now records the corrected contract. Lesson: the 36a
  NEXT-PROMPT's "if vestigial, delete the evaluator" branch was taken on an
  assumption — measure intent, not just imports.
- 36a: `warRoom.ts` deleted (Eliza-typed); `WarRoomService.ts` kept (pure
  Telegram telemetry, live for Alpha/Beta/Gamma). `bun run build` added to the
  smoke set since build externals changed.

## Draft NEXT-PROMPTs (starting points — the operative one is always regenerated at close)

**37a-1 — migration-grid scout.** DONE at this close — executed the
read-only census exactly as drafted; outputs are the "37a-1 data census" +
decision table above. Draft deleted to keep the ledger lean; the operative
prompt is always the one at the bottom.

**37a-2 — generic gate map + per-gate wiring (per 37a-1 table, do not
re-litigate).** (1) compile.ts: every `gates[]` entry compiles to a
`predicates: [{field, op, value}]` list on CompiledRecipe (generic map — NOT
three more switch cases); old FilterConfig fields stay populated so the
current evaluator + live strategies behave identically. (2) CandidateFacts:
typed (drop `[key: string]: any`), add `pool_created_at_ms?` / `pool_age_sec?`
/ `vol_1h_usd?` / keep `nuke_ratio?`. (3) Watcher: map `item.created_timestamp`
→ pool fields on BOTH poll and recheckPending paths (100% present per census);
do NOT map nuke/vol (payload lacks them). (4) Evaluator: run predicates over
facts — present ⇒ evaluate (pass/fail with reason `field:value`); absent on a
TAPE-ONLY field (nuke_ratio, vol_1h) ⇒ log `gate_unavailable:<field>` once per
candidate + skip (v==null = not checked); absent on a WIRE-LIVE field (age)
⇒ fail-closed reason like existing gates. (5) Backtest parity: age =
`entry.observed_at_ms − tick.pair_created_at_ms` (already loaded, 0% null);
vol_1h from the entry tick's column (7.3% null on first tick ⇒ absent skip);
nuke = add the column to the existing `collectRecentClocks` SELECT (13ms free)
⇒ absent skip. Same v==null semantics on both sides. (6) UI/LLM honesty:
ingredients.ts desc + `web/ai.ts:47–49` — pool_age_sec = live gate; nuke_ratio
+ vol_1h = "recorded on tape; enforced in backtest, NOT enforced live yet".
All three stay in pickers (none HIDE). (7) Fixtures in `tests/` per gate:
pool-age pass/fail, vol present-pass/absent-skip+log, nuke same, generic-map
compiles an unknown-field gate to a predicate that fails closed with reason.
Temp db / stub facts only. Keep `restartMatching()` untouched unless touched.

**37c — alpha heuristic scorer (shape user-approved; see Decisions).**
Replace `llmComplete` inside `alphaEvaluateNarrative`
(src/evaluators/AlphaNarrativeEvaluator.ts) with a deterministic scorer over
SocialTelemetry. Same verdict shape {decision, confidenceRatio, narrativeScore,
organicityScore, narrativeCategory, reasoning, used_fallback}; gamma is the
ONLY consumer (measured 2026-12-08) so gamma behavior is the acceptance
criterion: fixture a hot-organic token (expect PASS→BUY-eligible conviction),
a bot-farm token (expect organicity < 0.35 → gamma HARD VETO), a dead-social
token (expect DISSENT or FAIL per surviving fallback design), and the
Twitter-not-queried case (0 tweets must NOT read as no chatter). LlmClient.ts
+ web/ai.ts stay. Keep the 8C social-unknown DISSENT intent (it predates the
LLM). Never touch gamma's formula in this phase (renormalization is 40a).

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
Fixture-based tests (temp db), never the operator .eliza db. NOTE: if 40a
lands first, maybeBuy itself dies — fold the fallback deletion into 40a and
keep 38b to auto_start + migration script.

**39a — web-only audit.** Enumerate env-only runtime knobs (grep env getters in
utils/env.ts + ConfigService; known: POSITION_CHECK_INTERVAL_MS, SLIPPAGE_BPS,
MAX_DAILY_LOSS_SOL, KILL_SWITCH…). Per knob: UI-control now / stays env (state
why in ledger). Deliverable is a decision table in STATUS.md + the moved knobs
implemented in 39b.

**39b — close the gaps.** Implement 39a's UI knobs in web/app.ts + index.html;
show active strategy + DEFER reason (from tape/journal) on the dashboard.

**40a — unify behind gamma (locked decisions, see Decisions).** EvaluationPlan
in compile.ts (fact gates + beta toggle default-on + alpha on/off + conviction
weights + buy_threshold + size + exits; zod schema additions). Pipeline:
watchlist entry becomes `PENDING_EVAL` (beta-first), alpha runs only for
candidates whose matched recipe includes it, gamma consumes the plan: hard
vetoes unchanged, conviction weights from the recipe with **renormalization
over present scorers** (no `?? 0.5` phantom — fixture: alpha absent ⇒ weights
beta-only; organicity veto belongs to alpha ingredient ⇒ skipped when alpha
off), threshold from recipe (default 0.72), BUY passes `strategy_id` (pairs
with 38a). `MigrationEdgeWatcher.maybeBuy` stops calling `executeBuy` — emits
candidates into the plan path. Alpha/Beta/Gamma intervals become one
plan-driven evaluator tick. Fixtures: plan compile, renormalized weights,
beta-off recipe skips forensics, gamma BUY carries strategy_id. This is the
biggest diff in the roadmap — boot smoke + live desk restart verification are
mandatory, never push mid-red.

**40b — gamma policy tuning + UI.** Conviction weights + buy threshold as
backtest sweep params (25R/25S machinery) over the now-deterministic path;
UI editor exposes beta toggle, alpha toggle, weights, threshold; retire
`/swarm/*` vocabulary (open thread).

## NEXT-PROMPT — 37a-2 (operative; regenerate at close)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md Decisions + "37a-1 data census" + decision table first — the
per-gate verdicts are LOCKED there (pool_age_sec = WIRE-LIVE; nuke_ratio and
vol_1h = TAPE-ONLY-GATE; none HIDE). Do not re-litigate the table; if code
reality contradicts it, land the mechanism anyway and record the contradiction
as a deviation. HEAD = the 37a-1 close commit; bun test = 145/0 (306 expects,
20 files). Live daemons (desk paper-mode + tape) run against this checkout —
never push mid-red; boot smoke after: desk starts, ticks, /health {"ok":true},
`bun run build` succeeds. This phase touches the LIVE recipe match path
(evaluator + watcher), but RECIPES_ENABLED=0 in the live process env (see Open
threads) so live match behavior is unchanged until restart — still treat the
desk as hot.

TASK: close gate drift with a generic gate map (the mechanism, per plan table
37a-2 row):
1. compile.ts: gates[] -> predicates:[{field,op,value}] on CompiledRecipe
   (generic; zod schema.ts gains the predicate list; keep FilterConfig
   populated exactly as today so nothing else notices).
2. RecipesEvaluator: typed CandidateFacts (drop the any-index; add
   pool_created_at_ms?/vol_1h_usd?), run predicates over facts: value
   present -> compare (reason field:value on fail); value ABSENT on
   nuke_ratio/vol_1h -> logger.info gate_unavailable:<field> once per
   candidate, skip (v==null = not checked, locked); value ABSENT on any
   other field -> fail-closed reason, matching existing gate semantics.
3. MigrationEdgeWatcher: add pool_created_at_ms from item.created_timestamp
   (100% present per census) on poll AND recheckPending paths; do NOT map
   nuke/vol (payload lacks them — measured 0/660, no 1h window).
4. backtest.ts parity: age gate = entry.observed_at_ms - pair_created_at_ms
   (already loaded); vol_1h gate from entry tick column (absent -> skip);
   nuke gate = add nuke_ratio to the existing collectRecentClocks SELECT
   (measured 13ms free), absent -> skip. Same v==null semantics both sides.
5. UI/LLM honesty: ingredients.ts + web/ai.ts:47-49 descriptions per the
   table (pool_age live; nuke/vol "tape-recorded, backtest-enforced, not
   enforced live yet"). No picker removals.
6. Tests in tests/ (temp db / stub facts, NEVER the operator db): generic
   predicate compile; unknown-field gate fails closed with reason;
   pool_age pass/fail; vol present-pass/absent-skip; nuke absent-skip +
   gate_unavailable log; liq/holders/top10/creator behavior UNCHANGED (the
   existing strategy tests are the guard).
Close: bun test green (report counts vs ledger; mismatch = stop and report);
boot smoke (desk start, /health, build); update STATUS.md (check 37a-2 box,
deviations incl. any table contradictions, open threads, last-green sha +
counts, regenerate 37b or 37c NEXT-PROMPT — 37b next per plan); commit
"phase-37a-2: generic gate map, pool_age live, nuke/vol tape-only"; push;
stop. Secrets never in diffs.
```

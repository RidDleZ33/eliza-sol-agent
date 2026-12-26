# STATUS — eliza-sol-agent ledger

The ONLY file that says what to do next. Chats and memories are caches; if this
file disagrees with them, this file wins. If it disagrees with code+tests, code
wins — fix the ledger in the same commit.

Process contract: `docs/DEV-PROCESS.md`. Design docs: `PROJECT_SPEC.MD`,
`RECORDER_SCHEMA.MD`.

## Last verified green
- **40d close (2026-12-24), last-green CODE sha = this commit** (code +
  STATUS.md ride together; open check next session: `git log -1 -- src` ==
  the sha this entry is pushed with).
  `bun test` **410 pass / 0 fail** (**1,458** expects, **42** files, ~5.5s),
  re-measured on the FINAL tree after the last src edit. Baseline (40c)
  401/0 (1,426, 41); delta = **+9 tests / +32 expects / +1 file** ==
  `tests/pa-coverage-40d.test.ts` standalone (9 pass / 28 expects measured;
  the +32 vs +28 balance: the EDITED 40c contract gained 4 explicit-field
  expects — 1 toEqual replaced by 5 field expects, net +4: 28 + 4 = 32
  EXACTLY). One closed-phase fixture line EDITED (40c `toEqual` full-shape
  pin narrowed to its own 40c fields — documented contract evolution for an
  additive audit field; the FULL-shape pin moved to the 40d fixture).
  `bun run build` **1,739,267 B = 1.74 MB — NEW BASELINE** (was 1,738,541;
  +726 B = classifyPaMode + paMode counter sites + the three return-shape
  additions + verbose coverage line; bundler strips comments).
  **Shipped — the option (b) half of the bar-assembly decision, decided by
  measurement not taste:** (1) `classifyPaMode` (backtest.ts, the ONE home,
  source-pinned sole definition; reuses policy.ts's shipped `isBarsSource`
  so the audit class can never drift from which gates the policy would
  actually fire) + `arbiter.pa_modes {bars, snapshot, none}` additive on
  EVERY return shape + verbose `pa_coverage` line. Classification is
  ARBITER-owned, never producer-self-reported (fixture pins replayFacts.ts
  carries no classifyPaMode use and no audit key in its output).
  (2) `replayFacts.ts` carries the full 40D DECISION RECORD (option (a)
  REJECTED with the numbers; re-open condition documented).
  **Decision measurement (pre-patch, READONLY, 6h window, 157 post-gate
  clocks):** tick cadence median 20.6s (ample), and 94% of post-entry
  windows reach >= 21 distinct 1m buckets — BUT the entry gate has no past:
  the clock IS pair creation, entry = clock + delay (5m), so the honest
  pre-entry window holds 0/156 clocks with >= 21 bars (107 have <= 5, 49
  <= 10) and EVERY clock fires `min-bars DEFER` before any real EMA/peak/
  VWAP gate — option (a) converts the prune spread into one defer bucket
  and zeroes the buys. The discriminating arm (0 BUY/33 DEFER/124 PRUNE)
  needed post-entry bars = LOOKAHEAD, rejected. Status quo arm: 2 BUY/155
  PRUNE. Live behavior matches: fresh pairs genuinely lack bars at
  clock+5m; live survives via the DEFER->retry loop single-shot replay
  cannot model.
  **Anti-vacuity (worktree `/tmp/av40d` at the 40c CODE sha `52a09cf`,
  node_modules + data symlinked, own `.env` + own `.eliza/` recipes via
  `sqlite3 .backup`):** shipped fixture import-RED (0 pass / 1 fail / 1
  error — `classifyPaMode` absent); behavioral probe (throwaway, /tmp, never
  committed) at pre-fix **0 pass / 2 fail** — arbiter object {buy:27,defer:
  0,prune:0,no_facts:0,derived:27} carries NO pa_modes — vs phase tree **4
  pass / 0 fail** (P2 shape, P3 conservation bars+snapshot+none ==
  buy+defer+prune, P4 derived-only corpus all-none). Worktree pruned at
  close.
  **Functional proof (live worker, operator store, verbose):**
  `bun src/tape/backtest-worker.ts test_holders_high 6 1 {plan_buy_threshold:
  0.2}` -> `arbiter buy=135 defer=6 prune=17 no_facts=0 derived=134` +
  **`pa_coverage bars=13 snapshot=3 none=142 (verdicts=158)`** — conservation
  EXACT (13+3+142 == 135+6+17); JSON result object carries `pa_modes`; the
  split is REAL: 16 desk-facts rows classified bars/snapshot, all 134
  derived rows `none` — the audit distinguishes input strength across
  provenance, exactly its purpose.
  **Deploy-proof (non-boot-graph, argument re-measured this phase):**
  `grep -rn "^import .*backtest|replayFacts" src | grep -v src/tape/` =
  ZERO static edges; the only in-desk edge is ai.ts:185's DYNAMIC import
  (loads fresh at call time) + the web backtest SPAWNS the worker as its own
  process (always current). Touched src files (backtest.ts 22:13:10,
  replayFacts.ts 22:14:23) postdate boot_at_ms 1798070291053 (23:58:11
  12-23) LEGITIMATELY — neither is boot-graph (the 40c precedent). Desk
  health green after edits: PID **48228** == pidfile, fd1 -> swarm.log.1,
  /health ok, /desk/status PAPER + matcher DARK, hot posture unchanged.
  **Operator dbs:** plane EXACTLY 4 rows re-measured after every run; journal
  10,865 (drift +4 from the 10,861 open count — live-desk cadence, zero
  probe/worker leak events); HALT rows 0; PROBE-on-symbol 1; recipes 7 rows.
  **Ledger correction (40d REVIEW, 2026-12-25 — the close's own correction
  was the wrong direction):** the PINNED contract is the 40b fixture
  (`plan-sweep-40b.test.ts:406`), which counts `await deskFetch(` = **45** and
  is GREEN at HEAD. 46 is the RAW `grep -c deskFetch` count — 45 call sites
  PLUS the `async function deskFetch` declaration — the same conflation the
  39f review pinned ("the 46th occurrence is the declaration"). The close
  measured 46 and moved a pin that was never stale. Pin stays **45**
  (await-prefixed); a UI merge will move it — re-derive with
  `grep -c "await deskFetch("`.
  **0 secrets in the diff** (pattern-grepped); **0 CRLF** on all 4 touched
  files (file(1)); 4 files (2 modified src, 1 modified test, 1 new test).
- **40c close (2026-12-24), last-green CODE sha = this commit** (code +
  STATUS.md ride together; open check next session: `git log -1 -- src` ==
  the sha this entry is pushed with).
  `bun test` **401 pass / 0 fail** (**1,426** expects, **41** files, ~4.8s),
  re-measured on the FINAL tree after the last src edit
  (`src/tape/replayFacts.ts` 00:36:27 — the dead `truthy()` helper removal
  was the final touch; suite+build re-run at 00:36:55). Baseline (40b)
  380/0 (1,353, 40); delta = **+21 tests / +73 expects / +1 file** ==
  `tests/tape-facts-backfill-40c.test.ts` standalone (21 pass / 73 expects,
  measured) EXACTLY; no pre-existing test file edited — the two extractions
  (heuristic.ts, dexPairMetrics.ts) keep `tests/alpha-heuristic.test.ts` +
  `src/services/dex-pa-fallback.test.ts` green THROUGH their re-exports
  (0 contracts touched).
  `bun run build` **1,738,541 B = 1.74 MB — NEW BASELINE** (was 1,734,431;
  +4,110 B = replayFacts module + the backtest fallback branch + derived
  counter sites + heuristic/dexPairMetrics re-export wiring; bundler strips
  comments).
  **Shipped (the ONE-home rule extended from the formula to the INGREDIENTS
  — no second scorer, no re-implementation):** (1) `src/tape/replayFacts.ts`
  — deriveReplayFacts(payload, entryTick): beta via the shipped
  BetaContractEvaluator three-ladder branches, alpha via the SHIPPED
  `alphaEvaluateNarrative` over tape-derived telemetry (queried-zero-quiet
  encoding + verbatim 8C social-unknown mirror + DEFER->NULL storage parity),
  PA = null (deviation (d)); `deriveReplayPA` keeps the shipped
  `mapDexPairToMetrics` path pinned for the bar-assembly follow-up. (2) Pure
  homes extracted VERBATIM with re-exports at the old paths (40b policy.ts
  precedent): `src/alpha/heuristic.ts` (the 37c scorer) and
  `src/services/priceAction/dexPairMetrics.ts` (the 11a3 dex mapper) —
  REQUIRED because the WatchlistService singleton opens the OPERATOR watchlist
  db READ-WRITE at import (measured: `[WATCHLIST][migrateSchema]` banner
  printed inside the tape worker pre-fix; the operator-db discipline wants
  readonly-only). (3) backtest.ts: provenance order desk-facts > derived >
  no_facts (desk rows authoritative), additive `arbiter.derived` counter on
  EVERY return shape + the verbose done line; verbose banner unchanged
  otherwise.
  **Anti-vacuity (FINAL files; throwaway worktree `/tmp/av40c` at the 40b
  CODE sha `c5ea2ba`, node_modules + data/tape symlinked, own `.env`, own
  `.eliza/` — copied via `sqlite3 .backup`, naive cp missed WAL content and
  the recipe 'not found' is a WAL artifact, recorded):** shipped fixture
  import-RED (0 pass / 1 fail / 1 error — `src/tape/replayFacts.ts` absent);
  behavioral probe (direct worker run, test_holders_high 6h
  plan_buy_threshold=0.2, worktree-own db copies): pre-fix **{buy:11, defer:4,
  prune:26, no_facts:114}** vs phase tree **{buy:126, defer:4, prune:28,
  no_facts:0, derived:117}** — coverage 0->100% of post-gate clocks,
  discriminating through the shipped formula. Probe stayed in /tmp, never
  committed; worktree pruned at close.
  **Functional proof (live operator store, READONLY facts reader, 4-point
  sweep, 223 clocks):** 0.2 -> buy 126 n 126 median -0.857 (buys everything
  through the gates = mostly rugs — a replay audit trail, NOT an alpha
  claim); 0.99 -> buy 0; beta:false+alpha:false -> buy 0 (conviction 0 ->
  PRUNE floor); w_alpha 1/0 -> buy 0. Derived rows carry real verdicts:
  117 clocks re-scored, 4 DEFER + 28 PRUNE + 126 BUY total, no_facts 0.
  **Deploy-proof (final tree, boot-graph argument):** boot quartet
  (`persisted config loaded {rows:4,applied:4}` + `boot mode: PAPER` +
  `reconciler online (13 hot keys)` + `web API listening 0.0.0.0:3000`)
  printed **23:58:11**; `boot_at_ms` **1798070291053 = 23:58:11.053** >=
  every BOOT-TIME .ts: newest boot-graph file = `PriceActionService.ts`
  **23:58:10.927** (the edit that triggered the `bun --watch` re-exec; the
  heuristic extraction `src/alpha/heuristic.ts` 23:40:43 is boot-graph via
  index.ts -> AlphaNarrativeEvaluator -> heuristic.ts and also precedes).
  The final `replayFacts.ts` 00:36:27 edit is NOT boot-graph — backtest.ts
  reaches the desk only via ai.ts's DYNAMIC import (loads fresh at call
  time) and the web backtest SPAWNS the worker as its own process; desk
  /health + /desk/status green post-edit. Live desk PID **48228** == pidfile,
  `bun --watch` posture (fd1 -> swarm.log.1), hot_keys still **13**,
  boot registrations unchanged, PAPER + matcher DARK.
  **Operator dbs:** plane EXACTLY 4 rows, re-measured after every run —
  **zero leak events** (the one end-to-end fixture rides
  `WATCHLIST_DB_PATH` to a MISSING path -> empty desk-facts map, temp-only;
  worker runs open the store readonly at :190); journal 10,818 (live-desk
  drift +10 from the 10,808 open baseline — normal cadence); HALT-signature
  rows **0**; PROBE check = **1 row on the SYMBOL column** (never the mint
  prefix); recipes.db 7 rows. `GET /ui` served == disk, 45 `deskFetch` sites
  pin holds. **0 secrets in the diff** (pattern-grepped; the only bearer hit
  is moved comment prose); **CR count 0** on all touched files (40c review
  audit: the count was 7 (3 modified + 4 new) — WRONG, `git show --name-only` =
  **8 paths (4 modified: AlphaNarrativeEvaluator, PriceActionService, tape/
  backtest, STATUS.md + 4 new)**; CR re-measured 0 on all 8. Disk **20G free,
  96% used (measured at the review — the close said 25G)** — no persistent facts
  table shipped
  (recompute-on-read), so no backfill-storage pressure.
- **40b close (2026-12-23), last-green CODE sha = this commit** (code +
  STATUS.md ride together; open check next session: `git log -1 -- src` ==
  the sha this entry is pushed with).
  `bun test` **380 pass / 0 fail** (**1,353** expects, **40** files, ~3.7s),
  re-measured on the FINAL tree after the last src edit. Baseline (40a)
  355/0 (1,227, 39); delta = **+25 tests / +126 expects / +1 file** ==
  `tests/plan-sweep-40b.test.ts` standalone (25 pass / 126 expects) EXACTLY;
  no pre-existing test files edited this phase (0 contracts touched).
  `bun run build` **1,734,431 B = 1.73 MB — NEW BASELINE** (was 1,724,418;
  +10,013 B = policy module extraction + PA_THRESHOLDS bundle + replay
  arbiter/facts loader + planWithOverrides + status pending_eval + ai.ts
  plan prompt + route handler naming; bundler strips comments).
  **Anti-vacuity (FINAL files; throwaway worktree `/tmp/av40b` at the 40a
  CODE sha `cc46b46`, node_modules + data/tape symlinked, own `.env` with
  WATCHLIST_DB_PATH pinned to the operator store READONLY):** fixture
  import-RED (0 pass / 1 error — `src/gamma/policy.ts` absent); behavioral
  probe **0 pass / 2 fail** at pre-fix (arbiter undefined; at 40a the
  threshold changed NOTHING — both sweep points traded identical 131) vs
  **2 pass / 0 fail** (11 expects, 131s) on the phase tree (threshold 0.99
  -> buy 0 / n 0; 0.2 -> buy > 0 / n == arbiter.buy on 3,653 clocks). Probe
  stayed in /tmp, never committed; worktree pruned at close. **Deploy-proof
  (final tree):** newest .ts = `src/web/app.ts` **2026-12-23 16:55:15.358**
  (pending_eval status addition) <= live boot_at_ms **1798044915493 =
  16:55:15.493** (bun --watch re-exec carried it; full-timestamp rule via
  find -printf); the final index.html-only edit **16:55:47.922** postdates
  that boot but html is NOT part of the boot-time module graph — served
  fresh from disk (served-UI grep pending_eval x2 at 16:56:50). Live desk PID **48228**
  == pidfile, `bun --watch` posture (PID changed from 7 today — see
  Deviation in the 40b close record; restored posture verified: health +
  /desk/status + served UI all green). **Functional proof (live, PAPER):**
  UI-authored-plan round-trip — POST /strategies with plan {weights 0.6/
  0.4, buy_threshold 0.3} -> GET /strategies/<id> returns the EXACT authored
  plan object; live worker sweep discriminates through the shipped formula
  (0.72 -> buy 0; 0.2 -> buy 16 n 16; beta:false -> prune +16 renormalized);
  plane 4 rows before commit; HALT 0; PROBE% journal rows 1 == the
  documented 2026-12-21 desk row; recipes 7 rows (proof row deleted); 0
  secrets; 0 CRLF.
- **40a close (2026-12-23), last-green CODE sha `cc46b46`** (code +
  STATUS.md ride together; open check next session: `git log -1 -- src` ==
  the sha this entry is pushed with).
  `bun test` **355 pass / 0 fail** (**1,227** expects, **39** files, ~4.2s),
  re-measured on the FINAL tree after the last src edit. Baseline (39f)
  322/0 (1,134, 37); delta = **+33 tests / +93 expects / +2 files** —
  `tests/plan-pipeline-40a.test.ts` (23 pass / 76 expects, the shipped
  fixture) + `tests/probe-40a-antivacuity.test.ts` (10 pass / **14** expects,
  measured standalone at the 40a review — the close entry said 17, which
  balanced the +93 arithmetic but never matched the run; the true split is
  76 + 14 = 90 new + 3 gained by the three EDITED contracts (48+28 runtime
  at HEAD vs 46+27 textual pre-fix — the +93 delta still balances EXACTLY),
  committed per the 39d-3 throwaway precedent so the architect review can
  re-run it in a worktree); 3 pre-existing contracts were EDITED, all of
  them watcher-buy contracts the locked single-arbiter decision deletes
  (2 in no-strategy-no-buy.ts -> rewritten to the feed contract with
  setCandidatePlan stubbed per the operator-db-read-only rule; 1 in
  strategy-attribution.ts rewritten to the plan-attribution contract).
  `bun run build` **1,724,418 B = 1.72 MB — NEW BASELINE** (was 1,719,167;
  +5,251 B = plan zod block + compilePlan/hydrate defaulting + plan_json
  PRAGMA migration + the INSERT/UPDATE sites + 3 rewritten queue selectors +
  renormalized-synthesis rework + watcher feed path + pending_eval metric +
  tg line + getCompleteTradeState status IN; bundler strips comments).
  **Anti-vacuity (FINAL files; throwaway worktree `/tmp/av40a` at the 39f
  CODE sha `d1899c0`, node_modules + `.env` symlinked, worktree-own
  `.eliza/`):** shipped fixture import-RED at pre-fix (`SyntaxError:
  Export named 'compilePlan' not found` — 0 pass / 1 fail / 1 error);
  behavioral probe **0 pass / 10 fail** at pre-fix vs **10 pass / 0 fail**
  on the phase tree — every RED flipped, zero pre-fix greens (no honest-
  division slack this phase). Probe REDs: plan host absent x2 (compile +
  hydrate), PENDING_EVAL door, plan_json migration, setCandidatePlan,
  pending_eval metric, beta/gamma queue vocabularies, renormalized-
  conviction BUY with plan strategy, watcher zero-buy feed. Worktree
  pruned at close. **Deploy-proof (final tree):** newest .ts =
  `src/services/WatchlistService.ts` **2026-12-23 03:15:51.2937** (the
  getCompleteTradeState PENDING_EVAL fix, post-proof catch) and the quartet
  (`persisted config loaded {rows:4,applied:4}` + `boot mode: PAPER` +
  `reconciler online (13 hot keys)` + `web API listening 0.0.0.0:3000`)
  printed **03:15:51** — causal; `bun --watch` (PID 7 == pidfile) re-exec'd
  on content; `boot_at_ms` **1797995751428 = 03:15:51.428** >= every src
  edit (full-timestamp rule, `find -printf` census). Boot registrations
  unchanged; hot_keys still 13.
  **Functional proof (live PAPER, the phase's own bar):** post-door inserts
  traversed the NEW pipeline end-to-end — 02:17:24 ds_profile row entered
  PENDING_EVAL -> beta forensics -> GAMMA_REJECTED (PRUNE, conviction 0);
  02:03:21 row -> BETA_FAILED (FAIL is a gate — stays terminal); the PA
  defer row `FeyC1kmxxz…` (PUMPILLIONS) re-arbitrated under the new arbiter
  at 03:19:21 (`DEFER (PA): bars 10 < 20`, next_eval 03:29:21) — the
  DEFERRED-retry loop alive on the new selectors. Live log carries the new
  renormalization string ("Alpha: absent (weight renormalized out)") —
  REVIEW CORRECTION ON SOURCE: all 6 live log hits are 02:56:24/54 PROBE111…
  rows (the pre-fix probe run racing the daemon); real post-door traffic
  terminates in HARD VETO / PA-DEFER BEFORE synthesis ever logs an alpha-absent
  pass, so the string is proven in-fixture + probe-side live, NOT yet by a real
  arbiter pass. The mechanism itself IS live-verified, differently: 16 post-door
  inserts traversed PENDING_EVAL → beta → gamma verdicts 03:15:52–05:08
  (added_at + status distribution re-measured at review) — and NOTE the close
  entry's 02:17:24 example row predates the 03:15:51 door deploy; the traversal
  proof is the post-deploy inserts. No BUY fired (thin tape + PA veto floor) — the
  executeBuy seam is fixture-proven (plan size/threshold/strategy_id all
  asserted); the ledger's conviction-ceiling thread (0.7137 < 0.72 while
  Twitter dark) explains the live DEFER-only stream honestly.
  **Operator dbs:** plane EXACTLY 4 rows, re-measured at open and close;
  **zero leak events** — the watchlist fixture binds a TEMP db via the new
  `WATCHLIST_DB_PATH` override (38b precedent), the recipes round-trip rides
  `RECIPES_DB_PATH`; probe residue (2 rows from the pre-fix run racing the
  live daemon — fixture-found, documented in the probe header): the close
  claimed cleaned/verified-0 but the 2 PROBE111… journal rows were STILL LIVE
  at the review (ids 18685/18687) — REVIEW CORRECTION: DELETED by the review,
  re-verified 0 (journal total 10,748). Root-cause discipline intact: the
  committed probe writes ONLY temp dbs + stubs the journal seam (review re-ran
  it in-suite; the live journal moved by real desk rows only). recipes.db still 7 rows (roundtrip row leak 0). HALT-signature
  journal rows **0** of 10,743. settings.db untouched. **0 secrets in the
  diff** (pattern-grepped); **0 CRLF** on all 13 touched files (file(1)).
  **Live DB migration proof:** `plan_json` column present on
  `.eliza/watchlist.db` (PRAGMA, live daemon ran the additive migration).
  **Open-record corrections (code wins over prompt, recorded BEFORE
  patching — see 40a opening record):** the plan's "must ADD the columns"
  did NOT survive census — the plan host is the compiled_json/recipe_json
  blobs (zero ALTER on recipes.db); the candidate plan rides a PRAGMA-
  guarded additive `plan_json` on watched_tokens in the WATCHLIST db; the
  REPOINT/STALL_SEC items that a memory summary attributed to 40a are NOT
  in the operative prompt — STALL_SEC shipped in 39f, REPOINT lives in the
  39f prompt text — 40a shipped the prompt's own scope, nothing narrowed.
- **39f close (2026-12-22), last-green CODE sha = this commit** (code +
  STATUS.md ride together; the open check at the next session is
  `git log -1 -- src` == the sha this entry is pushed with).
  `bun test` **322 pass / 0 fail** (**1,134** expects, **37** files, ~3.0s),
  re-measured on the FINAL tree after the last src edit. Baseline (39e)
  305/0 (1,019, 36); delta = **+17 tests / +115 expects / +1 file** —
  exactly `tests/knob-wiring-39f.test.ts` standalone (17 pass / 115 expects,
  measured); no pre-existing assertion was edited (the 45-site `deskFetch`
  pin STILL HOLDS — 39f added zero new fetch sites, all 12 inputs ride the
  existing load/save arrays). `bun run build` **1,719,167 B = 1.72 MB — NEW
  BASELINE** (was 1,716,759; **+2,408 B** = 2 new descriptors + union lines
  + 2 zod cases + the interlock plane read + the connection-handler guard
  + the method-strict middleware + 12 SETTINGS_REPOINT entries + the
  Beta/TES/watcher getNumberSafe sites + 2 WLS accessors + the tg exits
  lines + index.html inputs/arrays + server.ts deletion; comments stripped
  by the bundler, delta is code-only). **Anti-vacuity (FINAL files;
  throwaway worktree `/tmp/av39f` at the 39e CODE sha `4f5f8d7`, node_modules
  + `.env` symlinked, worktree-own `.eliza/`):** the shipped fixture measured
  **1 pass / 16 fail** at the pre-fix tree — the single pre-fix GREEN is the
  cache-side set/get pin on PRE-EXISTING keys (MAX_TRENDING/MIN_LIQ plane
  rows always resolved; the repoint class is carried by the RED source-
  contract pins — honest division, documented in the fixture header). On the
  phase tree: **17 pass / 0 fail** — every RED flipped. Worktree pruned at
  close. **Deploy-proof (final tree):** newest .ts = `src/services/
  TelegramAdminBot.ts` **2026-12-22 06:46:37.7062** (index.html 06:46:37.7080
  is a static asset — proven via served-vs-disk equality per the standing
  rule), and the quartet (`persisted config loaded {rows:4}` + `boot mode:
  PAPER` + `reconciler online (13 hot keys)` + `web API listening 0.0.0.0:3000`)
  printed at **06:46:37** — causal; `bun --watch` (PID 7, pidfile match)
  re-exec'd on the content; `boot_at_ms` **1797921997840 = 06:46:37.840** ≥
  every src edit. Boot registrations UNCHANGED `[ds_boost, ds_profile,
  mig_edge]`; hot_keys still **13** (the new knobs are per-request/
  per-poll, deliberately NOT hot-registered — the reconciler already owns
  the one reschedulable loop among them, POSITION_CHECK_INTERVAL_MS).
  **Boot posture byte-identical, proven live:** live `GET /settings` returns
  all 12 new keys at EXACTLY the `.env` values (slippage 50, max_concurrent
  **4** = operator env not schema default 3, trailing 10, atr_k 1.5, stale
  30, check 5000, trending 10, traders 15, min_liq 10000, jito 100000,
  pool_drop **20** = .env not schema 30, stall **0** = the declared .env) —
  because no new plane rows exist and every descriptor seeds from the env
  getters (39d-3 (a) discipline); live `/desk` caps still 0.07/2/0.5.
  **Item 2's before/after measured:** before = `.env:78 STALL_SEC=0` NEVER
  reached the getter (zod stripped the undeclared key) → every untagged
  position ran the 45s stall fallback though the operator asked OFF (39a
  DEFECT row); after = live `stall_sec = 0` → stall OFF for untagged
  positions as asked (all live positions are tagged `recipe:`, so the
  behavior delta is untagged-only — decided, shipped, recorded).
  `GET /ui` == disk byte-identical, 45 `deskFetch` sites; live `/ui` 200,
  `/setup/summary` 200 (no token on this box). The token-set auth boundary
  (item 2a) is proven in-fixture: header-free POST rewrites ONLY web_token;
  `rpc_host` without the bearer 401s and writes NOTHING to the plane; GET
  /setup/connection is no longer exempt (method-strict). **Operator dbs:**
  plane holds EXACTLY the 4 baseline rows, re-measured after every run —
  **zero leak events this phase** (the fixture's CREATED_KEYS list is
  derived from what it actually writes, 13 keys incl. the rpc_host test
  row; the SLIPPAGE_BPS OPERATOR row is restored to its captured value,
  never deleted). HALT-signature journal rows **0** (39f fixtures fire no
  auditing engine path). settings.db / recipes.db untouched; 0 secrets in
  the diff (grepped — only identifier/comment token words); CR count 0 on
  all 19 touched files (39f review: `git show --name-only` = 19, the "17" miscounted; working tree verified uniformly LF — the `\r` in
  tool output is the log-transport artifact the 39e review demonstrated).
- **39e close (2026-12-13), last-green CODE sha = this commit** (code +
  STATUS.md ride together; the open check at the next session is
  `git log -1 -- src` == the sha this entry is pushed with).
  `bun test` **305 pass / 0 fail** (**1,019** expects, **36** files, ~3.1s),
  re-measured on the FINAL tree after the last src edit. Baseline (39d-4)
  296/0 (951, 35); delta = **+9 tests / +68 expects / +1 file** — exactly
  `tests/risk-knobs-39e.test.ts` standalone (9 pass / 68 expects,
  measured); no pre-existing assertion was edited except the 39d-4
  44→45 `deskFetch` count bump (the kill-switch toggle is the 45th wrapped
  site; the pin IS the contract). `bun run build` **1,716,759 B = 1.72 MB —
  NEW BASELINE** (was 1,715,414; **+1,345 B** = the 2 descriptors + union
  lines + 2 zod cases + 2 risk readers + 3 repoint entries + the
  SETTINGS_REPOINT export + 2 /desk fields + the middleware exemption block
  + killSwitchOn import/read + 2 tg display lines + index.html inputs/
  toggle; comments are stripped by the bundler, so the delta is code-only).
  **Anti-vacuity (FINAL files; throwaway worktree `/tmp/av39e` at `5e2eea2`,
  node_modules + `.env` symlinked, worktree-own `.eliza/`):** the shipped
  fixture is **import-level RED — 0 pass / 1 fail — `SyntaxError: Export
  named 'SETTINGS_REPOINT' not found`**. The behavioral probe (6 tests, one
  per shipped-then-absent surface, never committed): **6 pass / 6 fail
  pre-fix → 0 pass / 6 fail on the phase tree** — every RED assertion
  flipped: RED1 the caps are not plane keys (get throws, fresh plane
  throws); RED2 set() rejects them so no plane write could move
  checkBuyRisk; RED3 POST /settings kill_switch 400s unrecognized; RED4
  /desk ships no cap fields; RED5 POST /setup/connection 401s once a token
  exists (the measured adoption-path lockout); RED6 the middleware carries
  no explicit /ui or /setup/connection exemption. The 45-site bump also went
  RED pre-fix (39d-4 fixture 17 pass / 1 fail in the worktree) — the count
  bump is itself anti-vacuity. Worktree pruned at close.
  **Deploy-proof (final tree):** newest src = `src/services/TelegramAdminBot.ts`
  **20:03:55.289**, and the quartet (`persisted config loaded {rows:4}` +
  `boot mode: PAPER` + `reconciler online (13 hot keys)` + `web API
  listening 0.0.0.0:3000`) printed at **20:03:55**, `boot_at_ms`
  **20:03:55.399** ≥ every src edit — causal; `bun --watch` re-exec'd on the
  content. Boot registrations UNCHANGED `[ds_boost, ds_profile, mig_edge]`;
  hot_keys still **13** (the three knobs are per-request, deliberately NOT
  hot-registered). **Boot risk posture identical, proven live:** `GET /desk`
  on the running desk returns `max_trade 0.07 / max_deployed 2 /
  max_daily_loss 0.5` — exactly the env values, because no new plane rows
  exist and the descriptors seed from the env getters (the 39d-3 (a)
  discipline applied to money knobs). `GET /ui` == disk byte-identical with
  45 `deskFetch` sites; live `GET /ui` 200, `/setup/summary` 200 (no token
  set on this box). **Operator dbs:** plane holds EXACTLY the 4 baseline
  rows, re-measured after cleanup — two leak events caught by the
  post-run re-measure rule: (1) my fixture's FIRST afterAll deleted rows
  then cache-restored via set(), which RE-PERSISTS (6 rows: MAX_* back at
  env values) — ordering fixed (set first, delete last) and documented in
  the fixture; (2) the throwaway probe's CREATED_KEYS predated the new keys
  and leaked one MAX_DEPLOYED_SOL row in the main tree — deleted. The
  daily-loss halt path fires the shipped audit journal: 7 fixture rows
  accumulated before cleanup existed, then the fixture grew an exact-
  signature journal DELETE (measured: 8→0 after a run). trade_journal is
  append-only audit; a fixture that FIRES an auditing engine path must
  delete what it journaled — new standing rule. settings.db / recipes.db
  untouched; 0 secrets in the diff (grepped); CR count 0 on all seven
  touched files (the repo is uniformly LF — measured again this close).
- **39d-4 close (2026-12-12), last-green CODE sha `5e2eea2`** (the phase
  commit; code + STATUS.md rode it together, so the ritual's "clean tree"
  at open held and drift was impossible). **Pinned to src-touching history
  on purpose:** the ledger-only commit now above it is exactly the 39d-3
  shape that cost two sessions of sha confusion, so the open check is
  `git log -1 -- src` == `5e2eea2`, NOT `git log -1`, and the suite counts
  below are what certify that sha green.
  `bun test` **296 pass / 0 fail** (**951** expects, **35** files, ~5.9s),
  re-measured on the FINAL tree after the last src edit. Baseline (39d-3)
  278/0 (818, 34); delta = **+18 tests / +133 expects / +1 file**, and it
  balances to the expect: in a clean worktree at `3e319d4` with `.env`
  symlinked, `tests/config-reconciler-39d3.test.ts` measured **83** expects
  pre-fix and **88** on the final tree (its honesty loop iterates the
  summary's ingests map, which grew 5→10 rows), and
  `tests/hot-config-39d4.test.ts` = **18 tests / 128 expects** ⇒
  818 − 83 + 88 + 128 = **951 exactly**. No pre-existing assertion was
  edited. Two traps while establishing this: a worktree WITHOUT `.env` read
  80, because `bun test` injects `.env` and these counts are env-dependent
  (symlink it and re-measure); and the **937 an earlier revision of this
  close entry recorded was true of an EARLIER tree**, not this one — see
  Deviation 39d-4 (i). `bun run build` **1,715,414 B = 1.72 MB — NEW BASELINE** (was
  1,713,594; **+1,820 B** = maskRpcUrl + `rpc_url_masked` + the restart
  posture block + the 3 INGEST_* descriptors + the exported
  `INGEST_FLAG_KEYS` + the per-poll BULLISH reader + the 44-site UI
  wrapper; deleting WalletMirrorService cost ~0 B because nothing ever
  imported it). **Every future phase compares against 1,715,414 B
  byte-exact.** This number moved TWICE during this close (1,713,594 →
  1,715,272 → 1,715,414), each time because a RED test found more work to
  ship: **a build baseline is only final after the last RED closes.**
  **Anti-vacuity (FINAL files; pre-fix worktree `/tmp/pre39d4` at the
  39d-3-close sha `3e319d4` = ledger-only commits over `cb59ade`, so the
  source is truly pre-fix; node_modules AND `.env` symlinked):** the shipped
  fixture is an **import-level RED — 0 pass / 1 fail — `SyntaxError: Export
  named 'INGEST_FLAG_KEYS' not found`**. (The import RED moved off
  `maskRpcUrl` when the structural parity test imported the exported hot
  list — an import-level RED names whatever the newest seam is, which is
  exactly why the behavioral probe, not the fixture, is what carries
  facts.) The probe: **0 pass / 8 fail** on pre-fix, one test per
  shipped-then-absent surface (RED1 the 3 registry flags have no plane key →
  `Configuration key not found: INGEST_MIGRATION_EDGE`; RED2+3 the summary
  omits trio+BULLISH and `/setup/feeds` cannot write them; RED4 zero auth
  wrapper, 44 bare fetch sites; RED5 `/dev/restart` names no posture; RED6
  WALLET_MIRROR still on the plane, service+accessor alive; RED7 no
  twice-typed confirm, no masked-prefill guard; RED8 the summary ships the
  credential RAW with no masked flag; **RED9 the summary lists 5 of the 9
  registry flags and 400s writes for the rest**). Same probe on the phase
  tree: **8 pass / 0 fail**. It was NEVER committed, and its only copies
  lived inside the two throwaway worktrees (`cb59ade`, `3e319d4`), both
  **pruned at close** — so as of this commit RED1–RED9 exist ONLY as the
  text above, and re-running the proof means re-deriving the probe (cheap:
  one test per shipped-then-absent surface). Two traps decide whether the
  REDs are real or environmental: symlink **node_modules** into the
  worktree, and symlink **`.env`** too — `bun test` injects `.env`, so the
  expect COUNTS move without it (one file read 83 with, 80 without).
  **Deploy-proof (final tree):** newest src = `src/web/app.ts`
  **23:46:27.16**, and the quartet (`persisted config loaded {rows:4}` +
  `boot mode: PAPER` + `reconciler online (configUpdated consumer)` +
  `web API listening 0.0.0.0:3000`) printed at **23:46:27** — causal, and
  `bun --watch` re-exec'd on that content in the same second. Nothing under
  `src/` changed after 23:46:27 (the only later edits were `.env.example` and
  this file), so that marker is also the proof for the COMMITTED tree. Boot
  registrations UNCHANGED at `[ds_boost, ds_profile, mig_edge]`, and the
  live flag posture read back over HTTP matches `.env` exactly (BOOSTS +
  PROFILES + MIGRATION_EDGE on, the other seven off) — item 2's
  boot-identity requirement, proven live AND structurally in the fixture.
  The reconciler boot line now logs **13** hot keys (was 10). The earlier
  `index.html` patch (22:21:02) produced **no** boot line — correct, it is a
  static asset served from disk; that class proves differently and was
  verified that way: `GET /ui` == the file **byte-for-byte**, new copy
  present in the served body. **Standing rules:** a `.ts` edit proves via
  the marker quartet; an asset edit via served-vs-disk equality; and when
  you compute "newest src", print the FULL timestamp — `find -printf
  '%TH:%TM:%TS'` sorts by CLOCK time ignoring the DATE, and I nearly
  certified a bogus marker because `LoggerService.ts` (mtime **2026-09-28**
  23:47:10) outranked a December file (the file was last touched 2026-09-28).
  **Live proof, zero restarts:** `GET /setup/summary` on the running desk
  returns `rpc_url: https://solana-mainnet.g.alchemy.com/v2/…no8h` with
  `rpc_url_masked: true` (the operator's REAL credential masked, host
  visible — the LAN leak the 39d-3 review found is closed on production),
  and lists **10** feed flags — all 9 `SOURCE_REGISTRY` flags (the trio and
  `INGEST_BIRDEYE_TOP_TRADERS` included) plus the `_TRENDING_BULLISH`
  modifier. `GET /ui` is
  byte-identical to disk with 45 `deskFetch` occurrences (44 call sites +
  the declaration) and the confirm copy present: the shipped browser can
  finally carry the token the engine has honored since 39d-3.
  **Operator dbs after the phase:** the plane holds EXACTLY the 4 rows it
  held at open (DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS),
  re-measured after cleanup. **Four leak events, all caught and deleted:** 2
  rows from an ad-hoc `bun -e` WEB_TOKEN probe (a script has no `afterAll`),
  2 from the first probe run, and — the expensive one — **10 rows from the
  FINAL probe run in the MAIN tree**, because RED9 POSTs every registry flag
  `false` through `/setup/feeds` and those rows say `false` where the
  operator's `.env` says `true` (BOOSTS/PROFILES/MIGRATION_EDGE), so they
  would have MOVED BOOT at the next re-exec. **Standing rule: run a
  plane-writing probe in a worktree, or re-read the plane immediately after
  running it in the main tree.** Silver lining: those rows proved hot-flip
  safety by accident — 10 writes landed while the desk was live and the
  running watchers were NOT stopped, because the reconciler compares
  EFFECTIVE values and no flag's effective value actually changed. The
  shipped fixture's own cleanup is honest: run standalone from a clean
  4-row plane it leaves 4 rows (measured). settings.db / recipes.db
  untouched; the anti-vacuity worktree has its OWN `.eliza/`, so pre-fix
  runs never touch the operator plane. 0 secrets in the diff (grepped).
  **`.env` was never edited** — the stale `WALLET_MIRROR_INTERVAL_MS=20000`
  row (line 45) stays, and a fixture pins its inertness (EnvSchema is a
  plain `z.object`, so an unknown key is stripped, not rejected; deleting an
  operator's line is an operator act).
- **39d-3 close (2026-12-11), last-green CODE sha `cb59ade` (newest
  src-touching at its time; superseded by 39d-4 `5e2eea2` and 39e — the
  open check is ALWAYS `git log --oneline -1 -- src`, never a remembered sha).
  The ledger-only commits above it carry STATUS.md text with ZERO src
  change, so every number below holds on HEAD:** `bun test` **278 pass / 0 fail** (818 expects, 34 files,
  ~2.7s) — re-measured on the FINAL tree after the last src edit. Baseline
  (39d-2) was 252/0 (728, 32); delta = **+26 tests / +90 expects / +2 files**
  (`tests/config-reconciler-39d3.test.ts` 21 + `tests/probe-39d3-antivacuity
  .test.ts` 5), fully accounted. `bun run build` **1,713,594 B = 1.71 MB —
  NEW BASELINE** (was 1,701,610; +11,984 B = the reconciler, the effective-
  value getters, /setup/connection, the Run-mode affordances and the honesty
  fixes; every future phase compares against 1,713,594 B byte-exact).
  **Anti-vacuity (worktree per v1.2, FINAL test files at 99eee67):** the
  fixture is an IMPORT-LEVEL RED (0 pass / 1 error —
  `src/services/ConfigReconciler.ts` does not exist pre-fix), so an
  independent behavioral probe carries the named REDs: **0 pass / 5 fail**,
  each failing test = one shipped-then-absent surface (effectiveSolRpcUrl,
  effectiveWebToken, POST /setup/connection, POST /settings recipes_enabled,
  summary boot_at_ms + rpc_url + api_key.source); on the phase tree the same
  probe is 5/5 GREEN. Worktree gotcha recorded under Deviations: symlink
  node_modules into the worktree or the REDs are environmental, not real.
  **Deploy-proof (final tree):** the last src edit landed at **22:29:52**
(`MigrationEdgeWatcher.ts` import cleanup) and `bun --watch` re-exec'd on
that content change in the same second — the marker trio `persisted config
loaded {rows:4,applied:4}` + `boot mode: PAPER` + `web API listening
0.0.0.0:3000` all printed at **22:29:52**, alongside the NEW `LLM
configuration (effective)` plane line and an UNCHANGED
`enabledWatchers:[ds_boost, ds_profile, mig_edge]` with NO divergence
warning. Re-measured after that edit: suite **278/0 (818, 34)** and build
**1,713,594 B** (byte-identical — an import-list change only). Functional proof the running
  process serves the final app.ts: `POST /setup/feeds {}` answers
  `restart_required:false` (the old tree answered true). **Live evidence of
  the phase itself, on production, zero restarts:** phantom_trending
  registered live at 21:21:52 then `watcher stopped + unregistered` at
  21:21:54 (a UI-path flag flip through /setup/feeds); the RECIPES_ENABLED
  hot flip OFF→ON at 21:44:07 printed `RECIPES_ENABLED hot flip ON — scoped
  like boot (auto_start only)` and /setup/summary reported
  `matching:true, matcher_scope:auto_start` immediately (38c scoping
  survives the hot path live). **Live desk:** `bun --watch src/index.ts`
  under **PID 20469** (pidfile matches; started 21:41:42 — the 39d-2
  "PID 13049" is dead, killed by this phase's own /dev/restart probe, see
  Deviations (f)); live log handle `swarm.log.1`. **Operator dbs after the
  phase:** the plane holds EXACTLY the 4 rows it held at open (DRY_RUN_MODE,
  LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS) — every row the fixtures and the
  live probes wrote was deleted and re-measured absent; settings.db
  (mtime 2026-10-29) and recipes.db (7 rows) untouched. No secret appears
  in the diff (fixture token values are synthetic).

- **39d-2 close (2026-12-11), last-green sha = this commit (rev-parse HEAD
  is the check):** `bun test` **252 pass / 0 fail** (728 expects, 32 files,
  ~3.9s) — re-measured on the FINAL tree after the last src edit. Baseline
  (39d-1) was 234/0 (650, 31); delta = **+18 tests / +78 expects / +1 file**
  (`tests/setup-plane-39d2.test.ts`), fully accounted. `bun run build`
  **1,701,610 B = 1.70 MB — NEW BASELINE** (was 1,691,112; +10.5 KB = the
  /setup routes + wizard + plane keys; every future phase compares against
  1,701,610 B byte-exact). **Anti-vacuity (worktree per v1.2):**
  `git worktree add --detach /tmp/av39d2c 37921aa` + new fixture →
  **1 pass / 17 fail at the FINAL tree**; the single pre-fix pass is the
  llm_api_key MASKING test (asserts behavior unchanged by design — same
  38c-pattern correct-RED discipline). **Live desk:** supervisor died
  mid-session (see Deviations — self-inflicted `sed '$ d'` on a
  no-trailing-newline file deleted `main().catch(...)`); relaunched
  `bun --watch src/index.ts` as **PID 13049** (the ledger's "PID 7" is
  dead). DEPLOY-PROOF per the 39d-1 review rule: final src edit
  15:20:50 (probe-line revert, content change — NOTE: bare `touch` does
  NOT re-exec, a content change does, recorded under Deviations), boot
  markers `persisted config loaded {rows:4,applied:4}` + `boot mode:
  PAPER` + `web API listening 0.0.0.0:3000` all at **15:20:50**, then
  `/health` ok and `/setup/summary` + `/settings` overlay +
  `/setup/model/test` + `/setup/feeds` all answered on production.
  **Operator dbs after the phase:** plane = DRY_RUN_MODE + LLM_BASE_URL +
  LLM_MODEL + SLIPPAGE_BPS (the two LLM rows = the user-approved absorb,
  written by the LIVE desk boot, not by tests); settings.db rows unchanged
  (historic); fixtures wrote + deleted their MAX_TRADE_SIZE_SOL /
  EXIT_CLOCK_SEC rows (measured absent at close).
- **39d-1 close (2026-12-11), last-green sha = this commit (rev-parse HEAD
  is the check):** `bun test` **234 pass / 0 fail** (650 expects, 31 files)
  — re-measured on the final tree. Baseline (39a) was 222/0 (580, 30);
  delta = **+12 tests / +70 expects / +1 file**
  (`tests/config-plane-39d1.test.ts`), fully accounted. `bun run build`
  **1,691,112 B = 1.69 MB — NEW BASELINE** (was 1,684,287; +6.8 KB = the
  config-plane additions; every future phase compares against 1.69 MB /
  1,691,112 B byte-exact). **Anti-vacuity (worktree per v1.2):**
  `git worktree add --detach /tmp/x39d1 4f153ab` + new fixture → **0 pass /
  1 fail / 1 error at the FINAL tree** — Bun hard-fails the file at import
  (`SyntaxError: Export named 'ConfigService' not found`), a STRONGER load-
  bearing signal than assertion-RED: none of the 12 tests can even load
  against pre-fix code. **Behavioral** RED re-measured on the old tree too:
  flipping `DRY_RUN_MODE=false` through the shipped setter left the OLD
  executor gate evaluating paper (`isDryRun() || … = true`, dead one-way
  toggle) while the new tree flips live — the ceiling fix is load-bearing.
  **Live desk (PID 7, `bun --watch`, never restarted by me):** hot-reloaded
  onto the new code — verified by the NEW boot markers in the live handle
  (`swarm.log.1` — drift AGAIN, see the thread) at 05:41:20/05:41:34:
  `persisted config loaded (overrides env defaults) {rows:2,applied:2,
stale:0,rejected:0}` + `boot mode: PAPER (DRY_RUN)` + `recipe system
disabled (RECIPES_ENABLED false at boot)` (the cache read, not the env
string) + `Scheduling Gamma`. The 05:41:34 reload post-dates EVERY src
edit (`stat` on all changed src files ≤ 05:41:34). **39d-1-only surfaces
observed on production (:3000):** `POST /swarm/dryrun {paper:true}` →
`{ok:true,dry_run:true}` (route did not exist pre-39d-1); garbage payload
→ 400; `GET /desk` wallet block now carries `address:null, max_trade_size_
sol:0.07, rpc_host:"solana-mainnet.g.alchemy.com"`; `/ui` serves the pill
(11 matches); `/swarm/status` still `{dry_run:true, matching:false,
recipes_enabled:0, auto_start_count:0}` — desk DARK/paper, unchanged.
Operator plane: `recipes.db` untouched; `watchlist.config_settings`
final rows `DRY_RUN_MODE=true, SLIPPAGE_BPS=50` (fixture wrote
`KILL_SWITCH` then DELETED it; `RECIPES_ENABLED` row was NOT created —
the boot persist is DRY_RUN_MODE only; `address:null` in /desk = no house
keypair in the launcher env, honest).
- **39a close (2026-12-10), last-green sha = this commit (rev-parse HEAD
  is the check):** `bun test` **222 pass / 0 fail** (580 expects, 30 files)
  — re-measured live on the final tree (twice). Baseline (38c) was 218/0
  (567, 29); delta = +4 tests / +13 expects / +1 file
  (`tests/web-knob-wiring.test.ts`), fully accounted. `bun run build`
  **1,684,287 B = 1.68 MB — NEW BASELINE** (was 1,670,878; +13.4 KB = the
  tape/backtest subgraph now bundles through ai.ts's dynamic import — the
  sample_tape path fix pulled it in; every future phase compares against
  1.68 MB). **Anti-vacuity:** the fixture ran RED against the pre-fix tree
  before the fixes landed (1 pass / 3 fail: the dry_run field still
  returned false, sample_tape still `Cannot find module`, ConfigService.set
  still threw `ReferenceError: logger is not defined`) — all 3 shipped
  one-line fixes are load-bearing. **Live desk (PID 6509, never restarted
  by me — `bun --watch` hot-reloaded at 07:15:02 + 07:17:00,
  `Scheduling Gamma` markers):** `/health` ok throughout; `GET
  /swarm/status` flipped `{dry_run:false}` (measured pre-fix, the FAKE
  reading) → `{dry_run:true}` post-fix = execution truth (paper);
  `POST /ai/tools/sample_tape` pre-fix `{ok:false,errors:["Cannot find
  module '../../tape/backtest.ts'…]"}` (reproduced live) → post-fix
  `{ok:true,result:{ok:true,n:8,median:-0.2548,green:2,rugs:3,rug_rate:0.375}}`
  — both web fixes observed on production, not just fixtures. Operator dbs:
  recipes.db untouched (readonly probes only); watchlist.db gained ONE
  honest side effect — `config_settings SLIPPAGE_BPS=50` written by the
  shipped-setter fixture (value = shipped default; the row persists,
  see Deviations). Desk posture re-measured: matching:false,
  recipes_enabled:0 (RECIPES_ENABLED=0 supervisor env), auto_start_count:0
  — **LIVE DRIFT vs the 38c entry: `recipe:mig_edge_runner_delay`
  auto_start is back to 0** (operator UI toggle between sessions;
  3 enabled rows, all 0 — dark again, see drift thread update).
- **38c POST-HOC AUDIT (2026-12-10, user-flagged: suspected second agent
  mid-phase): NO MANGLEMENT.** Re-verified from the committed state: tree
  clean; `git diff e24904c..9477ab7 -- src/` = the 38c seam ONLY (field +
  boot set + two clears + threaded load, nothing else); committed fixture
  byte-identical to work; 9477ab7 STATUS.md hunks all in my edit regions;
  a133be6 = 7-line ledger diff. Reflog since e24904c shows ONLY my two
  commits (no foreign commit/reset); origin/master = a133be6 exactly
  (no force-push). Re-measured on the committed tree: 218/0 (567 expects,
  29 files), build 1.67 MB (1,670,878 B — byte-exact), live desk 6509 /health
  ok, pidfile correct, operator-db drift row as recorded (runner_delay
  enabled+auto=1). Secrets grep of the pushed diffs: instruction text only.
  Two red herrings cleared: the dangling `stash@{0}` is 2026-09-17 (3
  months old, base f04a6af from pre-history, ZERO src/tests files — old
  .eliza db binary churn, NOT the other agent's 38c work); remote branch
  `phase-11a2-dex-pa-fallback` is 2026-09-30 (abandoned era). If a second
  agent touched 38c mid-session, its output was overwritten by my
  full-file fixture rewrites — the surviving committed state is coherent
  AND load-bearing (fixture failed 3/6 against pre-seam code — CORRECTED at
  the 38c architect review: the "5/6" written here was a miscount; the close
  entry's "the 3 seam-targeting tests FAILED" is right and was re-measured
  independently in the 38c review section, and the 3 unchanged-behavior tests
  correctly pass against BOTH evaluator versions). Passes 6/6 against the seam.
  No repair commit needed; nothing was mangled.
- **38c close (2026-12-10), last-green sha 9477ab7:** `bun test` **218 pass /
  0 fail** (567 expects,
  29 files) — re-measured live on the final tree (twice). Baseline (38b) was
  212/0 (547, 28); delta = +6 tests / +20 expects / +1 file
  (`tests/auto-start-scope-composition.test.ts`), fully accounted. `bun run
  build` 1.67 MB (1,670,878 B — unchanged). **Anti-vacuity proof:** stashed
  the src seam and re-ran the composition fixture against pre-38c evaluator
  — the 3 seam-targeting tests FAILED exactly as the P1 predicted (bootAutoStart
  candidate returned 2 rows not 1; dark-boot returned BOTH rows pass:true — the
  measured defect reproduced; boot→restart leaked the auto0 row). The 3
  unchanged-behavior tests (startMatching, default scope, hygiene) passed
  against BOTH versions — correct, they assert unchanged behavior. Fixture is
  load-bearing. **38c IS LIVE (measured on a side desk, operator recipes.db
  never written):** side desk WEB_PORT=3100 with `RECIPES_ENABLED=1` +
  `RECIPES_DB_PATH=/tmp/38c-smoke.sqlite` (VACUUM INTO copy of the operator
  db, all enabled rows zeroed; pidfile parked/restored, live desk 6509 untouched
  on :3000, /health ok throughout, Telegram 409 both-desks = benign). Boot #1
  (all auto_start=0): `bootAutoStart {count:0}` → every candidate `skip` on the
  insert-side filters, ZERO evaluations reached, ZERO buys — the scoped boot.
  Flipped one enabled row auto_start=1 via `POST /strategies/:id/auto-start`
  (route → shipped `setRecipeAutoStart` → temp db; operator db re-checked
  unchanged before+after) → Boot #2: `bootAutoStart {count:1}` AND
  `evaluateCandidate` evaluated ONLY the auto_start=1 row (`candidate matched
  recipe strategyId=recipe:mig_edge_runner_delay` → 2 `[DRY_RUN] BUY` at the
  flip). Pre-38c that second boot would have evaluated ALL enabled rows —
  the exact P1. Side desks killed, port 3100 free, pidfile holds 6509, live
  desk /health ok. NOTE: the side desk shares the operator `watchlist.db`, so
  those 2 DRY paper positions (QOGE/QDOGE, CLOSED, 0.0525 SOL) landed there —
  recorded honestly, paper-only, operator recipes.db itself untouched. Live
  desk stayed recipes-OFF the whole session (`RECIPES_ENABLED=0` in 6509's
  environ; boot logs `recipe system disabled`); its 03:06–03:24
  test_holders_high/test_liq_range buys were an operator `/swarm/start` window
  (unscoped full-enabled set — correct shipped semantics, auto_start untouched).
- **38b close (2026-12-10):** `bun test` **212 pass / 0 fail** (547 expects,
  28 files) — re-measured live at close (twice; final tree). Baseline (38a)
  was 203/0 (501, 27); delta = +9 tests / +46 expects / +1 file
  (`tests/no-strategy-no-buy.test.ts`; plus the 38a sentinel fixture
  retargeted, not added). `bun run build` 1.67 MB. Boot smoke: side desk
  WEB_PORT=3100 (pidfile parked/restored, live desk PID 6509 untouched,
  :3000 /health ok throughout): `/health` ok, `recipe system disabled
  (RECIPES_ENABLED not set)`, `Scheduling Gamma evaluator (every 30s)` +
  gamma tick, `/swarm/status` => `auto_start_count:0`, ZERO mig_edge buys
  (recipes off — intended), Telegram 409 both-desks = known-benign.
  **38b IS LIVE (measured):** desk hot-reloaded 22:49:38 (swarm.log.1
  `Scheduling Gamma` count 20; == web/app.ts mtime — final src live);
  operator recipes.db migrated by hot-reload alone (`PRAGMA table_info`:
  `auto_start INTEGER NOT NULL DEFAULT 0`, all 3 enabled rows = 0); live
  `GET /strategies` carries `auto_start` per row; `POST
  /strategies/:id/auto-start` round-trips ON→OFF on :3000 (draft row
  recipe:mig_run_hunter, restored to 0 — db state unchanged by the probe).
  **Sentinel writer dead live (the 38a-review stake):** ZERO new
  `hardcoded:30a-fallback` position rows since the 22:49:38 reload (9
  historic remain, last entered 21:46:26) across 86 watcher polls in the
  window — fallback death measured on the operator db, not just fixtures.
  **Dark-until-flip stands (intended):** all enabled strategies have
  auto_start=0 and launcher env keeps RECIPES_ENABLED unset → the next
  desk restart buys NOTHING from mig_edge until the user imports
  `artifacts/examples/mig-edge-v1.recipe.json` (draft flow) + enables +
  flips auto-start in the UI + relaunches with RECIPES_ENABLED=1.
- **38a close (2026-12-09):** `bun test` **203 pass / 0 fail** (501 expects,
  27 files) — re-measured live at close (twice; second run on the final
  tree). Baseline (37c) was 196/0 (474, 26); delta = +7 tests / +27 expects
  / +1 file (`tests/strategy-attribution.test.ts`), fully accounted. `bun run build` 1.67 MB. Boot smoke: side desk
  WEB_PORT=3100 (pidfile parked/restored, live desk PID 6509 untouched,
  :3000 /health ok throughout): `/health` ok, `Scheduling Gamma evaluator
  (every 30s)`, gamma tick; Telegram 409 poll-conflict while both desks run
  = known-benign (single-bot token, one getUpdates consumer). **38a IS LIVE
  (measured):** desk hot-reloaded (last `Scheduling Gamma` line 19:46:26,
  swarm.log.1 — final tree live); day file `tape-2026-12-09.sqlite` holds
  **14 attributed decision rows** (125 total; count grows with ticks —
  `strategy_id=recipe:committee_v1`, all DEFER/PRUNE: the 37c conviction
  ceiling 0.7137 means no live gamma BUY expected while Twitter is dark,
  see open thread) and operator `positions` gained
  `strategy_id='hardcoded:30a-fallback'` (1 row, entered 19:13:15; `/book`
  by_strategy shows it as a winning trip). Backtest transport verified
  end-to-end: `bun src/tape/backtest-worker.ts recipe:mig_edge_runner_delay
  6 0` → 4s (was ~190s, see Deviations) and the JSON result carries
  `strategy_id`. Live `/book` groups by strategy: none=1597 trips (= 1604
  NULL positions minus 7 open), plus recipe buckets and the sentinel.
  `recipe:committee_v1` is NOT in operator strategies.db — import is a user
  action via the UI; PMS loadRecipeById-miss ⇒ env exits, attribution only
  until 40a.
- **37c close (2026-12-09):** `bun test` **196 pass / 0 fail** (474 expects,
  26 files) — re-measured live at close. Baseline (post-37b ops) was 186/0
  (441, 25); delta = +10 tests / +33 expects / +1 file
  (`tests/alpha-heuristic.test.ts`), fully accounted. `bun run build` 1.67 MB.
  Boot smoke: side desk WEB_PORT=3100 (pidfile parked/restored, live desk
  untouched): `/health` ok, `Scheduling Gamma evaluator (every 30s)`, gamma
  tick (`queue candidates=0`), zero error lines. Live desk PID 6509 alive on
  :3000 throughout. **37c IS LIVE (measured):** the desk runs `bun --watch`
  on this checkout and hot-reloaded at 13:09:10 when the scorer landed —
  last `Calling LLM` log line 12:57:16, ZERO since; post-reload alpha ticks
  store heuristic verdicts (DISSENT batch 13:09:10, beta FAIL follow-through
  13:10:10 healthy, WCSR social-unknown DISSENT 13:20:10). Watcher lesson
  (locked-caution adjacent): ANY src edit on this checkout live-reloads the
  desk — treat edits as deploys; the 37b-era “37a-3 not live until
  restart”-style claims need a reload check (`Scheduling Gamma` line count
  in swarm.log.1) before being written.
- **Ops re-verify (2026-12-09, post-37b, no phase):** suite now **186 pass /
  0 fail** (441 expects, 25 files) — delta from the 37b baseline (172/0, 391
  expects, 23 files) = +8 `tests/logrotate.test.ts` +6 `tests/tape-prune.test.ts`,
  fully accounted for. `bun run build` 1.67 MB. `bun build src/tape/index.ts`
  compiles (tape entry, rotation wired). Live state: desk PID 6509 watch-mode
  `/health` ok; tape PID 51 `/dev/tape/status` ok; pidfile held. Disk: /home
  **87%, ~60 G free** after the tape retention fix (was 100%/3.6 G).

- commit: the **38b close commit is HEAD** at next open (`git rev-parse
  HEAD` — the close sequence ended with ledger-amended pushes, so no literal
  is recorded here; rev-parse IS the check; suite at that tree: 212/0, 547,
  28 files).
- `bun test`: **172 pass / 0 fail** (391 expects, 23 files) — re-measured
  live at 37b close. Ledger baseline was 167/0 (376 expects, 22 files);
  delta = +5 tests / +15 expects / +1 file (`tests/rules-cut.test.ts`),
  fully accounted for by this phase.
- boot smoke re-verified at 37a-3 (side desk on WEB_PORT=3100 with the
  pidfile temporarily parked; live daemon PID 7 untouched, pidfile restored,
  side process dead, port 3100 free): `Scheduling Gamma evaluator (every
  30s)`, gamma tick (`[GAMMA] ... queue candidates=0`), `/health` =>
  `{"ok":true}`. `bun run build` succeeds (1.66 MB bundle).
- 37b boot smoke re-verified the same way (side desk WEB_PORT=3100, pidfile
  parked/restored, live desk PID 5420 untouched): health ok, gamma tick,
  `/ingredients` serves with rule_triggers/rule_actions GONE, and
  `/strategies` lists all **7 operator rows** under the cut schema —
  real-data proof old recipe_json loads post-cut. 37b code NOT live on the
  running desk until the user restarts (harmless: schema strip is
  backward-tolerant, recipes still OFF via launcher env).
- CAUTION: live daemons run against this checkout. Never push a red boot.
  **Live state (updated 2026-12-09 02:12):** the desk (old PID 7) died
  ~01:55:28 mid-tick (clean stop, no crash trace, no relaunch — consistent
  with a kill whose companion restart never fired). Architect restarted it
  detached: `setsid nohup bun --watch src/index.ts >> swarm.log 2>&1 &`
  (PID 4027 → 5420; relaunched 03:46 after the /dev/restart repro — that
  route is defective, see Open threads) — /health ok, gamma ticking, tape
  never stopped (PID 53).
  **The 37a-3 watcher fix IS live now.** Recipe matching still OFF: every
  shell on this box inherits `RECIPES_ENABLED=0` from the open_terminal
  supervisor env (PID 1); `.env=1` cannot override it (dotenv). Enabling
  recipes = explicit `RECIPES_ENABLED=1 bun …` launch or supervisor fix,
  see Open threads.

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
  narrative refs; gates on liq_usd/holders/top10/creator_status only),
  and no web UI surface reads alpha fields either — alpha's ONLY consumer is
  gamma's conviction formula + organicity veto. Social/organicity become
  opt-in *recipe ingredients* in 40a; absent = not checked (the `v == null`
  pattern).
- **Committee ordering is unchanged by the heuristic:** Alpha still runs on
  its tick and feeds watchlist rows; only the scorer inside
  `alphaEvaluateNarrative` is swapped. `LlmClient.ts` stays (web/ai.ts
  assistant imports it); `web/ai.ts` itself is NOT in the removal scope.

- **Rules CUT (2026-12-09, 37b, measurement-gated per the 37b prompt's own
  rule):** the `rules` recipe field is removed from schema, compiler,
  ingredients catalog, ai.ts prompt, and the editor UI. Evidence: 0/7
  authored strategies use it; `evaluateRules` has ZERO production callers;
  primitive audit shows 3 of 4 actions have NO executor verb (`set_aside`,
  `transfer`, `pause`; `resize` at best partial via buy/sell delta) — no
  clean 1:1 mapping, so WIRE fails both conditions. Tolerance mechanism
  (stated per prompt): zod's DEFAULT strip — `rules` becomes an unknown key,
  silently dropped on parse; existing recipe_json rows keep loading
  (verified live: all 7 operator rows via /strategies on side desk);
  pre-37b compiled blobs may still carry `rules` — inert extra key on
  hydrate. `src/rules/engine.ts` + `test/rule-engine.test.ts` KEEP as a
  dormant tested primitive (no importers; the only "half-dead" surface is
  gone — the engine is honestly labeled skeleton). Re-add only with a
  locked decision + executor verbs first.

- **Fallback death (2026-12-08, user):** the nameless hardcoded path in
  `MigrationEdgeWatcher` (`tradeSize = 0.75`, `MIN_LIQUIDITY`/`MAX_LIQUIDITY`
  consts, used when no recipe enabled) is pre-recipe-engine legacy. It becomes a
  real named strategy `mig-edge-v1` in `recipes.db`. It is **not** auto-enabled
  on restart. Auto-start is a per-strategy option (`strategies.auto_start`);
  if none auto-start, the desk boots **dark** (fail-closed). Never magic-trade.
- `recipes.db` is gitignored → fresh db = zero strategies = dark desk. By design.
- Existing invariants stand: code owns money, one executor, one exit engine
  (`PositionManagerService`), tape append-only, ElizaOS off the hot path.
- **Config is the control plane; .env is bootstrap-only (2026-12-11, user):
  the desk is a PRODUCT, so every operator-facing setting must be configurable
  from the web UI — API keys, wallet, model endpoints (recipe / strategy /
  backtest help), ingestion flags, risk, exits. Locked shape: (1) ONE config
  layer — ConfigService over `config_settings` — with boot precedence
  **env default → persisted override**, so .env keeps working as first-run
  defaults and never fights the UI afterwards; (2) a **secret class** in the
  schema (write-only inputs, GET returns "set" + masked tail, secret values
  NEVER logged and NEVER carried on `configUpdated`, deletion requires an
  explicit clear action — measured at the design: the logs are UNTRACKED at
  HEAD since 36b-2, so the leak risk is not git diffs but operator log-paste /
  support screenshots + the `Updated K = V` line shipping a secret to whoever
  reads the UI); (3) **/setup wizard** as the organized place —
  Connection (RPC, wallet pubkey, WEB_TOKEN), Model (base URL, model name, key,
  a TEST CONNECTION probe, and a model choice for recipe / strategy /
  backtest-help), Wallet (pubkey + address + balance read-only, private key
  write-only), Data feeds (GMGN/Birdeye/RugCheck keys + the INGEST_* toggles),
  Run mode; (4) the dry-run switch lives in the **header** as an always-visible
  mode pill ("what is this desk doing right now" is a first-class question) —
  clicking LIVE opens a confirm naming size, network, mode and the wallet
  address, with an explicit "type LIVE" step for the paper→live direction.
  Consequences recorded: `llm_*` (settings.db) is absorbed into the same layer
  (its per-request hot-read pattern is the template); restart-required knobs
  get a labeled RESTART PENDING badge rather than a silent exception; the
  RECIPES_ENABLED boot gate becomes a UI switch with a reconciler (39d-3),
  which also deletes the two-line `=1`/`=true` footgun at the root (boot read
  via cache = persisted UI value wins; hot flip is the reconciler's). Two
  sub-decisions of this one were ASKED and **USER-LOCKED 2026-12-11**: (a)
  dry-run precedence = env `DRY_RUN` stays as a **fail-closed FIRST-RUN seed**
  ("Option one. Fail closed first run seed"), NOT retired and NOT an
  always-wins ceiling; (b) secrets **stay in env until /setup exists** ("Keep
  in env until /setup exists") — 39d-1 ships the secret CLASS + flags only,
  39d-2 ships the write path. Do not reopen either.
- **39d-2 four per-key decisions (ASKED and ANSWERED in-session 2026-12-11,
  entered into Decisions by the 39d-2 architect review — do not reopen):**
  (1) the five 39a orphan ConfigKeys → **DELETE all five** (not wire);
  (2) the settings.db `dry_run` dropdown → **RETIRE** (header pill is the
  single source; the row survives as historic data, zero readers); (3) the
  two operator `llm_*` rows → **MIGRATE into the plane** (plane-wins from
  then on, settings.db rows kept historic, never deleted); (4) Data feeds
  → **STATUS ONLY, no copies** (the wizard shows where each value actually
  rests — `source: plane|env|unset` — and writes go to the plane; nothing
  is ever copied plane→env or env→plane, and readers that still boot from
  env carry the RESTART PENDING badge instead of a fake hot promise).

## Current phase: 39e — kill-or-wire the three knobs + /ui lockout — **CLOSED green 2026-12-13**
(suite **296 pass / 0 fail**, 951 expects, 35 files; build **1,715,414 B** =
new byte-exact baseline; anti-vacuity BOTH halves re-measured with the FINAL
test files, **0/8 pre-fix vs 8/8 phase**; deploy-proof quartet at
**23:46:27** causal; operator plane re-measured at exactly **4 rows** after
FOUR measured leak events / **14 rows** (2+2+10, clarified at review); live
desk **PID 20469** PAPER/DARK, never restarted by this phase). **39d-4
architect review PASSED 2026-12-13** — 296/0 (951, 35) + 1,715,414 B
re-measured; expect-BALANCING verified independently (818−83+88+128=951,
standalone file counts 88 and 128); anti-vacuity import-RED re-run + a
RE-DERIVED 5-RED probe 0/5 pre-fix → 5/5 phase; rpc_url credential proven
absent from the entire live summary (0 `alch_` hits); boot identity + 13 hot
keys + PID/pidfile verified. Review CORRECTED three claims in the ledger:
the (e) "XMLHttpRequest" gap was INVENTED and hid the real one (**`/ui`
itself 401s once a WEB_TOKEN exists — operator lockout; Hono ordering
probed with this repo's own copy** → 39e item 2a), the leak count was
events-vs-rows, and the recurring "STATUS.md was CRLF" belief is FALSE
(every blob = 0 CR; repo is uniformly LF; autocrlf unset; the belief came
from a tool escaping \r\n in its own error text — the review injected 4 CR
bytes doing exactly that and stripped them, live demonstration). The
operative NEXT-PROMPT is **39f** at the foot of this file (39e CLOSED
green 2026-12-13; its prompt stays below verbatim for the architect review
diff). UPDATE 2026-12-22: 39f CLOSED green (322/0, 1,134, 37; build
1,719,167 B new baseline) — the operative prompt for the NEXT phase is
**40a** at the foot of this file, OPERATIVE — the 39f architect review
PASSED 2026-12-22 (all close claims re-measured at `d1899c0`: 322/0 (1,134,
37) + standalone fixture 17/115 = exact delta + build 1,719,167 B byte-exact
+ anti-vacuity 1 pass / 16 fail re-run in a fresh worktree at `4f5f8d7` with
the final fixture → 17/0 here; quartet causal 06:46:37 with boot_at_ms
1797921997840 = 06:46:37.840 ≥ newest src 06:46:37.7062; PID 7 == pidfile;
plane 4 rows AFTER the review's own suite run, HALT 0, SLIPPAGE operator row
intact at 50; /ui served == disk 169,424 B with 45 `await deskFetch(` sites
(the 46th occurrence is the declaration, the 39e pin's own counting rule);
live /settings ships all 12 keys at the .env values incl. the DISAGREEING
trio 4/20/0 = deviation (h) boot-identity proof; matcher DARK, PAPER, caps
0.07/2/0.5; all 7 repoint-class authority sites verified on-plane at HEAD,
old constructor writes measured GONE). 2 ledger corrections applied: the
TES:204 line cites in deviation (a) + the 39a JITO row (post-39f site is
:207; the phase's "re-grepped" claim was remembered not grepped) and the
"17 touched files" miscount (= 19). No scope or behavior defect found;
deviation (b) ship-all-four ratified. The 39f prompt stays verbatim above it for the review diff. UPDATE 2026-12-23: 40a CLOSED green (355/0, 1,227, 39; build 1,724,418 B new baseline) + architect review PASS 2026-12-23 — the operative prompt for the NEXT phase is **40b** at the foot of this file (its header carries the review findings the builder must consume). Review re-measurements at `cc46b46`: suite 355/0 (1,227, 39) + standalone 23/76 + probe 10/14; build 1,724,418 B byte-exact; anti-vacuity REPRODUCED (worktree at `d1899c0`: fixture import-RED `compilePlan not found` + probe 0 pass/10 fail → 10/0 here, zero pre-fix greens); deploy-proof quartet causal 03:15:51, boot_at_ms 1797995751428 ≥ newest src 03:15:51.2937; PID 7 == pidfile; live plan_json column present (additive migration ran on the operator db); plane 4 rows + HALT 0 + recipes 7 rows before AND after the review's own suite runs; settings.db mtime 2026-10-29 = truly untouched; watcher executeBuy GONE (comment-only hits), setCandidatePlan live at :503; 0 PENDING_ALPHA log lines since 03:15; 13 touched files, 0 secrets, CR 0. 3 LEDGER CORRECTIONS: probe expects 17→14 (the +93 delta still balances via +3 edited-contract expects); the renorm-string "real arbiter passes" attribution (all 6 live hits were PROBE rows — mechanism live-verified instead by 16 post-door traversals 03:15:52–05:08; the close's 02:17:24 example predates the door deploy); the probe-residue cleaned/verified-0 claim (2 PROBE journal rows still live at review — review deleted them, journal now 10,748, verified 0). Deviations 40a (a)–(f) ALL ratified — the plan-host census correction, dual-default seams, queue widening, one-tick non-consolidation, and the honest BUY-half fixture-only proof. UPDATE 2026-12-23: 40b CLOSED green (380/0, 1,353, 40; build 1,734,431 B new baseline) + architect review PASS 2026-12-23 — the operative prompt for the NEXT phase is **40c** at the foot of this file (DRAFT header now satisfied; regenerate from the review findings below). Review re-measurements at `c5ea2ba`: suite 380/0 (1,353, 40) + standalone plan-sweep fixture 25/126 = EXACT delta, zero contracts edited; build 1,734,431 B byte-exact; anti-vacuity fixture import-RED REPRODUCED (`Cannot find module '../src/gamma/policy.ts'` at `cc46b46`); the throwaway sweep probe was NOT committed (40b precedent) but its core claim was RE-DERIVED LIVE: direct worker run, test_holders_high, 6h, plan_buy_threshold=0.2 -> arbiter {buy:8, defer:5, prune:22, no_facts:123} — discriminating through the shipped formula; ONE formula home verified structurally (policy.ts sole definition; evaluator re-exports the SAME object; replay imports it; zero weighted-formula hits outside policy.ts — one stale COMMENT at AlphaEvaluator:156, harmless); paT seam honors the operator env EXACTLY (.env overrides only PA_VWAP_DEFER_RATIO, absent from the bundle, still env-read both paths; five bundle fields == env.ts defaults; evaluator omits paT -> env fallback intact); operator store opens READONLY for replay facts (:190); boot quartet causal 16:55:15, boot_at_ms 1798044915493 ≥ newest .ts 16:55:15.358, the index.html-ONLY edit 16:55:47.922 legitimately exempt (served fresh: served==disk byte-identical, pending_eval x2, deskFetch pin 45 holds); PID 48228 == pidfile, --watch posture + fd1->swarm.log.1 verified (the PID-7 change is a recorded DEVIATION with its own restore proof, honest); /desk/* + /swarm/* same-handler parity live, pending_eval body == store count == 0, UI retired-word count 0; operator dbs plane 4 / HALT 0 / recipes 7 / journal 10,805 stable across the review's own suite runs. 2 REVIEW CORRECTIONS applied: the "all 7 operator recipes carry compiled plans" census claim (blob-level: 2/7; fallback NOT boot-identity-only) and the PROBE%-column ambiguity in the close + 40c baseline (the row lives on SYMBOL; mint-prefix query counts 0). Deviations 40b (a)–(e) ALL ratified — compat aliases over re-opening 4 closed fixtures, size not invented, flat override keys, plan-conditional arbitrate, explicit paT bundle. The 40c draft's backfill item is now MORE important, not less: 82% no_facts measured live (123/207 clocks no_facts in the review's own 6h run). UPDATE 2026-12-24: 40c CLOSED green (401/0, 1,426, 41; build 1,738,541 B new baseline) — the operative prompt for the NEXT phase is **40d** at the foot of this file (the 40c prompt stays verbatim above it for the architect review diff). The 40c close carries FOUR deviations (a)-(d) — the beta transcription (no pure seam existed in a 172-line network loop), the 8C mirror keyed on payload links (replay cannot know if Twitter was dark), the MIN_LIQUIDITY default hardcode (no config stack in the tape process), and PA-unavailable mode for derived rows (the dex snapshot 100%-PRUNEs on the strict vetoNoBars bundle — measured 119/119 at open) — plus the dynamic-import nuance: the desk process caches backtest.ts after ai.ts's first sample_tape call, so post-edit replay changes need a desk re-exec (or worker spawn) to take effect IN THE DESK PROCESS; the worker path always runs current code. UPDATE 2026-12-24: the 40c architect review **PASSED** — **40d is OPERATIVE** at the foot of this file. Review re-measurements at `52a09cf`: suite 401/0 (1,426, 41) + standalone tape-facts fixture 21/73 = EXACT delta, zero contracts edited (the re-export claims PROVEN: `alphaEvaluateNarrative` whitespace-normalized BYTE-IDENTICAL to the pre-40c evaluator function — 5,527 chars both sides — and `mapDexPairToMetrics` identical, 968 chars both sides; old tests import through the old paths and stay green); build 1,738,541 B byte-exact; beta drift-pin literals verified against the LIVE evaluator (:41-42 confidenceRatio 0.95 / rugcheckScore/2000) and BETA_LADDER constants pinned by the fixture; MIN_LIQUIDITY floor == .env == schema default 10000 (deviation (c) honest); anti-vacuity fixture import-RED REPRODUCED at `c5ea2ba` (`Cannot find module '../src/tape/replayFacts.ts'` 0 pass/1 fail) AND the behavioral claim re-derived INDEPENDENTLY both ways in a review worktree with `.backup`-made db copies (the close's WAL lesson re-confirmed the hard way: naive empty .eliza -> 'recipe not found'): pre-fix {buy:7, no_facts:127, NO derived key} vs phase tree {buy:130, no_facts:0, derived:128} — 0->100% coverage, and the review's OWN 4-point sweep on the live store (234 clocks) discriminates exactly as claimed: 0.2 -> buy 130 n 130; 0.99 -> 0; beta+alpha off -> 0; w_alpha 1/0 -> 0; desk>derived>no_facts precedence source-pinned at backtest.ts:520-537 (factsMap first, derive only on undefined); `derived` additive on all three return shapes (:387/:593/:614) + verbose done line; deploy-proof boot-graph argument ACCEPTED — quartet causal 23:58:11, boot_at_ms 1798070291053 >= newest BOOT-GRAPH .ts PriceActionService 23:58:10.927, and the later replayFacts 00:36:27 edit is genuinely NOT boot-graph (ai.ts:185 dynamic import is the only in-desk edge; worker spawn always current); PID 48228 == pidfile, fd1 -> swarm.log.1, PAPER/DARK, pending_eval 0; operator dbs plane 4 / HALT 0 / recipes 7 / PROBE-on-symbol 1 stable across ALL review runs (suite + in-tree 4-point worker sweep + worktree runs), zero leaks; served==disk, deskFetch 45. 2 LEDGER CORRECTIONS: touched-file count 7->8, and disk 25G->20G (96%) — re-measure df before ANY 40d sweep. Deviations 40c (a)-(e) ALL ratified: the beta transcription is the honest risk call (drift pin verified live) with the proper seam queued as 40d-2; the queried-zero-quiet encoding + verbatim 8C mirror are the only honest read of an unobservable bearer; PA-null is MEASURED (119/119) not assumed; recompute-on-read beats a cache-table. 40d FINDINGS: metricsFromBars has NO pure home — it lives in PriceActionService (:540) which statically imports the RW watchlistService singleton at :5 — so 40d option (a) MUST extract it (40c pattern) or import ONLY the already-pure priceAction/candleFeatures.ts helpers; the tape process cannot import PriceActionService itself (the census lesson is recorded in replayFacts and holds). Journal 10,859 at review (~10,818 baseline drift normal). UPDATE 2026-12-24: **40d CLOSED green** (410/0, 1,458, 42; build 1,739,267 B new baseline) — the operative prompt for the NEXT phase is **40e** at the foot of this file (the 40d prompt stays verbatim above for the architect review diff). 40d shipped the DECISION, not the bar-aggregator: measurement killed option (a) — the honest pre-entry window yields >= 21 bars for 0/156 clocks (every clock dies in min-bars DEFER; only lookahead bars discriminate the candle gates) — so derived rows stay gate-light and the arbiter now AUDITS PA input strength (`arbiter.pa_modes` bars/snapshot/none, conservation-exact, live worker proof bars=13 snapshot=3 none=142). ONE ledger correction: the deskFetch pin was stale at 45 — measured 46 at 52a09cf/c5ea2ba/765eba5 AND served==disk; pin is 46 going forward. UPDATE 2026-12-25: the 40d architect review **PASSED** — **40e is OPERATIVE** at the foot of this file (findings embedded there). Review re-measurements at `55c5741`: suite 410/0 (1,458, 42) + standalone pa-coverage fixture 9/28 — the +32 delta balances EXACTLY via the 4 expects the documented 40c toEqual-narrowing added (28+4=32); build 1,739,267 B byte-exact (new 40e baseline); classifyPaMode census = sole definition, reuses shipped isBarsSource, arbiter-owned (replayFacts carries NO classifyPaMode use and NO audit key); pa_modes additive on all three return shapes (:414/:637/:663); deploy-proof census re-run ZERO static edges outside src/tape/; the live worker proof RE-DERIVED on today's 6h window (193 mints): buy=131 defer=5 prune=18 no_facts=0 derived=129 + pa_coverage bars=14 snapshot=2 none=138 (verdicts=154) — conservation 14+2+138==131+5+18 EXACT, JSON carries pa_modes, derived rows all none, desk rows split bars/snapshot; anti-vacuity reproduced in a review worktree at 52a09cf: fixture import-RED `Export named 'classifyPaMode' not found` 0/1 + pre-fix arbiter keys ['buy','defer','derived','no_facts','prune'] — NO pa_modes — vs the phase tree's object carrying it; operator dbs plane 4 / HALT 0 / recipes 7 / PROBE-on-symbol 1 stable across the review's suite + worker + worktree runs; CR 0, 0 secrets. Deviations 40d (a)–(c) ALL ratified — (a) is the MODEL of a measurement-decided prompt: the implementer's hidden trap (pre-entry bars never reach min-bars for fresh pairs) was invisible until measured and 0/156 killed option (a)'s fork risk BEFORE code; (b) strictly stronger than the prompt's phrasing (desk rows can be PA-blind too — provenance is the wrong axis for THIS audit); (c) full-shape-pin evolution follows the 40a precedent. LEDGER META-CORRECTION (see the close-entry note above): 40d's own deskFetch correction moved a pin that was never stale — the fixture pins `await deskFetch(` = 45 (GREEN), and 46 is the raw grep counting the function DECLARATION; '46 going forward' would have sent 40e's UI work chasing a phantom. Pin stays 45 (await-prefixed). INCIDENT (operator-reported 2026-12-25, root-caused by this review, FIXED here): the whole desk UI was DEAD for 12 days — no live-desk data, every tab dead, ALL form factors (mobile is where it was NOTICED, not the cause; curl + node reproduce). Root cause: index.html:2592 — the Dev-tools restart help text (landed 39d-4 `5e2eea2`, 2026-12-13) writes `desk's` with an UNESCAPED apostrophe inside a single-quoted JS string → SyntaxError → the ENTIRE ~124 KB inline script never parses → zero handlers, zero loads. The ENGINE was never the problem: desk PID 48228 healthy, /health + /desk/status + /strategies all serving. The suite stayed green throughout — the UI has NO parse check, and the deskFetch grep-pin counts text regardless of parse validity (a green suite coexisted with a dead UI for 12 days). Fix: one char, `desk\'s`; verified `node --check` PARSE-OK on BOTH disk and SERVED copies, served==disk byte-identical, full suite re-run 410/0 (1,458, 42), plan-sweep pin 45 green, build UNCHANGED 1,739,267 B (html is not boot-graph — served fresh, NO restart needed; operator: hard-refresh the phone). Since this review ships a one-char CODE fix, `git log -1 -- src` now equals THIS review's sha — 40e's open check is against it. 40e's flags now REQUIRE an inline-script parse-check for UI-touch phases. The section below
is this phase's OPENING record, kept
verbatim for provenance — every "re-measure at open" instruction in it is
answered by the close entry under ## Last verified green. The opening record
follows below, exactly as this phase was handed it:
(39d-3 review PASS 2026-12-12: 278/0 (818, 34) + 1,713,594 B re-measured;
anti-vacuity BOTH halves reproduced (import-RED + 0/5 probe → 5/5 GREEN);
deploy-proof quartet at 22:29:52 causal; 38c scope pin untouched; live
watcher-lifecycle + hot-flip markers verified. Review adds: rpc_url shows
the raw Alchemy credential to any LAN GET (mask-vs-auth decision folded into
39d-4 item 1); the drafted prompt's "badge TRUE" claim was stale — both
connection badges are honestly false; the 21:44 hot-ON flip was transient BY
DESIGN (fixture row deleted → env authority restored → desk dark; do not
chase it). Prior: 39d-3 **CLOSED green 2026-12-11 + review PASS** — shipped: `
src/services/ConfigReconciler.ts` (the first live consumer of
`configUpdated`: reschedules the beta/alpha loop, restarts the
position-check loop through its shipped stop()/start(), drives the
INGEST_* watcher register/start/stop lifecycle keyed on `spec.source`, and
flips recipes through `bootAutoStart()` so 38c's auto_start scoping
survives the hot path), the effective-value getters (`effectiveSolRpcUrl` /
`effectiveWebToken` / `effectiveSecret`), call-time RPC + feed-key readers in
5 engine sites + 3 Birdeye watchers, `POST /setup/connection` (RPC host +
WEB_TOKEN editable, empty = keep, token tail-only echo, plane validator), a
per-request auth middleware over the effective token (lockout-safe: an
empty/cleared row falls back to .env), the Run-mode affordances (live
recipes toggle + Apply-restart with a boot-marker proof), and both 39d-2
review honesty threads closed live (the boot log prints the EFFECTIVE plane
endpoint; the Model card carries {set,tail,source}). Every remaining
`restart_required` badge is now per-field honest: feeds/keys/rugcheck/flags
and BOTH connection fields report false because every engine reader is
call-time (live-measured on production: the web_token card answers
  restart_required:false), and the one remaining honesty gap is a CLIENT
problem, not a badge problem — the browser UI sends no Authorization header
at all (thread + plan row 39d-4). — Prior: 39d-2 **CLOSED green
2026-12-11 + review PASS** (252/0, 728, 32, build 1,701,610 B; four locked
decisions verbatim; anti-vacuity 17/18 RED with the lone pass named;
settings.db mtime 2026-10-29 proves rows kept). Prior: 39d-1 **CLOSED green
2026-12-11 + review PASS** (234/0, 650, 31, 1,691,112 B). 39d-1 shipped:
persisted-override boot load (`ConfigService.init()` awaited at boot), the
secret CLASS (5 flags + redaction everywhere), dry-run single source BOTH
directions, `POST /swarm/dryrun` + header PAPER/LIVE pill, KILL_SWITCH hot,
RECIPES_ENABLED boot gate on the cache. Prior: 39a CLOSED green + review
PASS (knob audit + 3 wiring fixes). 38c CLOSED green + review PASS (2
numeric corrections); 38b CLOSED green + review PASS-with-defect (P1 closed
by 38c); 38a CLOSED green + review PASS; 37c CLOSED green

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
- [x] **37a-2**: gate drift closed. `src/recipes/predicates.ts` (NEW):
  generic engine — `predicatesFromGates` (gate→predicate map),
  `evalGatePredicates` (compare/skip/fail-closed semantics, dependency-free,
  injectable `log` so backtest never pulls the desk logger stack),
  `buildBacktestGateFacts` (tape→gate-field facts at the gate moment),
  `GATE_FACT_KEYS` map, `TAPE_ONLY_FIELDS` = {nuke_ratio, vol_1h},
  `LEGACY_HANDLED` (field:op pairs owned by FilterConfig — pair-granular so
  unhandled ops like `liq_usd eq` fall to the engine instead of vanishing).
  compile.ts: gates[] → `predicates` on CompiledRecipe (FilterConfig still
  populated identically). schema.ts: gates share the zod-refined
  `GatePredicateSchema` (gte/lte/eq require a value). RecipesEvaluator:
  typed `CandidateFacts` (any-index dropped; +pool_created_at_ms/
  pool_age_sec/vol_1h/source_clock_ms), predicate loop after the legacy
  filter block, `gate_unavailable:<field>` logged ONCE per candidate.
  Watcher: `poolCreatedAtMsFromItem` (created_timestamp, sec/ms heuristic)
  on poll + recheckPending + PendingItem + maybeBuy forwarding (its old
  whitelist silently dropped the new fields — found by test design).
  Backtest parity: nuke_ratio joined in `collectRecentClocks` (graceful
  fallback for pre-19A day files), entry SELECT in `getTicksForMint` gains
  vol_1h_usd + pair_created_at_ms, predicates run over tape facts at the
  same gate moment. db.ts: blob now persists predicates + entry_delay_sec +
  size_sol (see Deviations); `hydrateCompiled` recompiles legacy blobs from
  recipe_json — no db migration needed. UI/LLM honesty: ingredients.ts +
  web/ai.ts descriptions per the table (pool_age live; nuke/vol
  "backtest-enforced, NOT enforced live yet"); no pickers removed.
  Review verdict: PASS on mechanism; **one defect → 37a-3** (pool_age unit +
  clock, see "37a-2 architect review").
- [x] **37a-3**: pool_age clock fixed. `poolCreatedAtMsFromItem` deleted
  (unit bug + token clock, per review); `pool_created_at_ms := completeMs`
  on the poll facts path AND recheckPending (`item.completeTimestamp`);
  parity comment kept. `tests/pool-age-clock.test.ts`: 4 fixtures driving
  shipped `poll()`/`recheckPending()` with a synthetic GMGN item (token-clock
  decoy) + fetch stub, asserting the CandidateFacts shipped `maybeBuy`
  forwards (DEV-PROCESS v1.2 mapper-fixture rule; operator db never
  written). First fixture run caught recheck facts omitting `source_clock_ms`
  → entry_delay inert on that path → fixed (see Deviations). 167/0,
  boot smoke clean.
- [x] **37b**: rules decision = **CUT** (locked above). Removed from
  schema.ts (default-strip tolerance), compile.ts (pass-through + type),
  ingredients.ts (rule_triggers/rule_actions), ai.ts system prompt, editor
  UI (section + 6 functions + calls + summary + CSS). Engine + its 5 tests
  kept dormant. Fixtures: tests/rules-cut.test.ts (5) — legacy rules key
  parses+strips (incl. old sub-shape, junk, null), compile ignores it,
  hydrateCompiled tolerates legacy blob, catalog honest. 172/0, boot smoke
  clean, 7 real rows load.
- [x] **37c**: alpha heuristic scorer — `alphaEvaluateNarrative` is now a
  PURE deterministic function over SocialTelemetry: llmComplete call + prompt
  string deleted from `src/evaluators/AlphaNarrativeEvaluator.ts`
  (LlmClient.ts + web/ai.ts untouched — assistant unaffected). Every
  threshold derives from the deleted prompt's own COMMITTEE DECISION
  GUIDELINES and ships in one exported block (`ALPHA_HEURISTIC`, no magic
  numbers in bodies; full table under Deviations). 8C social-unknown DISSENT
  kept verbatim (loop level, `used_fallback: true`); DEFER survives as two
  heuristic branches (thin data / borderline); trade-verb DEFER retired
  (generator cannot emit verbs; fixture asserts). narrativeCategory emitted
  from the prompt's fixed value set (AI_AGENT|MEME|CULTURE|UTILITY|WEAK —
  consumers = watchlist `alpha_category` column + logs only, audited).
  Fixtures: tests/alpha-heuristic.test.ts (10) driving the SHIPPED exported
  function; gamma's locked formula mirrored READ-ONLY in the test for the
  acceptance assertion (0.72 BUY clears with strong beta; organicity <0.35
  veto path; determinism = byte-equal JSON over two runs). 196/0, boot
  smoke clean.
- [x] **38a**: strategy attribution — gamma BUYs + every tape decision row
  carry `recipe:committee_v1` (COMMITTEE_STRATEGY_ID; seed JSON in
  artifacts/examples/, exits={} ⇒ zero exit-behavior change, draft-import
  only); watcher fall-through named `hardcoded:30a-fallback` (was
  undefined); tape `decisions.strategy_id` additive (CREATE + PRAGMA-guarded
  ALTER + index, append-only honored); backtest results carry strategy_id
  (all 3 return shapes) — join verified live via /book by_strategy +
  backtest-worker 4s. Bonus in-phase fix: `migrationGrid.main()` import
  guard (imports were paying ~185s + stdout pollution per call — worker
  4s now). Fixtures: tests/strategy-attribution.test.ts (7) on shipped
  paths (Bun mock.module semantics documented under Deviations). 203/0
  (501 expects, 27 files), boot smoke + live reload measured (sentinel
  position + 13 attributed tape rows). 40a replaces the committee anchor
  with per-recipe EvaluationPlans.
- [x] **39d-1**: config-plane foundation + mode pill (39d design,
  user-locked decisions honored verbatim). **(1) Persisted-override boot
  load:** `ConfigService.init()` (NEW) re-reads `config_settings` AFTER
  env seeding — a persisted row WINS; rows failing their key's validator
  are rejected to env default with a loud warn; unknown rows counted stale
  and ignored; a FRESH plane seeds `DRY_RUN_MODE` from env **and persists
  the seeded choice** (locked precedence addendum); awaited at the top of
  `index.ts` main() before every consumer (interlock, crash recovery,
  TES, PMS, web). Mechanism: **constructor db-injection seam**
  (`new ConfigService(() => db)`) — the pattern the 38c review endorsed;
  precedence fixtures run on temp dbs, operator plane untouched.
  **(2) Secret class:** 5 ConfigKeys declared (`GMGN_API_KEY,
  BIRDEYE_API_KEY, OPENAI_API_KEY, TELEGRAM_BOT_TOKEN,
  SOLANA_PRIVATE_KEY`), all `secret:true`, defaults EMPTY — NO operator
  value moved (user-locked "keep in env until /setup"); redaction holds on
  EVERY surface: success log, `configUpdated` event payload (pre-fix
  shape carried the raw value), `getAll()` GET-mask ("set" + secret flag),
  tg `/set` echo. A synthetic secret proved absent from captured console
  output + events in the fixture. **(3) Dry-run single source:** the
  phase-0C memoized ceiling is DEAD — `isDryRun()` is now the pure
  first-run seed (`seedDryRunMode`: either-truthy → PAPER; both-explicit-
  false → LIVE; missing/unparsable → PAPER; disagree → PAPER + seed-time
  warn, kept from 0C, no longer a lifetime lock). The executor owns one
  mapper — `tradeExecutionService.paperMode()` = cache read — used by
  executeBuy/executeSell/position filters; app `/swarm/status` + `/desk`
  mirror THAT mapper; tg (`/dryrun`, `/pnl`, balance prefix), PMS, MEW,
  CrashRecovery, interlock all read the cache. Both directions flip with
  NO restart through the shipped route; the 39a mirror fixture updated to
  the new truth (see Deviations). **(4) `POST /swarm/dryrun`** (explicit
  boolean only; garbage → 400) + **header mode pill** (`index.html`):
  PAPER green dot / LIVE red pulsing (deliberate asymmetry), LIVE→PAPER
  immediate, PAPER→LIVE opens a modal typed-LIVE confirm whose fields
  (max size / RPC host / wallet address) come from the ENGINE via `/desk`
  (`address`, `max_trade_size_sol`, `rpc_host` — new wallet fields).
  **Carries:** 39b-3 KILL_SWITCH hot (`risk.killSwitchOn()` = cache ∪ env
  fail-safe OR, no restart; interlock additionally REFUSES live boot while
  on — parked-thread decision honored); 39b-4 boot-load half of finding B
  (above). Boot gate: `index.ts` RECIPES_ENABLED now reads the cache
  (seed accepts `1`/`true` — `seedRecipesEnabled`; live-hot flip stays
  39d-3). Fixture `tests/config-plane-39d1.test.ts` (12): precedence ×5,
  seed-table ×1, secret-flags ×1, secret-redaction ×1, routes both
  directions ×3, kill-switch hot ×1. 234/0 (650, 31), build 1,691,112 B,
  live-desk evidence above.
- [x] **39d-3**: hot-reload reconciler — `src/services/ConfigReconciler.ts`
  (NEW, the FIRST live consumer of `configUpdated`; measured: that event had
  ZERO subscribers in src before this phase, and the subscription seam is
  `configService.on("configUpdated", cb)` over a private EventEmitter — there
  is NO `onConfigChange` method and NO exported `ConfigChangeEvent` type, the
  payload is an inline `{key, value}` and carries the DISPLAY value for
  secrets, so the reconciler re-reads the cache rather than trusting the
  payload). **(1) Reconciler:** on start it OWNS the beta/alpha cadence —
  index.ts's boot `setInterval` for that loop is gone (its handle was never
  cleared, so a hot change moved only the watchers, never beta/alpha); the
  reconciler arms the timer itself (`runBeta`/`runAlpha` default to
  `evaluateBetaContract`/`requestAlphaTick`, injectable for fixtures), so
  exactly one owner holds it. index.ts keeps the gamma 30s interval and the
  one-shot post-ingest ticks unchanged. It reschedules on
  `INGESTION_INTERVAL_MS` and restarts the
  position-check loop on `POSITION_CHECK_INTERVAL_MS` **through the shipped
  `positionManager.stop()/start()` seam** (no re-implemented interval),
  reconciles the INGEST_* flags through the watcher lifecycle (register →
  start / stop → unregister, keyed on `spec.source`), and flips
  `RECIPES_ENABLED` through `recipesEvaluator.bootAutoStart()`/`stopMatching()`
  — NOT `startMatching()` — so 38c's auto_start scoping survives the hot path.
  Every path is driven by a fixture that fires the SHIPPED `set()`→emit path,
  with injected seams (`IngestionManager`/`RecipesEvaluator`/position loop
  injectable) so a fresh reconciler instance never schedules against the live
  singletons. Boot order: `ingestionManager.start()` → `applyAll()` →
  `reportBootDivergence()`, i.e. plane-wins reconciliation runs AFTER the
  env-snapshot ctor + boot watchers, and a divergence logs a loud WARN
  (deviation-free by measurement, not by hope). `restart()` is the one-line
  watcher seam (`restart() { this.scheduleNext(); }`) added to all 9 watchers
  — a re-arm, NOT an extra immediate fetch, because `start()` polls
  immediately and the change event is not a fetch. **(2) Watcher registration
  moved off the env snapshot:** the registration key is unified on
  `spec.source` (3 watchers' `.name` disagreed with their source id —
  birdeye_new/ds_latest/mig_edge — so the reconciler could never find them;
  grep-proved ZERO external consumers of the key, and the boot banner now
  prints source ids). **(3) Plane authority without boot drift:** the 7
  `INGEST_*` descriptor defaults were RESEED from `env → the engine's own
  registry default` (`flagSeed()`), because the hardcoded plane defaults
  DISAGREED with SOURCE_REGISTRY (`INGEST_DEXSCREENER_LATEST` "true" vs spec
  "false"); measured live on the first post-39d-3 boot: the plane authority
  silently registered 3 watchers the operator runs OFF (the divergence WARN
  caught it: `birdeye_new/ds_latest/birdeye_trending register+start`). After
  the fix the 21:41:42 boot matches pre-39d-3 EXACTLY
  (`enabledWatchers:[ds_boost, ds_profile, mig_edge]`, no WARN). **(4)
  Effective values + call-time readers:** `effectiveSolRpcUrl()` /
  `effectiveWebToken()` / `effectiveSecret()` (plane non-empty wins, else the
  exact env fallback); **4** boot-time `new Connection(getSolanaRpcUrl())`
sites (wallet.ts, CrashRecovery, TradeExecution, ContractForensics) became
per-call connections so an RPC-host edit lands without a relaunch (a
`connection()` accessor, one Connection per call — accepted trade,
recorded). The 5th, `WalletMirrorService:24`, was LEFT boot-order ON
PURPOSE: the service has ZERO importers (measured), so converting a dead
class to the plane would fake coverage; it is the knob-thread below
instead. Same for a dangling `getGmgnApiKey` import the key swap left in
`MigrationEdgeWatcher` (0 call sites — removed; the unused-import scan over
every touched file found only pre-existing names after that). the 3 Birdeye watchers read their key per-use
  via a getter (was a ctor field snapshot); GMGN was already per-poll. New
  plane keys: `SOLANA_RPC_URL` (env-seeded) + `WEB_TOKEN` (empty-seeded —
  the plane owns a secret only once written, the lockout rule). **(5)
  `POST /setup/connection`:** whitelist `rpc_host`/`web_token`, empty string =
  leave unchanged, plane validator rejects garbage (400), token response
  carries ONLY the tail, the field is editable (the 39d-2 read-only badge is
  gone). **(6) WEB_TOKEN hot + lockout-safe:** the auth middleware resolves
  `effectiveWebToken()` PER REQUEST, so a plane write moves the gate live and
  clearing the row falls back to `.env` — the plane can never strand the
  browser on a box where the token lives in env; `WEB_TOKEN` joined the
  secret class so its displayValue is "set" and its value never reaches the
  `configUpdated` payload, a log line, or a GET body. Its card reports
`restart_required:false` (live-measured) — honest FOR THE ENGINE, and the
review should note the adjacent hole this phase EXPOSES but does not fix:
`index.html` sends no `Authorization` header anywhere (measured: 0
occurrences), so the instant a token exists the existing UI 401s. A
pre-existing client gap, not a badge to fudge (thread + plan row 39d-4). **(7) Run-mode affordances:** recipes became a
  live toggle writing `RECIPES_ENABLED` through the now-repointed `POST
  /settings` (pre-fix that key 400'd = the toggle had NO write path), and the
  one-click restart is a UI affordance over the ALREADY-SHIPPED `POST
  /dev/restart` + a new `boot_at_ms` marker the button polls (a NEW boot is
  proof, never a promise) — measured `/dev/restart` first as the prompt
  demanded. **(8) Both 39d-2 review honesty threads closed live:** the boot
  log now prints `LLM configuration (effective)` with the PLANE endpoint
  (production reads `url:http://ollama:11434/v1, source: plane (LLM_BASE_URL/
  LLM_MODEL)`; pre-fix it printed the env arceus host while the plane won),
  and the Model card's api_key carries `{set, tail, source}`. **(9) Honest
  badges everywhere:** the `/setup/feeds` blanket `restart_required:true` and
  the feeds-section blanket are now `false`, birdeye + gmgn + rugcheck are
  per-field false (their readers are per-use), the 5 flags are false
  (reconciler live, measured on production), and the UI copy no longer
  promises "until the reconciler lands". 39d-1's `getBooleanSafe`/`
  getNumberSafe` fail-safe directions untouched. Fixtures:
  `tests/config-reconciler-39d3.test.ts` (21) + `tests/probe-39d3-antivacuity
  .test.ts` (5, kept in the suite as the independent behavioral probe).
  278/0 (818, 34), build 1,713,594 B, anti-vacuity: fixture import-RED +
  probe 0/5 at 99eee67 (5 named REDs) / 5/5 on the phase tree, live evidence
  under Last verified green.
- [x] **39d-2**: /setup wizard + absorb llm_* + repoint dead inputs (four
  user-locked decisions honored verbatim: DELETE ×5 orphans, RETIRE the
  dry_run dropdown, MIGRATE the 2 llm rows, feeds STATUS-ONLY no copies).
  **(1) Orphans dead:** the 5 keys left `ConfigKey` + `DEFAULT_CONFIG` +
  the tg `/config` panel; `get()` throws for them; a legacy persisted row
  is STALE at init (ignored + counted, boot survives). **(2) Absorb:**
  `configService.migrateLlmSettings(legacyRead?)` runs at boot AFTER
  `init()` (index.ts, non-fatal on error): copies `llm_base_url` /
  `llm_model` / `llm_api_key` → `LLM_BASE_URL` / `LLM_MODEL` /
  `OPENAI_API_KEY` (secret class), plane-wins, idempotent (second run =
  all skipped, rows untouched), summary reports KEYS only, secret value
  never reaches the console (fixture captures the shipped logger during
  migrate+init+set). LIVE absorb measured on the operator desk: plane
  gained exactly the 2 operator rows; settings.db rows kept as historic.
  `ai.ts` now reads the plane per-request (its hot-read pattern was
  already right; zero `getSetting` imports remain there). **(3) Repoint
  + whitelist:** POST /settings = legacy-key list (`virtual_wallet_sol`,
  `rebuy_cooldown_sec`) + repoint map (max_trade_size_sol→MAX_TRADE_SIZE_
  SOL, default_tp_pct→TAKE_PROFIT_PCT, default_stop_pct→STOP_LOSS_PCT,
  default_clock_sec→**new plane key EXIT_CLOCK_SEC**, llm_base_url→
  LLM_BASE_URL, llm_model→LLM_MODEL, llm_api_key→secret OPENAI_API_KEY);
  unknown keys → 400 NAMING them (pre-fix: silent junk). Engine side
  pinned HOT where readers exist: `risk.maxTradeSizeSol()` follows the
  cache (env fallback), EXIT_CLOCK_SEC feeds PositionManagerService via
  `getExitClockSec` seed. **(4) Split-brain dead (39b-6):**
  `INGESTION_INTERVAL_MS` readers — IngestionManager ctor banner, beta/
  alpha loop (index.ts), MigrationEdgeWatcher (`getNumberSafe` + env
  fallback), DexScreener boost/profiles intervals, AlphaNarrativeEvaluator
  clock — all go through the cache now. **(5) /setup surfaces:**
  `GET /setup/summary` (five engine-sourced sections; secrets are
  `{set,tail,source}` — never raw; feeds show `plane|env|unset` honestly),
  `POST /setup/model/test` (reuses `llmComplete` per-call overrides — the
  39a-verified seam — endpoint-agnostic contract pinned by fixture),
  `POST /setup/feeds` (feed keys + INGEST_* flags + `rugcheck_url`→
  RUGCHECK_API_URL; garbage → 400). Setup TAB in the UI (nav tab + panel
  + switchTab wiring), dry_run dropdown RETIRED from the modal, RESTART
  PENDING badges on boot-order fields (RPC host + WEB_TOKEN are
  read-only until 39d-3 writes them; feeds apply next launch). **(6)**
  RUGCHECK_API_URL joined the plane as a plain URL key (see Deviations
  (a)). Fixture `tests/setup-plane-39d2.test.ts` (18): orphans ×3,
  absorb ×5 (precedence/idempotence/no-secrets-in-logger/fresh-box),
  engine-hot ×3, whitelist+overlay ×4, /setup surfaces ×3. 252/0 (728,
  32), build 1,701,610 B, anti-vacuity 17/18 RED at 37921aa (the 1 pass
  = masking-invariance, correct), live evidence under Last verified
  green.
- [x] **40c**: tape-facts backfill — replay conviction coverage 18% ->
  full-corpus. `src/tape/replayFacts.ts` re-scores mints the desk never
  evaluated from the tape's OWN data (gmgn migration payload + the entry
  tick): beta = the shipped evaluator's three-ladder branches over payload
  renounced/top10/liquidity fields; alpha = the SHIPPED 37c scorer over
  tape-derived telemetry (platform breadth from twitter/telegram/website,
  queried-zero-quiet encoding, verbatim 8C social-unknown mirror, DEFER ->
  NULL storage parity); PA = null (deviation (d): derived rows replay
  PA-unavailable — the dex snapshot PRUNEs 100% on vetoNoBars, measured).
  Pure homes extracted VERBATIM with re-exports at old paths (40b policy.ts
  precedent, forced by the WatchlistService RW-open at import): `src/alpha/
  heuristic.ts` + `src/services/priceAction/dexPairMetrics.ts`. backtest.ts:
  provenance desk > derived > no_facts, additive `arbiter.derived` counter
  on every return shape. Live proof: same 6h window pre-fix {buy:11,
  no_facts:114} -> post-fix {buy:126, defer:4, prune:28, no_facts:0,
  derived:117}; 4-point sweep discriminates (0.99 -> 0; toggles-off -> 0;
  w 1/0 -> 0). Fixture tests/tape-facts-backfill-40c.test.ts (21/73):
  source-census one-home pins + import-line ZERO-desk-runtime pin + beta
  drift pin vs evaluator literals + mapper-level realistic-payload tests +
  end-to-end counter conservation (buy+defer+prune == derived with the desk
  store absent). 401/0 (1,426, 41), build 1,738,541 B NEW BASELINE, 0
  pre-existing tests edited. Deviations (a)-(d) recorded below.
- [x] **40d**: PA bar-assembly DECIDED by measurement — option (b) shipped
  (gate-light + coverage audit); option (a) (tick->bars->metricsFromBars)
  REJECTED with numbers: honest pre-entry window [clock, clock+delay=5m]
  yields >= 21 bars for 0/156 clocks — every clock would die in min-bars
  DEFER before one real candle gate fires (discriminating EMA/peak/VWAP
  splits needed post-entry bars = lookahead). Shipped: `classifyPaMode`
  (ONE home in backtest.ts, reuses the shipped isBarsSource) +
  `arbiter.pa_modes {bars,snapshot,none}` additive on every return shape +
  verbose pa_coverage line + the decision record in replayFacts.ts (with
  re-open condition: entry delay > ~21 bar-periods, or multi-pass replay).
  Audit is arbiter-owned, never producer-self-reported (pinned). Live proof:
  worker 6h run `pa_coverage bars=13 snapshot=3 none=142 (verdicts=158)`,
  conservation exact, derived rows all `none`, desk-facts rows classified
  by their real PA input. Fixture tests/pa-coverage-40d.test.ts (9/28);
  one documented contract evolution in the 40c fixture (full-shape toEqual
  narrowed to 40c fields, full pin moved forward). 410/0 (1,458, 42),
  build 1,739,267 B NEW BASELINE. Deviations (a)-(c) recorded in the 40d
  close record.
- [x] **39a**: web-only knob audit — full decision table below ("39a
  knob audit"). Three shipped one-line fixes (the prompt's "wiring exists
  + broken" class): /swarm/status `dry_run` now mirrors the executor gate
  (`isDryRun() || configService DRY_RUN_MODE`) instead of raw
  `DRY_RUN==="1"` (UI showed "Live" on a paper desk — measured); ai.ts
  sample_tape import path `../../tape→../tape` + real return shape (was
  permanently `Cannot find module` — reproduced live); ConfigService
  `logger` binding (set() threw ReferenceError AFTER mutating cache+DB —
  Telegram /set always "failed" while succeeding). Fixture:
  `tests/web-knob-wiring.test.ts` (4) driving the shipped routes via
  `app.request`. 222/0 (580, 30), build 1.68 MB NEW BASELINE, live-desk
  evidence on both web fixes (see Last verified green).
- [x] **38c**: auto_start scope holds at the per-candidate load — the
  evaluator REMEMBERS its load scope (`requireAutoStart` instance field):
  `bootAutoStart()` sets true, `startMatching()`/`restartMatching()` clear it
  (explicit operator start = full enabled set, shipped 38b semantics
  unchanged), `evaluateCandidate()` threads `this.requireAutoStart` into
  `reloadEnabled`. Default instance scope = unscoped (a bare
  `new RecipesEvaluator()` behaves as pre-38c — the recipes-evaluator.test.ts
  shape stays green). `reloadEnabled` remains the ONE visibility point (38b
  rationale stands); the count and the per-candidate load can no longer
  disagree. Composition fixture (`tests/auto-start-scope-composition.test.ts`,
  6 tests) drives bootAutoStart + shipped evaluateCandidate together against a
  temp db — the v1.2 seam the two 38b halves each missed. 218/0, build 1.67
  MB, live side-desk proof at the flip (see Last verified green). Closes the
  38b-review P1 open thread.
- [x] **38b**: fallback death + auto_start — `maybeBuy` buys ONLY through a
  matching enabled recipe (matcher off / zero enabled → `reason=no_strategy`,
  fails → per-recipe reasons; `tradeSize = 0.75` const and the
  `hardcoded:30a-fallback` sentinel WRITER deleted — string stays in fixtures
  + ledger for historic rows); `strategies.auto_start INTEGER NOT NULL
  DEFAULT 0` via PRAGMA-guarded additive ALTER in `getDb()` (live operator db
  migrated by hot-reload, measured); boot = `bootAutoStart()` loads ONLY
  enabled+auto_start=1 (scoped in `loadEnabledRecipes({requireAutoStart})` —
  one visibility point, see Deviations); manual `/swarm/start` keeps the
  full enabled set (explicit override); UI: auto-start toggle on strategy
  rows + `POST /strategies/:id/auto-start` + `auto_start` in GET +
  `auto_start_count` in `/swarm/status`; seed `artifacts/examples/mig-edge-v1.recipe.json`
  (draft import, mirrors the deleted fallback: liq 25k-100k, holders 500,
  top10/creator present, entry_delay 300, size_sol 0.75 = CONVICTION scale,
  exits={} ⇒ env exits). MIN_LIQUIDITY/MAX_LIQUIDITY/MIN_HOLDERS KEPT —
  measured readers are the legacy watchlist-INSERT filters (poll +
  recheckPending), 40a deletes. 38a sentinel fixture retargeted (fall-through
  now asserts NO buy). Fixtures: tests/no-strategy-no-buy.test.ts (9) —
  temp dbs via `RECIPES_DB_PATH` + `?query` fresh db.ts instances. 212/0
  (547, 28), boot smoke + live reload measured (see Last verified green).

## 37c close review (2026-12-09, in-close audit per DEV-PROCESS v1.2)

- **PASS.** Diff = 2 files (`src/evaluators/AlphaNarrativeEvaluator.ts`
  rewrite + new `tests/alpha-heuristic.test.ts`); no Decisions touched —
  gamma formula untouched (`synthesizeCommitteeSignals` unmodified, verified
  in diff), LlmClient/web-ai retention honored, 8C DISSENT literal kept.
  Close claims re-verified: 196/0 (474 expects, 26 files) vs baseline 186/0
  (441, 25) — delta +10/+33/+1 fully accounted by the new fixture file;
  build 1.67 MB; side-desk smoke (health, gamma schedule + tick, zero
  errors); live desk 6509 never touched. Determinism mechanism-checked:
  scorer body reads only `token` + `telemetry` — no clock, no random, no
  network, no module state.
- **38a load-bearing measurements RE-TAKEN this close:** `executeBuy(`
  production call sites = exactly **2**: `GammaConsensusEvaluator.ts:136`
  (5-arg — the optional `strategyId` at `TradeExecutionService.ts:679` is
  never passed ⇒ gamma BUYs persist `strategy_id = undefined` via
  `addPosition(..., strategyId)` at :766) and
  `src/services/ingestion/MigrationEdgeWatcher.ts:458` (already forwards
  `strategyId` — 37a-2 path, keep green).

## 37c architect review (2026-12-09, post-close; 468a529 audited)

- **PASS on mechanism + decisions.** Diff = 2 src-ish files + tests + ledger;
  `alphaEvaluateNarrative` is pure over (token, telemetry) — no clock, random,
  network, or module state (mechanism-checked in the diff); `synthesizeCommitteeSignals`
  untouched (locked formula honored — renormalization stays 40a's); 8C
  social-unknown DISSENT kept verbatim; LlmClient + `web/ai.ts` retained, so the
  recipe assistant still has its LLM. Threshold table ships named + exported,
  every value traced to the deleted prompt's own guidelines. Fixtures meet the
  v1.2 wiring bar: they drive the SHIPPED scorer, and mirror gamma's locked
  formula so "clears 0.72" is asserted, not assumed.
- **Close claims re-verified independently:** `bun test` 196/0 (474 expects,
  26 files) — delta +10/+33/+1 fully accounted; `bun run build` 1.67 MB; tree
  clean, pushed; `GET /health` => ok. **"LLM off the hot loop" claim verified in
  the live log:** last `Calling LLM` 12:57:16, reload marker 13:09:10, **0**
  `Calling LLM` lines after 13:09:10 (59 before) while alpha ticks kept storing
  verdicts. Scorer arithmetic cross-checked by hand against a live verdict: log
  `narrative=0.392295887` == 0.4·(1/3 platforms) + 0.3·0.50 dark-neutral +
  0.2·(0.13/3 accel) + 0.10 buy-pressure, exactly.
- **MEASURED CONSEQUENCE (not a defect): while Twitter is dark, gamma BUY is
  unreachable on conviction ALONE — reachable only via the +0.10 PA dip-boost.**
  Deployment reality: `.env:42` carries `# TWITTER_BEARER_TOKEN=`
  (commented), so `SocialEvaluator` logs `twitter skip: NO_BEARER` and every
  candidate gets `twitterQueried=false` (measured 4× since 06:56). The scorer's
  `!queried` branch therefore ALWAYS returns DISSENT at `conf 0.50` (by design:
  honest about unknown chatter). Ceiling arithmetic: max dark-mode narrative =
  0.4+0.3·0.5+0.2+0.1 = **0.85** ⇒ alpha term 0.85·0.50 = 0.425; best beta term
  = 1.0·0.95 = 0.95 ⇒ max conviction `0.45·0.425 + 0.55·0.95` = **0.7137 < 0.72**
  (`GammaConsensusEvaluator.ts:334`, hardcoded literal — no env override). Short
  by 0.0062. The 8C fallback is lower still (narr 0.25·conf 0.35 ⇒ ceiling 0.648).
  Measured live: 13/13 post-37c alpha verdicts are DISSENT (narr 0.25–0.58, conf
  0.35/0.50); pre-37c the LLM stored 50 PASS at conf 0.95 *without* Twitter data.
  So the heuristic is strictly more honest and, as a side effect, removed the
  committee path's route to BUY confidence on scores alone.
  SOLO-CONVICTION IS NOT THE WHOLE STORY: `finalScore` also takes a +0.10 dip-
  entry boost (capped 0.95) when PA comes from a bars source — and bars ARE on
  here (`.env:69 PA_GMGN_OHLCV=true`; Birdeye off at :68). With the boost,
  0.7137+0.10 = 0.8137 clears 0.72. Precise claim: dark-Twitter BUY requires the
  dip-boost (i.e. an in-zone pullback + buySell>1.3 + vwapRatio 0.95–1.10) — it
  can no longer fire on momentum/strength alone. The boost has fired **0** times
  in the visible window (0 `dip entry zone` lines), so the practical effect today
  is the same: no BUYs. Rewriting it as plain "unreachable" would have been an
  overclaim — this correction is the review catching its own framing.
- **Materiality, honestly bounded (and weaker than it first looked):** zero
  `Decision: BUY` in the whole visible window (from 04:51). Measured conviction
  distribution — **LLM era** (pre-13:09): 48× 0.00 (hard-vetoed/PA-blocked before
  scoring), max ever **0.52**; **heuristic era** (post-13:09): 5× 0.00, 0.65×3,
  0.59. So the LLM's 50 stored PASS-at-0.95 never came anywhere near 0.72 in
  practice — downstream vetoes/PA stopped them — and observed conviction actually
  went *up* after 37c. Nothing observable regressed; the finding is purely about
  the **shape of the reachable set**: with chatter unknown, dark-Twitter
  candidates now top out inside the DEFER band (0.48–0.72) and can only cross
  into BUY via a dip-boost entry, never on strength alone. The ceiling bites when
  the desk starts trading candidates that pass PA cleanly.
- **Not scope for 38a.** Resolution is a user/deployment choice, three
  legitimate options (see Open threads): configure a bearer (restores real
  chatter evidence → PASS band opens); wait for 40a's per-recipe `buy_threshold`
  (the architecturally right home — policy in the recipe, not a literal);
  or re-tune `DARK_TWITTER_CONFIDENCE`. Do NOT quietly lower 0.72 as a patch —
  that re-opens a locked formula's input for taste.

## 37a-2 architect review (2026-12-08, post-close; 638a127 audited)

- **PASS on mechanism + decisions:** generic predicate engine matches the
  37a-1 locked table (`TAPE_ONLY_FIELDS` = {nuke_ratio, vol_1h}, unknown
  field fails closed with reason, no silent drops, FilterConfig behavior
  identical — `LEGACY_HANDLED` pair-granular skip is honestly recorded as a
  deviation); suite claims re-verified: 163/0, 359 expects, 21 files, tree
  clean, pushed; boot-smoke claims verified live (`/health` ok, tape up).
- **DEFECT (37a-3): `poolCreatedAtMsFromItem` unit bug + wrong clock**
  (`MigrationEdgeWatcher.ts:38–44`): threshold `946_684_800` (year-2000 in
  SECONDS) contradicts its own comment ("ms"); payload sends seconds (measured
  `created_timestamp` 1796765016, 10 digits). Post-2000 seconds never < the
  threshold ⇒ never scaled ⇒ `pool_created_at_ms` ≈ 1.79e9 ≈ Jan 1970 ⇒
  derived `pool_age_sec` ≈ 1.8e9 (57 years). Live effect: `pool_age_sec lte`
  always FAILS, `gte` always passes — silently wrong direction, not
  fail-closed. Zero test coverage (the 18 fixtures stub facts and never call
  the mapper — the gap the review exists to catch). No live damage today:
  recipe matching OFF.
- **CLOCK correction (amends the census source choice, measured):**
  `created_timestamp` is the TOKEN clock, not pool creation — pool−token gap
  n=900: median 6.4 min, p90 31.6 h, 27% > 1 h. The right clock is already in
  hand: `complete_timestamp` (the migration event) == tape
  `pair_created_at_ms` EXACTLY — n=400: median gap 0.0 s, 100% within 60 s —
  and the watcher already scales it correctly (`completeMs = ts * 1000`, :148).
  Tape's own convention is `pair_created_at_ms = complete_ts * 1000`, so
  basing the live fact on completeMs is **parity by construction**. Census
  table row "live source: created_timestamp" kept as historical record;
  37a-3 implements the correction.
- Consequence to expect: for mig_edge candidates, pool_age at gate ≈ elapsed
  since migration clock ≈ entry_delay (the delay gate already enforces the
  floor). `pool_age_sec lte` = "don't enter stale migrations" — sensible;
  `gte` ≈ redundant with delay. Document in 37a-3 tests, not in the UI yet.

## 37a-3 close review (2026-12-09, in-close audit per DEV-PROCESS v1.2)

- **PASS.** Diff matches the locked review fix exactly (mapper deleted,
  completeMs on both paths, parity comment kept); no Decisions touched.
  Close claims re-verified live: 167/0 (376 expects, 22 files), build 1.66
  MB, side-desk boot smoke (health + gamma tick + queue-candidates line),
  PID 7 untouched. The consequence clause above holds: fresh-migration
  pool_age at gate ≈ entry_delay elapsed — fixtures pin that semantics.
- **37b pre-measurements re-run at this close** (read-only): strategies
  census = **7 rows, 0 with non-empty rules** (column is `status`, NOT
  `enabled` — draft prompt's SELECT corrected); `evaluateRules` production
  callers = **0** (grep over src/ minus engine.ts, re-verified); engine
  path confirmed `src/rules/engine.ts`. Per the draft's own rule, zero
  users makes CUT the honest default unless the primitive audit changes
  the picture.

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
| 37a-2 | (done, review PASS w/ one defect) Gate drift closed: generic gate map (`predicates.ts`) is the ingredient mechanism; pool_age wired live; nuke/vol tape-only both sides; UI/LLM descriptions honest | UI promises = compiler enforces |
| 37a-3 | (done) pool_age clock fix: `pool_created_at_ms := completeMs` (== tape `pair_created_at_ms`, measured 0.0s median gap), unit heuristic deleted, watcher mapper covered by shipped-mapper fixtures; fixture run also fixed inert entry_delay on the recheck path | The WIRE-LIVE gate measures real pool age; live == tape parity |
| 37b | (done — CUT, see Decisions) `rules` removed from schema/compile/ingredients/ai.ts/editor; legacy key default-strips, 7 real rows verified loading; engine kept dormant | No half-dead contract in the editor |
| 37c | Alpha heuristic scorer replaces the LLM social-viability call (user-approved shape, see Decisions) | Buy path runs with zero LLM in the hot loop |
| 38a | (done) gamma BUYs carry the `recipe:committee_v1` anchor (draft-import seed, exits={} ⇒ zero exit-behavior change); watcher fall-through named `hardcoded:30a-fallback`; tape decisions.strategy_id additive + index; backtest results carry strategy_id; `migrationGrid.main()` import guard | Evidence layer attributes PnL per strategy (live-measured) |
| 38b | (done) fallback death — buys only via matching enabled recipe, `reason=no_strategy` otherwise; `auto_start` column + UI toggle + boot scoping; `mig-edge-v1` seed JSON (draft import) | Web UI is the desk's brain; dark ≠ default |
| 38c | (done, this commit) auto_start scope survives to the per-candidate load — evaluator remembers its scope; composition fixture drives bootAutoStart + shipped evaluateCandidate together; live side-desk proof at the flip | Dark boot stays dark at the recipes-on flip — the locked decision enforced at the load point that matters |
| 39a | Web-only audit: enumerate env-only knobs (`POSITION_CHECK_INTERVAL_MS`, slippage, daily-loss…), decide config-vs-UI each | Nothing important needs .env edit + restart |
| 39d-1 | **Config-plane foundation + the user-named switch** (locked decision above): boot precedence env-default → **persisted-override** (fixes recorded "persistence is a lie": config_settings written but never re-read at boot); schema **secret class** shipped IN THE SAME slice (redacted in the `Updated K = V` line, redacted on `configUpdated`, masked in every GET — measured: logs are UNTRACKED at HEAD since 36b-2, so the leak vector is operator log-paste/support screenshot + the UI event, not a git diff; precedence lets secrets live in the DB only once redaction lands); **dry-run single source BOTH directions** (persisted `DRY_RUN_MODE` wins, env `DRY_RUN` becomes a fail-closed seed only — kills the memoized one-way toggle the 39a table recorded; carries 39b-1) surfaced as an always-visible **header mode pill** with an explicit paper→live confirm naming size/network/wallet + typed "LIVE"; `KILL_SWITCH` hot via a cache read in risk.ts (carries 39b-3, the 39a "anti-safety" urgent row); `index.ts:205` RECIPES_ENABLED boot read moves to the cache (persisted UI value wins AT BOOT; the live flip is 39d-3) | A value set in the browser SURVIVES a restart and WINS over env; paper→live works live with a warning; no secret reaches a log line, an event, or a GET body |
| 39d-2 | **/setup wizard + absorb + repoint** (the "organized place"): Connection (RPC / wallet pubkey / WEB_TOKEN status), Model (base URL, name, key, TEST CONNECTION probe — the user's "model endpoint for recipe/strategy/backtest help"), Wallet (pubkey + address + balance, read-only), Data feeds (GMGN/Birdeye/RugCheck keys + INGEST_* toggles), Run mode; **absorb `llm_*` out of settings.db** (idempotent boot migration — its per-request hot-read is already the right pattern — then deprecate that store); repoint the 4 DEAD /settings inputs (max_trade_size_sol, default_tp_pct, default_stop_pct, default_clock_sec — all measured zero engine-readers) onto their real ConfigService keys + whitelist POST /settings (carries 39b-2); orphan-key decisions asked per-key (carries 39b-5); `INGESTION_INTERVAL_MS` split-brain unified (carries 39b-6); honest RESTART PENDING badges where 39d-3 hasn't landed | A stranger can run the whole desk from the browser; .env is bootstrap-only |
| 39d-3 | Hot-reload reconciler: consumers subscribe to `configUpdated` and reschedule (ingestion/alpha timers, position-check loop, watcher registration); `RECIPES_ENABLED` becomes a live-flippable UI switch (boot read already moves to the cache in 39d-1; the hot flip + watcher start/stop is here) — this is what finally deletes the `=1`/`=true` footgun's live half; one-click restart affordance; WEB_TOKEN hot-change lockout-safe story | Every value honored live; "restart required" mostly gone |
| 39d-4 | (done, this commit — **CLOSED green 2026-12-12**: 296/0, 951 expects, 35 files; build 1,715,414 B = new baseline; anti-vacuity both halves on the final files 0/8 pre-fix vs 8/8 phase; deploy-proof 23:46:27; plane back to exactly 4 rows after 4 measured leak events; live desk PID 20469 PAPER/DARK throughout; item 2 needed a SECOND pass after a structural parity test found a hand-list survivor — Deviations 39d-4 (i)) **Finish the hot-config promise** (the last honesty gaps 39d-3 exposed, all measured at its close): (1) browser token plumbing — index.html sends ZERO Authorization headers, so a WEB_TOKEN (env OR the new plane row) 401s the whole dashboard; one auth-attaching fetch wrapper + 401 re-prompt + the twice-typed write confirm (that card's restart_required:false is already true FOR THE ENGINE since 39d-3 — it is the CLIENT that cannot carry a token); (2) feed-flag plane-key PARITY — `INGEST_MIGRATION_EDGE`/`_DEXSCREENER_BOOSTS`/`_DEXSCREENER_PROFILES` have no ConfigKey (boot-only reconciliation, no event can ever fire) while `INGEST_DEXSCREENER_TRENDING_BULLISH` has a key + hot-set membership but is absent from FEED_FLAGS; seed the three from env/registry default (Deviation 39d-3 (a)) and re-prove boot identical; (3) `/dev/restart` posture — it re-execs the PARENT's argv with stdio:ignore, dropping `--watch` and the log redirect (killed the ledger's PID 13049): launch from a fixed command file or say so plainly; (4) `WALLET_MIRROR_INTERVAL_MS` — a knob with ZERO importers behind a live-looking tg `/config` line: resurrect the service or delete the knob + the line | A token set in the browser does not lock the browser out; every feed flag is writable AND hot; no knob ships without an engine |
| 39e | **(done, this commit — CLOSED green 2026-12-13**: 305/0, 1,019 expects, 36 files; build 1,716,759 B = new baseline; anti-vacuity import-RED 0/1 + probe 6/6 pre-fix → 0/6 phase; deploy-proof quartet 20:03:55 causal; plane restored to 4 rows after 2 measured leak events; live desk PID 20469 PAPER/DARK throughout; deviations 39e (a)-(c)) **kill-or-wire the three knobs 39a left (b)/urgent + the 2a auth surface**: MAX_DEPLOYED_SOL + MAX_DAILY_LOSS_SOL join the plane — env-seeded descriptors (boot byte-identical, live `/desk` proof), `getNumberSafe` readers HOT per `checkBuyRisk`, web inputs through the exported `SETTINGS_REPOINT`, `/desk` + Telegram display follow the engine; KILL_SWITCH got its WEB half — Run-mode toggle writes the plane key hot, `/setup/summary` now reports `killSwitchOn()` EXECUTION truth (env-trip can never render as "off"); item 2a: the auth-exempt set is EXPLICIT (`/ui` shell + `POST /setup/connection` adoption path) — the review's "pre-fix /ui 401s" premise did NOT reproduce (order luck; deviation (c)) and the measured lockout was the connection POST | The three 39a-listed knobs are web-wired with zero boot drift; a token set in the browser can always be set again from the browser |
| 39b | **SUPERSEDED at the 39d design (2026-12-11, user product direction)** — items carried: 1 dry-run→39d-1, 3 kill-switch→39d-1, 2 repoint→39d-2, 4 boot-load→39d-1 (precedence), 5 orphans→39d-2, 6 interval→39d-2; observability half (DEFER reasons, matching state) stays as **39c** | Full control + observability from :3000 — now by design, not by accretion |
| 39f | **(done — CLOSED green 2026-12-22 + architect review PASS 2026-12-22**: 322/0, 1,134 expects, 37 files; build 1,719,167 B = new baseline; anti-vacuity fixture 16/17 RED pre-fix at `4f5f8d7` → 17/0 phase; deploy-proof quartet 06:46:37.840 causal; plane 4 rows with ZERO leak events; live desk PID 7 PAPER/DARK throughout; deviations 39f (a)-(h)) **finish the (b)-rows + item-2 STALL_SEC + item-3 honesty** (operative prompt's census consumed verbatim): ALL 12 named knobs web-wired with zero boot drift — 6 input-only (SLIPPAGE, MAX_CONCURRENT, TRAILING_STOP, EXIT_ATR_K, STALE_POSITION_MIN, POSITION_CHECK_INTERVAL — hot plane readers pre-verified per the census, inputs ride the exported SETTINGS_REPOINT), 4 repoint-class (MAX_TRENDING across its 6 authority sites, MAX_TOP_TRADERS, MIN_LIQ Beta floor, JITO tip at TES:207 (39f review: :204 was pre-39f) — engine sites moved to `getNumberSafe(KEY, env)` FIRST, inputs second: the 39a FAKE class killed at the authority, not the card), 2 join the plane (POOL_DROP_PCT env-seeded 20==env; STALL_SEC declared in EnvSchema FIRST so the seed honors the operator's 0 — the 45s→off change shipped with the before/after measured live, item-2's own-decision rule; the prompt's "decide whether the four belong or DEFER honestly" resolved: all four shipped, no silent narrowing); item 3: bind prose tells the truth (127.0.0.1 is the BIND DEFAULT, not a middleware guarantee), the `/setup/connection` exemption is METHOD-strict + per-key-gated in-handler (rpc_host rewrite needs the bearer — the 39e review vector closed), the orphaned second bind `src/web/server.ts` + its `bun run web` script are DELETED, and the interlock refuse-live floor reads the plane with prose naming its source | Every (b)-row knob is web-manageable AND hot; every plane row moves the engine that used to read env; no comment in app.ts/interlock.ts lies about what the code does |
| 40a | **(done — CLOSED green 2026-12-23 + architect review PASS 2026-12-23:** 355/0, 1,227 expects, 39 files; build 1,724,418 B = new baseline; anti-vacuity fixture import-RED + probe 0/10 pre-fix at `d1899c0` → 10/10 phase; deploy-proof quartet 03:15:51.428 causal; plane 4 rows zero leaks; live desk PID 7 PAPER throughout; deviations 40a (a)-(f)) (locked decision above): `EvaluationPlan` in compiler (fact gates, beta toggle default-on, alpha ingredient on/off, conviction weights, buy_threshold, size, exits); plan-driven pipeline replaces `PENDING_ALPHA`-first state machine (`PENDING_EVAL`, beta-first, alpha conditional, gamma sole arbiter with renormalized weights); `mig_edge` watcher stops buying — feeds candidates; per-recipe weights/threshold consumed | One entry door; recipe = policy, gamma = signature |
| 40b | **(CLOSED green 2026-12-23 + architect review PASS 2026-12-23)** Follow-through: conviction-weight + threshold param sweep wired into backtest over the now-replayable path; UI editor exposes alpha/beta toggles + weights (retire `/swarm/*` vocabulary) | Tunable per-recipe policy from :3000, verified by replay |
| 40c | **(CLOSED green 2026-12-24 + architect review PASS 2026-12-24)** tape-facts backfill: replay conviction coverage 18% -> full-corpus via offline re-score through the shipped ingredient functions | Every sweep point meaningful on full-corpus tape |
| 40d | **(CLOSED green 2026-12-24 + architect review PASS 2026-12-25)** PA bar-assembly decision by measurement: (a) rejected (0/156 clocks reach min-bars pre-entry; lookahead-only discrimination), (b) shipped — arbiter-owned PA coverage audit (`pa_modes` bars/snapshot/none on every replay result + decision record) | Replay verdicts carry honest input-strength provenance; the (a) re-open condition is documented |

## 39a knob audit (2026-12-10; every row measured against HEAD at close —
greps + live-route probes; verdicts: **(a)** = UI-manageable today,
**(b)** = move to UI in 39b, **(c)** = stays env with reason, **FAKE** =
control surface exists but the engine never reads it, **DEAD** = key/input
with ZERO readers. Structural note: env.ts `env` is a parse-time SNAPSHOT
(36b-2 record) — writing process.env in-process changes nothing; only the
ConfigService cache is hot)

### A. Runtime knobs read via env.ts getters

| knob | defined | who reads it (file:line) | UI today? | verdict |
|---|---|---|---|---|
| MAX_TRADE_SIZE_SOL | env.ts:23 (dflt 0.5; live .env 0.07) | TradeExecutionService:700 via ConfigService (boot-seeded); risk.ts:109 getter LIVE per checkBuyRisk; AdminBot /config shows | settings `max_trade_size_sol` input → settings.db — **ZERO readers = DEAD input** | **(b)** 39b: wire the dead input to the engine (or delete it); engine truth = env + ConfigService cache |
| MAX_DEPLOYED_SOL | env.ts:24 | risk.ts:113 getter LIVE per checkBuyRisk | none | **(b) → WIRED 39e**: plane key (env-seeded), settings input, `getNumberSafe` reader HOT |
| MAX_DAILY_LOSS_SOL | env.ts:25 | risk.ts:117 getter LIVE | none | **(b) → WIRED 39e**: plane key (env-seeded), settings input, `getNumberSafe` reader HOT |
| KILL_SWITCH | env.ts:26 | risk.ts:121 getter LIVE per checkBuyRisk | none | **(b)** urgent — a kill switch needing .env edit + restart is anti-safety (snapshot means env can never hot-flip; needs a ConfigService-backed risk check) → **engine hot 39d-1 (cache ∪ env fail-safe OR); web half 39e** (settings toggle + summary execution-truth read) |
| SLIPPAGE_BPS | env.ts:27 (dflt 50) | TradeExecutionService:105/382/716 via ConfigService — **HOT** (per-trade cache read); Telegram /set works (post-fix) | no web input | **(b) → WIRED 39f**: settings input through the repoint; TES readers already plane-backed (input-only class) |
| DRY_RUN / DRY_RUN_MODE | env.ts:100 isDryRun() memoized | TES:718 `isDryRun() \|\| config DRY_RUN_MODE`; PMS:60 ConfigService only | settings `dry_run` dropdown → settings.db — **ZERO readers = DEAD input**; /swarm/status field was FAKE (FIXED this phase); AdminBot /dryrun toggles ConfigService | **(b)** 39b owns single-source: while env DRY_RUN=true the tg toggle is ONE-WAY (TES ORs the memoized env truth — can never go LIVE); the dead dropdown should become that switch |
| POSITION_CHECK_INTERVAL_MS | env.ts:85 (.env 5000) | PMS:40 via ConfigService — read ONCE at start() → **restart-required** (setter updates cache, timer never reschedules) | no web input | **(b) → WIRED 39f**: the reschedule half SHIPPED in 39d-3 (reconciler stop()/start() — the audit row's verdict was stale, pre-flight re-measured); 39f added the settings input, hot with no restart |
| TAKE_PROFIT_PCT / STOP_LOSS_PCT / TRAILING_STOP_PCT / EXIT_ATR_K / STALE_POSITION_MINUTES | env.ts:77–84 | PMS:189/200/197/191/93 via ConfigService — **HOT** per position check; recipe exits override per-position (PMS:95–280) | settings `default_tp_pct`/`default_stop_pct` inputs → **ZERO readers = DEAD** | **(b)** repoint the dead inputs at the ConfigService keys → **tp/stop/clock 39d-2; TRAILING/ATR_K/STALE inputs 39f** (input-only class: readers were already plane-backed) |
| EXIT_CLOCK_SEC | env.ts:81 | PMS:124 getter LIVE (recipe `clock_sec` overrides) | settings `default_clock_sec` → **ZERO readers = DEAD** | **(b)** |
| POOL_DROP_PCT | env.ts:82 (dflt 30; .env 20) | PMS:237 getter LIVE | none | **(b) → WIRED 39f**: joins the plane (env-seeded 20==env, live-proven), PMS reads `getNumberSafe` per check (HOT), settings input, tg exits card follows |
| CLOCK_SEC_MIG_EDGE | env.ts:90 | PMS:132 getter LIVE | none | **(c)** niche per-source override |
| STALL_SEC | **NOT in EnvSchema** (undeclared; env.ts:348 reads it anyway) | PMS:284 getter LIVE — measured: `.env:78 STALL_SEC=0` is NEVER read (key absent from snapshot) ⇒ getStallSec() returns the 45 fallback, stall exit ACTIVE though operator set OFF | none | **(b) + DEFECT** → **FIXED 39f** (decided + shipped with before/after measured live): declared in EnvSchema so the operator's 0 reaches the getter, plane key seeded from the SHIPPED getter, PMS reads hot; live after = stall 0/off (untagged-only delta — every live position is recipe-tagged) |
| INGESTION_INTERVAL_MS | env.ts:33 | SPLIT-BRAIN: watchers' scheduleNext via ConfigService (DexScreenerLatest:41/TopTrader:37/Trending:50/Phantom:34/BirdeyeNewListing:41) re-read per cycle = **HOT**; but index.ts:245 + AlphaNarrativeEvaluator:47 + IngestionManager:35 + Boosts:49/Profiles:45/MigrationEdge:74 use the env GETTER = boot-cold | no web input | **(b)** unify on ConfigService; today /set moves only half the cadences |
| MIN_LIQUIDITY_USD | env.ts:60 | BetaContractEvaluator:73 getter LIVE; ConfigService entry = **FAKE** (AdminBot /config shows it, engine ignores) | no web input | **(b) + FAKE → REPAIRED 39f**: Beta floor reads `getNumberSafe(MIN_LIQ, env)` per eval (HOT) — the plane row now moves the engine that used to ignore it; settings input added |
| MAX_TRENDING_TOKENS / MAX_TOP_TRADERS | env.ts:29/30 | getters LIVE per poll (DexScreenerLatest:97/Trending:107/Boosts:77/Profiles:72/BirdeyeNewListing:28); WatchlistService:114–115 boot-cache; ConfigService entries **FAKE** | none | **(b) → REPAIRED 39f**: all 6 authority sites (4 per-poll watchers + BNLW + WLS cap/trader fields → plane-backed accessors) now read `getNumberSafe(KEY, envGetter)` per call; inputs added; the FAKE verdict died at the AUTHORITY, not the card |
| WALLET_MIRROR_INTERVAL_MS | ~~env.ts:58~~ **DELETED 39d-4** | WalletMirrorService:47/50 — but the service had ZERO importers, so 39a's "getter LIVE per loop" described a loop NO boot ever started | none | **DEAD → deleted 39d-4** (service + key + descriptor + accessor + tg row; the stale `.env` row is stripped by EnvSchema and pinned inert by a fixture) |
| JITO_TIP_LAMPORTS / JITO_SELL / PRIORITY_FEE_MAX_LAMPORTS | env.ts:64–66 | TES:191 / TES:187 / jupiterApi getter LIVE; ConfigService JITO entry **FAKE** | none | **split 39f**: TIP (the 39e-review census surface, TES:207 post-39f; :204 was the pre-39f line — 39f review correction) **REPAIRED** — call-time `getNumberSafe` + settings input, FAKE verdict dead. JITO_SELL (no plane key, boolean) + PRIORITY_FEE_MAX_LAMPORTS (no plane key) stay **(c)** tx-plumbing — no key, no card, no lie (39f deviation (a)) |
| LOG_LEVEL + 11 LOG_LEVEL_* | ConfigService only | LoggerService:37/47 per-call getString = **HOT**; setters = AdminBot /config only | no web input | **(a)** via Telegram; web surface = 39b option |
| MAX_CONCURRENT_POSITIONS | env.ts:67 (.env 4) | TES:690 + WatchlistService:1239 via ConfigService = **HOT** | no web input | **(b) → WIRED 39f**: settings input (input-only class; readers already plane-backed; live /settings shows 4 == env) |
| TAPE_RETAIN_DAYS / TAPE_KEEPALIVE_HOURS / TAPE_DECISIONS | env.ts:86–88 | tape/filelist.ts:5, tape/recorder.ts:16, tape/pollers/dexscreener.ts:13, tape/decisions.ts:7 — getters, LIVE but in the **tape daemon** (separate process, separate snapshot) | none | **(c)** — desk UI can't hot-set another process's snapshot |

### B. ConfigService plane — structural findings

- **Boot seeding is one-way:** constructor seeds the cache from env getters;
  `config_settings` is WRITTEN by set()/setString() but NEVER read back at
  boot (grep: only WatchlistService.ts:328 CREATE). Persisted overrides die
  at every restart — the persistence is a lie until 39b loads it (live
  table today: DRY_RUN_MODE=true, SLIPPAGE_BPS=50 — the latter written by
  this phase's fixture).
- **ORPHAN keys (zero consumers anywhere; AdminBot /config LISTS them, so
  operators tune phantoms):** MIN_TRADER_PNL_USD (TopTraderWatcher never
  reads), MIN_NARRATIVE_SCORE (pre-37c LLM-era), ALPHA_EVAL_INTERVAL_MS
  (alpha loop actually uses INGESTION_INTERVAL_MS), RUGCHECK_MAX_SCORE
  (ContractForensics hardcodes its pass logic), MAX_TOP10_CONCENTRATION_PCT
  (top10 lives in recipe gates since 37a-2). Delete or wire — 39b decision.
- **set() partial-mutation defect FIXED this phase** (logger binding, the
  only ConfigService edit): cache.set + DB write landed, then the success-log
  line threw ReferenceError — AdminBot replied ❌ while state HAD changed.
  Measured pre-fix through the shipped service; fixture pins post-fix.

### C. settings.db plane (SettingsService — the /settings route's store)

| key | who reads it | UI today? | verdict |
|---|---|---|---|
| llm_base_url / llm_model / llm_api_key | ai.ts:167–169/247–249 LIVE per request | yes (masked GET) | **(a)** — genuinely works |
| virtual_wallet_sol | app.ts:883 LIVE (dashboard wallet) | yes | **(a)** |
| rebuy_cooldown_sec | MigrationEdgeWatcher:408 LIVE | yes | **(a)** until 40a (watcher buy death retires it) |
| dry_run | **nobody** | yes — DEAD input | **(b)** 39b wires it to the single-source decision or deletes the dropdown |
| max_trade_size_sol / default_tp_pct / default_stop_pct / default_clock_sec | **nobody** | yes — DEAD inputs | **(b)** repoint at the real engine knobs (table A) |
| POST /settings | accepts ARBITRARY keys, no whitelist — junk accumulates | — | 39b: whitelist per the merged key set |

### D. raw process.env plane (boot-order / secrets — all stay (c))

| knob | reader | verdict |
|---|---|---|
| RECIPES_ENABLED | index.ts:205 strict `=== "1"` at boot only | **(c)** master switch (open thread). **NEW: .env carries TWO lines — :26 `=1`, :58 `=true`** (dotenv first-wins, but the supervisor env `=0` beats both — measured in desk 6509's environ). A `true` here would NEVER enable boot — silent footgun; keep exactly one line, `=1`, when flipping. |
| WEB_PORT / WEB_HOST | index.ts:301–302, web/server.ts (bind) | **(c)** boot-order |
| WEB_TOKEN | app.ts:68 module scope (auth middleware) | **(c)** secret + boot-order (hot-toggle needs middleware refactor — 39b option) |
| TELEGRAM_BOT_TOKEN / TELEGRAM_ADMIN_CHAT_ID / TELEGRAM_TELEMETRY_CHAT_ID | index.ts:219–220, AdminBot ctor | **(c)** secrets |
| TWITTER_BEARER_TOKEN, BIRDEYE_API_KEY, GMGN_API_KEY, *_PRIVATE_KEY, JITO_AUTH_KEYPAIR | various getters | **(c)** secrets (never in diffs — invariant) |
| SOLANA_RPC_URL/RPC_URL interlock | getSolanaRpcUrl | **(c)** boot interlock |
| INGEST_* source flags (10) | IngestionManager:38 reads process.env per flag AT REGISTER (boot); ConfigService entries = **FAKE** (nobody reads flags from cache) | **(c)** boot-order: watchers register once; hot-toggle needs lifecycle work — 39b candidate |
| ELIZAOS_WEB_PORT / SHARED_ROOM | **zero consumers** (grep) | **DEAD** — retire from EnvSchema when convenient |

### E. Dead twins recorded (not touched)

- `src/utils/logger.ts` — ZERO importers; its `TELEGRAM_NOTIFICATIONS`
  configService key is read ONLY by this dead file (live LoggerService uses
  an instance flag). Dead surface.
- `src/execution/risk.ts` `getEnvNum` helper — unused (its exports are live).

### 39b implementation list (derived, priority order)

1. Single dry-run source of truth: `dry_run` dropdown → engine gate;
   ConfigService toggle stops being one-way (decide: retire env DRY_RUN or
   dropdown writes what the engine reads).
2. Repoint the 4 DEAD settings inputs (max_trade_size_sol, default_tp_pct,
   default_stop_pct, default_clock_sec) at their real knobs; whitelist POST
   /settings.
3. KILL_SWITCH as a hot UI/tg control (ConfigService-backed risk check).
4. Load persisted config_settings at boot (or stop persisting).
5. Delete/wire the 6 orphan ConfigKeys; unify INGESTION_INTERVAL_MS reads.
6. STALL_SEC schema declaration (behavior change — needs user sign-off);
   dashboard DEFER-reason work per plan row.

## Open threads (parking lot — discoveries, NOT scope)

### 40a close (2026-12-23)
- **CLOSED this phase:** the two-buy-paths split (Path B watcher-direct buy
  deleted; gamma signs every entry); the `?? 0.5` phantom-conviction class
  (renormalized over present scorers — the measured live class, 0 scored
  beta rows on BETA_PASSED); the alpha-races-beta block (ALPHA_FAILED now
  drains through beta instead of jamming the queue); the PENDING_ALPHA-first
  door (PENDING_EVAL shipped, legacy vocab accepted in every queue).
- **Committee anchor NOT deleted — deliberate:** `recipe:committee_v1` stays
  as the NO-PLAN fallback (locked rule: it stays "until every path has
  one"; measured at open, all non-mig_edge sources — ds_profile 2,230,
  birdeye_new 710, ds_boost 520, birdeye_trending 13 — still insert
  plan-less candidates). The 2715 "deletion line" is the header comment
  (rewritten to say exactly this); the row itself lives for 40b+ when
  non-mig_edge sources gain plans. It is ALSO absent from the live
  recipes.db (7 rows, none committee_v1) — attribution joins resolve to a
  nonexistent row for no-plan buys; importing artifacts/examples/
  committee_v1.recipe.json as DRAFT is an operator action, parked.
- **Hazard carried to 40b (re-confirmed, not re-measured):** the tape corpus
  is schema-heterogeneous for strategy_id (only tape-2026-12-09+ has the
  column; both readers open readonly — the ALTER never heals). The 40b
  sweep MUST PRAGMA-guard per file or scope attribution to 2026-12-09+.
- **UI gap (40b scope per the plan table):** index.html exposes NO plan
  fields (no beta/alpha toggles, no weights, no threshold, no size) —
  recipes authored from :3000 today always compile to PLAN_DEFAULTS; plan
  tuning is file/db-only until 40b. web/ai.ts tool prompts also predate
  the plan block (validate_recipe accepts a plan via zod now; the LLM
  prompt never mentions it).
- **Backtest plan-parity deferred honestly:** replay scores GATES + EXITS
  via the shared predicates.ts (parity by construction holds); there is no
  conviction REPLAY consumer yet, so plan weights/threshold have no
  second-scorer risk — 40b's sweep is where they become replay-auditable.
- **Live distribution note for 40b tuning (measured at open):** beta
  product avg 0.2802 (n=10,832; 810 rows >= 0.72), alpha product avg 0.1032
  — with the 0.72 default threshold the desk defers/prunes almost
  everything; sweep ranges should bracket the MEASURED distribution, not
  the schema's [0,1].
- **Probe discipline finding (process):** a behavioral probe that drives the
  LIVE WatchlistService singleton races the running daemon (the daemon
  drained a probe row to GAMMA_REJECTED mid-test, and PK rows collide across
  reruns). Fix pattern = the fixture's `WATCHLIST_DB_PATH` + `?query` fresh
  import (now used by both halves of the probe). Any future probe on the
  watchlist surface must bind a temp db or it WILL leak rows into the
  operator db (2 leaked this phase, cleaned at close).

### 39f close (2026-12-22)
- **CLOSED this phase:** the app.ts "open on 127.0.0.1 only" comment thread
  (prose now tells the truth: 127.0.0.1 is the BIND DEFAULT in index.ts,
  the operator box binds 0.0.0.0); the unconditional `/setup/connection`
  exemption (now method-strict POST + in-handler per-key gate: rpc_host /
  pubkey writes need the bearer, web_token stays the reset path); the
  orphaned second bind `src/web/server.ts` + `bun run web` (deleted); the
  interlock stale-env floor (reads the plane, prose names its source); the
  STALL_SEC DEFECT (declared + live stall_sec=0 measured); every (b)-row.
- **`/ui/` trailing-slash 500** ("Directories cannot be read like files")
  — still pre-existing, untouched; the /ui/ EXEMPTION in the middleware now
  makes the 500 reachable header-free even with a token set. Cosmetic,
  cheap fix for any future phase that touches the static handler.
- **JITO_SELL + PRIORITY_FEE_MAX_LAMPORTS stay (c)**: no plane key, no tg
  card, env-only tx-plumbing — honest as-is (Deviation 39f (a)). If a
  bundle UI ever lands, give them keys AND readers in one slice.
- **POSITION_CHECK_INTERVAL_MS hot-with-no-restart is now TRUE end to end**
  (39d-3 reconciler + 39f input); a save through /settings while the desk
  runs re-schedules the position loop via stop()/start() — never exercised
  against the LIVE desk from a fixture (standing rule: never /dev/restart
  from a fixture; the reschedule is pinned in the 39d-3 reconciler fixture).
- Browser token adoption STILL never exercised by the OPERATOR (WEB_TOKEN
  unset on this box); 39f's per-key gate makes adoption strictly safer,
  still fixture-only e2e.
- 39c observability half (DEFER reasons, matching state) still unqueued.
- Plane-row leak discipline held at ZERO leaks this phase — the rule from
  39d-4/39e ("CREATED_KEYS derived from what the probe ACTUALLY writes")
  is now load-bearing; keep re-deriving whenever keys are added.

### 39e close (2026-12-13)
- **`WEB_HOST` binds `0.0.0.0` in production while the app.ts auth comment
  claims "open on 127.0.0.1 only".** Measured: boot line says
  `web API listening on 0.0.0.0:3000` and `.env` sets WEB_HOST. Not a
  security problem TODAY (every non-exempt route 401s once a WEB_TOKEN
  exists, and 39e made the exempt set explicit and minimal) but the
  comment is false on this box — the next operator may take it at face
  value. Comment-vs-behavior audit candidate for 39f.
- **The 39d-4 review's premise "`/ui` itself 401s once a WEB_TOKEN exists"
  did NOT reproduce at `5e2eea2`** — the bare `/ui` was exempt by
  REGISTRATION ORDER (route above the middleware), not by design. 39e
  turned the luck into a contract (explicit exempt set + behavioral pins +
  textual middleware pin), but Hono's matchedMiddleware ordering remains a
  standing trap for anyone who moves route registration.
- Browser token adoption still never exercised by the OPERATOR (WEB_TOKEN
  unset on this box): the loop is pinned end-to-end in fixtures (39d-4
  client/server halves + 39e /ui + connection-POST halves); the first real
  adoption is an operator act.
- `/ui/` trailing-slash 500 ("Directories cannot be read like files") —
  pre-existing since 39d-1, inherited, untouched.
- LLM endpoints unreachable (ollama host down); 39d-2 honest-failure path
  stands.
- 39c observability half (dashboard DEFER reasons, matching state,
  boot-scope field on `/swarm/status`) still unqueued.
- The throwaway probe pattern keeps leaking plane rows (39d-4 twice, 39e
  once): a probe's `CREATED_KEYS` must list the keys IT writes — and any
  probe that touches NEW keys must re-derive the list, not copy the old one.

- **The browser UI has NO auth plumbing (39d-3, measured):** `index.html`
  sends zero `Authorization` headers (grep: 0 occurrences), so the moment a
  `WEB_TOKEN` exists — env OR the new plane row — every existing UI fetch
  401s and the operator is locked out of the dashboard by the token that
  secures the API. 39d-3 made the token hot and lockout-safe at the ENGINE
  layer (clearing the plane row falls back to `.env`, never a strand), but
  the badge can't fix a client that never sends the header. Fix = a token
  holder in the page (prompt once, attach to every fetch, 401 → re-prompt)
  + the twice-typed write confirm the 39d-3 prompt asked for.
  Highest-priority 39d-4 item. **CLOSED in 39d-4:** ONE `deskFetch` wrapper
  (sessionStorage holder, prompt-once, 401 re-prompt, the WHY in the copy);
  all 44 call sites routed through it, 0 raw call sites left (grep-pinned);
  a token WRITE adopts the typed value for the NEXT request (no 401
  round-trip); and the twice-typed write confirm that Deviation 39d-3 (i)
  deferred to this phase shipped as an ATOMIC pre-POST abort. Pinned by
  `tests/hot-config-39d4.test.ts`. Gap class corrected AT THE 39d-4
  REVIEW: there is no XMLHttpRequest anywhere in src/ (grep 0; the AI chat
  call goes through deskFetch and reads res.json()) — the real uncovered
  surface is the bare `/ui` route, which Hono's register-AFTER-use ordering
  401s the moment a WEB_TOKEN exists (probes in the 39d-4 review entry).
- **`/dev/restart` drops the supervisor + the log redirect (39d-3,
  measured):** it execs the PARENT's argv with `stdio:"ignore"`, so a desk
  launched as `bun --watch src/index.ts >> swarm.log.1` returns bare,
  unwatched and logging to /dev/null (how the ledger's PID 13049 died).
  Either launch from a fixed command file instead of `process.argv`, or
  document the button as "relaunch + prove via boot_at_ms" (the copy does
  the latter today). Do NOT use it as the operator's relaunch mechanism. **CLOSED in 39d-4
  via the honesty option** (no supervisor file invented): `RESTART_CMD` is
  honored when set, and when it is absent the response + the UI copy NAME
  the degradation and the payload carries `supervisor:false, degraded:true`
  — the button can no longer imply a re-exec it cannot perform.
  `boot_at_ms` proof untouched and re-pinned. Scope judgment, recorded
  because the route body was read to make it: the fixture pins the contract
  from source and drives `boot_at_ms` through `app.request`, but does NOT
  POST /dev/restart in-suite — the route SIGTERMs every sibling desk pid
  and exits, so a suite POST would kill the live desk (PID 20469) and leave
  the next test file racing a restarting process. Same reason 39d-3 never
  exercised the bare-argv degradation in-suite.
- **Feed-flag plane-key parity (39d-3):** the 3 flags named above have no
  `ConfigKey` (boot-only reconciliation) and `_TRENDING_BULLISH` has a key
  but is not in `FEED_FLAGS`. Close = add + seed the 3 (env/registry
  default per Deviation (a)), widen `FEED_FLAGS`, re-prove boot identical.
  **CLOSED in 39d-4:** the 3 keys exist and seed via `flagSeed(env ?? the
  engine's OWN registry default)` (Deviation 39d-3 (a) discipline),
  `FEED_FLAGS` + the summary map cover ALL 10 (the 9 registry flags +
  BULLISH), parity asserted STRUCTURALLY against `sourceRegistry()` after a
  hand-list survivor was found at close (Deviations 39d-4 (i)), and boot
  identity was
  re-proved twice — the live boot logged the same [ds_boost, ds_profile,
  mig_edge] and the fixture asserts a fresh plane's registrations equal
  today's set, plus a per-flag register+start → stop+unregister round trip
  through the SHIPPED reconciler. `BULLISH` also stopped being a
  constructor snapshot: `DexScreenerTrendingWatcher.bullishOn()` reads the
  plane per poll (the same staleness class the reconciler exists to fix).
- **`WALLET_MIRROR_INTERVAL_MS` is a live-looking DEAD knob (39d-3,
  measured):** `WalletMirrorService` has ZERO importers, so nothing
  reschedules on it — yet the tg `/config` forensics panel still prints
  `Mirror Interval: …ms` (`TelegramAdminBot.ts:520`) and the key sits in
  the reconciler's interval-key set. Resurrect the service or delete the
  knob + the tg line; a knob with no engine is the 39a fake-verdict class.
- **LLM endpoint reachability stays an operator-side fact (39d-2/39d-3):
  `/setup/model/test` `passed:false` from inside this container is
  environmental (ollama AND arceus measured unreachable); the plane rows
  and the boot log are right (`source: plane`). First operator on the LAN
  clicks TEST and reports.
- **INGEST_* plane rows were write-ahead of the readers (39d-2):**
  **CLOSED at the 39d-3 close** — registration now resolves through
  `ConfigReconciler.effectiveFlag()` (plane row wins; the env snapshot +
  the engine's OWN registry default are the bootstrap fallback) and the
  reconciler registers/starts/stops/unregisters watchers off
  `configUpdated`, keyed on `spec.source`. Measured live: `phantom_trending`
  registered 21:21:52, stopped+unregistered 21:21:54, zero restarts. NEW
  thread from the same area: plane-key PARITY — `INGEST_MIGRATION_EDGE`,
  `INGEST_DEXSCREENER_BOOSTS` and `INGEST_DEXSCREENER_PROFILES` have no
  `ConfigKey` at all (reconciled at boot only, no event can ever fire),
  while `INGEST_DEXSCREENER_TRENDING_BULLISH` HAS a key + hot-set
  membership but is missing from `FEED_FLAGS`, so nothing can write it.
- **settings.db: one live KEY left, two read sites, plus the legacy
  generic store surface (39d-2):** `virtual_wallet_sol` via `getSetting`
  at `app.ts:1050` (the `/desk` wallet block, hardcoded fallback 10) AND
  `app.ts:1241`; llm_* readers are gone (absorbed + repointed to the
  plane). `SettingsService`'s `setSetting`/`getAllSettings`/
  `upsertSettings` remain imported by app.ts for the generic `/settings`
  GET/POST legacy rows (line 22) — those keys are 39a-verdict (a)
  genuinely-live ones or historic. **39d-3 verdict: the wallet key STAYS**
  — both readers are already per-request (genuinely hot, no boot snapshot to
  break) and it is paper-mode cosmetics; moving it churns settings.db for
  zero behavioral gain. Full retirement of the store stays a thread for a
  phase that owns it.
- **Model TEST probe contract pinned, Ollama truth not (39d-2):**
  `/setup/model/test` answered the shape on production but `passed:false`
  (endpoint unreachable from this box in-test; operator's real endpoint
  `http://ollama:11434/v1` now lives on the plane). First operator on the
  LAN should click TEST and report; if latency-honest errors matter,
  surface the LlmClient error class in the response (small follow-on).

- **dry_run is THREE sources wearing one hat (39a):** **RESOLVED at the
  39d-1 close (2026-12-11)** — the locked decision shipped: env is the
  fail-closed first-run seed only, the persisted `DRY_RUN_MODE` cache is
  the single source in BOTH directions with no restart (executor mapper
  `paperMode()`; every consumer + both web surfaces + tg mirror it; the
  one-way-toggle ceiling measured in 39a is dead). REMAINING half CLOSED
  at the 39d-2 close: the settings.db `dry_run` dropdown is RETIRED from
  the settings modal (user decision; header pill = single source); the
  legacy row keeps zero writers/readers as historic data only. KILL_SWITCH hot-control half ALSO resolved (cache ∪ env
  fail-safe OR in `risk.killSwitchOn()`); MAX_DEPLOYED/MAX_DAILY_LOSS
  still read the env snapshot — audit said LIVE-cache, shipped only for
  the kill switch this phase (scope); the two caps remain a 39d-3/audit
  candidate.
- **config_settings persistence is a lie until 39b-4 (39a finding B):**
  **CLOSED at the 39d-1 close** — `ConfigService.init()` re-reads the
  table at boot with typed validation (persisted row WINS over env;
  invalid row → env default + warn; unknown → stale counter). Measured
  live: `{rows:2, applied:2, stale:0, rejected:0}` on the production desk.
  Caveat CLOSED at the 39d-3 close: the in-process cached consumers (beta/
  alpha cadence, position-check loop, watcher registration, recipes matcher)
  now react to mid-run writes through `ConfigReconciler`; the remaining
  boot-order readers were made call-time (RPC, feed keys, the WEB_TOKEN
  gate) or wear an honest per-field badge. KILL_SWITCH + DRY_RUN were
  already hot (per-call reads).
- **sample_tape tool description drift (39b leftover):** ai.ts's tool
  description string still promises "policies with median return and hit
  rate"; the post-fix result shape is flat
  `{n,median,green,rugs,rug_rate}` (runBacktest's real output, probe
  recipe, 24h default). Harmless to the LLM today (it gets real numbers),
  but whoever next touches ai.ts should update the description string —
  deliberately NOT touched at 39a to keep the diff minimal.

- **RESOLVED at the 38b architect review (2026-12-10): `reason=no_strategy`
  IS live now** — 5 occurrences in swarm.log.1 (first 00:34:38, latest
  01:41:38), arriving from the recheckPending() path (:385) which reaches
  maybeBuy with facts; the poll-side insert filters still starve THAT path.
  The 38b-close claim (0 occurrences) was true at close — snapshot drift, not
  a false claim. Nothing to chase: the 38b path works.
- **RESOLVED at 38c (2026-12-10): auto_start scope now holds at the
  per-candidate load** (P1 from the 38b architect review). The seam fix:
  the evaluator REMEMBERS its scope (`requireAutoStart` instance field —
  bootAutoStart sets true, startMatching/restartMatching clear it,
  evaluateCandidate threads it into reloadEnabled). Re-measured at the 38c
  close on a side desk against a VACUUM INTO copy of the operator db: all
  enabled rows auto_start=0 → bootAutoStart count 0 AND evaluateCandidate
  evaluates NOTHING (dark boot, the 38b decision enforced); flip one row →
  count 1 AND evaluateCandidate touches ONLY that row (candidate matched,
  2 DRY paper buys, strategyId carried). Pre-38c the same boots returned
  every enabled row — reproduced as the fixture's anti-vacuity proof (stash
  the src, watch the 3 seam tests fail with the P1 signature).
- **LIVE DRIFT vs the 38b close claim (measured at the 38c smoke,
  2026-12-10): operator recipes.db `recipe:mig_edge_runner_delay` is now
  enabled AND auto_start=1** (the 38b close recorded all 7 rows auto_start=0
  — true then; `setRecipeAutoStart` never bumps updated_at, so the change is
  untraceable: an operator UI toggle between sessions). Consequence: the
  desk is ONE `RECIPES_ENABLED=1` relaunch away from real mig_edge buys
  through runner_delay (its gates — entry_delay + liq/holders — measured
  live rejecting 5/7 candidates at the smoke; 2 passed and paper-bought).
  38c is exactly what scopes that boot. Do NOT "dark-until-flip" claim
  "all enabled rows = 0" anymore without re-checking the db — that ledger
  sentence is now stale; the user action list for going live shortens to
  (RECIPES_ENABLED=1 at the launcher) ALONE unless the user wants otherwise.
  **UPDATE at the 39a close (2026-12-10, re-measured): the operator toggled
  it BACK — all 3 enabled rows auto_start=0 again, desk DARK (matching:
  false, recipes_enabled:0, auto_start_count:0, verified via readonly probe
  + live /swarm/status).** The row oscillates dark↔armed purely from UI
  toggles between sessions; auto_start posture is VOLATILE — re-measure at
  every smoke, never assume.
- **Side-desk smoke shares operator money state (38c discovery):
  `RECIPES_DB_PATH` scopes recipes.db ONLY** — watchlist.db (positions),
  the tape day files, and Telegram are SHARED by any side desk on this
  checkout. The 38c flip-probe wrote 2 DRY paper positions (QOGE/QDOGE,
  CLOSED, 0.0525 SOL, strategyId=recipe:mig_edge_runner_delay) into the
  operator book — recorded honestly, paper-only. Future smokes that let
  candidates REACH maybeBuy should either accept paper-book pollution
  (declare it in the close) or park the watcher
  (INGEST_MIGRATION_EDGE=false in the side env) and probe routes/logs
  instead.
- **`reason=no_strategy` was NOT exercised live at 38b close (0
  occurrences then):** post-fallback-death the poll-side LEGACY
  insert filters (thin_liq/fat_liq/holders, consts kept — see Deviations)
  reject candidates BEFORE maybeBuy, and inserts=0 in the 86-poll smoke
  window, so maybeBuy was never reached live. The path is fixture-covered
  only. It will appear live when the matcher is ON and candidates fail
  gates, or when 40a turns the watcher into a plan-driven emitter (insert
  filters die there). Honest absence, not a defect.
- **RECIPES_ENABLED stays the boot master switch (38b ships it unchanged):**
  buying requires BOTH `RECIPES_ENABLED=1` at the launcher AND ≥1
  enabled+auto_start=1 recipe. The locked decision ("not auto-enabled on
  restart") governs per-strategy auto_start, not the master. Whether the
  master switch earns a UI/env-management surface or folds into
  auto_start-only boot is a **39a decision-table row**.
- **Live desk is DARK-armed for mig_edge (user action pending):** all 3
  enabled strategies carry auto_start=0; next restart = zero buys until
  mig-edge-v1 (or another recipe) is imported + enabled + auto-started and
  the launcher env flips. Do not "fix" in code — dark is the locked default.
- **COOLDOWN_MS (300s poll-side) + DEFAULT_REBUY_COOLDOWN_SEC (1800s)**
  survive 38b by necessity (pending-park + rebuy logic predates recipes and
  has no recipe field); the seed mirrors 300 via entry_delay_sec for the
  enabled path only. 40a deletes both when maybeBuy dies.
- **NULL strategy_id backlog: 1604 rows / 5452 positions (measured 38a
  close, read-only .eliza census):** every pre-38a committee buy + old
  watcher buy is unattributed (1597 closed trips show as `none` in /book).
  DO NOT backfill — the tape/ledger semantics are append-only and no
  evidence exists to attribute old rows honestly; 38b's fallback death
  stops new NULLs from the watcher path, 40a's plan-driven buys stop them
  from the committee path (until then gamma rows carry the committee
  anchor). The 3 extra NULL rows vs the 37c-era 1601 census are buys made
  between hot-reloads during the 38a session (old code was live for
  seconds at a time — reload churn, not a leak).
- **Tape corpus is schema-heterogeneous for strategy_id (measured at the 38a
  review, 2026-12-09):** only tape-2026-12-09.sqlite has the column; 14 older
  day files (3,590 decision rows) do NOT, and both tape readers open
  `readonly:true` so the additive ALTER never heals them — a naive cross-file
  `SELECT strategy_id` throws `no such column` (reproduced). **40b's sweep MUST
  PRAGMA-guard per file** (read-side) or scope attribution to 2026-12-09+.
  Historic decisions from before that date are unattributable either way (rows
  never UPDATEd) — the guard is about not crashing the sweep, not about data.
- **Committee path cannot BUY on conviction alone while Twitter is dark
  (measured at 37c review, 2026-12-09):** conviction ceiling 0.7137 < the
  hardcoded 0.72 at
  `GammaConsensusEvaluator.ts:334` for every dark-Twitter candidate — the desk
  has no bearer (`.env:42` commented; `NO_BEARER` in the log). The +0.10 PA
  dip-boost remains the only route over 0.72 (bars are live: `PA_GMGN_OHLCV=true`),
  but it has fired 0 times in the visible window, so BUY-on-strength is gone.
  USER DECISION NEEDED, three options: (a) set a real `TWITTER_BEARER_TOKEN` (honest fix,
  restores chatter evidence and the PASS band); (b) let 40a's per-recipe
  `buy_threshold` carry it (right home — threshold becomes policy, replayable);
  (c) re-tune `DARK_TWITTER_CONFIDENCE` (0.50) — weakest option, moves an
  honesty cap for liveness. Zero BUYs observed before OR after 37c, so nothing
  regressed today; the ceiling is latent until PA gates pass. No code change
  made at review.
- **Log rotation implemented (2026-12-09, post-37b ops fix):** user diagnosed
  `swarm.sh` `rotate_log()` correctly — start-time-only, size-gated, and
  `mv`-into-a-live-`>>`-handle (writer keeps pouring into the moved inode).
  Box has NO cron, so rotation now runs IN-DESK: `src/utils/logrotate.ts`
  (copy-then-truncate = the only rotation safe for an O_APPEND handle the app
  doesn't own; dated copies `swarm.log.YYYY-MM-DD`, **daily, keep 3** per user
  decision; legacy >1MB-at-start move kept). Wired in `index.ts` after
  takePidfile; hourly check, day-rolled. `tests/logrotate.test.ts` +8
  (suite 172→180, 417 expects) incl. an append-fd-survives-rotation fixture.
  Live desk picked it up via `bun --watch`, /health ok, 1.25 GB log
  pre-truncated by hand (tail kept at /tmp/swarm-log-tail-20261209.txt).
  `tape.sh` has NO rotation at all — `tape.log` will grow the same way
  DONE same day: `src/tape/index.ts` now calls `rotateAtStartIfOversized` +
  `startLogRotation` on `tape.log` (same daily/keep-3 policy, user decision).
- **Tape retention fixed (2026-12-09, ops, user decision: ticks retention
  MATCHES sqlite = 14d):** recorder's `pruneDayFiles` filter was
  `tape-*.sqlite` only, so **ticks-*.jsonl were NEVER pruned** (56 files,
  ~69 GB of 89 GB). New shared helper `pruneDayFilesAndTicks(dir, retain,
  now)` in `filelist.ts` (cutoff semantics identical to discover; touches
  ONLY `tape-YYYY-MM-DD.sqlite` len-22 + `ticks-YYYY-MM-DD.jsonl` len-22 +
  expired sqlite -wal/-shm sidecars; legacy `tape.sqlite` keeps the
  recorder's own newest-tick rule). `recorder.ts` prune loop replaced by a
  call to it (+ freed-GB log line). Fixtures: `tests/tape-prune.test.ts`
  +6 (suite 180→186, 441 expects, 25 files) incl. orphan-either-direction,
  wal/in-window, non-day-name immunity, and a live-corpus-shape case.
  **Applied to live data immediately (user instruction): 42 files pruned,
  60.69 GB freed — /home 100%→87%, 60G free.** Corpus now 15 sqlite +
  15 ticks dates, paired; tape (PID 51) never went down.
- **NEW DEFECT CLASS FOUND (fixed same commit): filename length-guard rot.**
  `discoverTapeFiles()` guarded `f.length === 27` but real day names are
  **22 chars** — measured: discover returned **0 files against the live
  16-file corpus**, i.e. every read tool importing it (paths/flow/clock/
  entryGrid/...) silently saw an EMPTY tape. Same stale-guard shape as
  pruneDayFiles' kind-blindness. Fixed to len-22 (+ fixture asserts the
  22-char shape); re-measured live: discover now returns **15 files**.
  Lesson for review ritual: any `length === N` on a filename must be
  measured against the real corpus, not derived.
- **Second live confirmation (2026-12-09 ~04:0x):** the user's second dev-tab
  "restart watcher" click AGAIN left the desk dead (no process, no pidfile,
  log silent). Two-for-two in real use; the 03:41 repro succeeded — race, not
  deterministic. Treat the button as kill-only until the 39-series fix lands;
  relaunch = the setsid line in the caution block.

- **Live desk log-handle drift (observed 37c smoke, 2026-12-09; re-
  confirmed 38c, 2026-12-10):** the running desk's stdout STILL lands in
  `swarm.log.1` (16.3 MB at 38c close, growing) while `swarm.log` does not
  exist — the desk (PID 6509, started Dec-09 04:41:10) has NOT restarted
  since the 37c observation, so the same mv-a-live-handle state persists.
  ALL live-window greps (reload markers, no_strategy, buys) must read
  swarm.log.1 — the 38c reload markers verified there. Same class as the
  rotate_log defect; the in-desk hourly rotation ticks land in the moved
  inode. Resolves itself at the next desk restart (fresh `>>` re-creates
  swarm.log); if drift recurs AFTER a restart, investigate the rotation
  tick. Desk healthy otherwise (/health ok, ticks in log).
  **UPDATE at the 39d-1 close (2026-12-11):** drift persists and the
  handle flipped again since 38c — at close `ls -la swarm.log*` shows
  `swarm.log.1` (3.87 MB, freshest mtime) as the LIVE file and NO
  `swarm.log`; PID 7 has not restarted (watch reloads ≠ restart, so the
  rotation-renamed inode stays the live handle). Working rule for every
  phase: **enumerate `swarm.log*` by mtime and grep the freshest** —
  never trust a fixed name across sessions. All 39d-1 live markers were
  verified in `swarm.log.1`.
- **`/swarm/status` dry_run field is a FAKE signal (measured 38c smoke,
  2026-12-10, pre-existing):** the route returns
  `process.env.DRY_RUN === "1"` while `.env` ships `DRY_RUN=true` — so the
  UI shows `dry_run:false` even though execution runs paper (crash-recovery
  logs "mode DRY_RUN", every buy logs `[DRY_RUN] BUY`). Execution reads
  the truth via ConfigService; the route reads a raw env string with the
  wrong comparison value. One-line-fixable route bug — 39a decision-table
  row (it is exactly the "key exists in ConfigService but route reads
  raw env" class the 39a prompt names).
- **`web/ai.ts` `sample_tape` tool is broken at runtime (found 37b, pre-
  existing):** its dynamic import is `"../../tape/backtest.ts"` — from
  `src/web/` that resolves to `<repo>/tape/backtest.ts` (nonexistent);
  correct path is `"../tape/backtest.ts"`. The tool catches the failure and
  returns `{ok:false,error}` so the assistant degrades silently. One-line
  fix rides 39a (web audit) or 37c if the assistant gets touched.
- **Rules engine dormant (37b):** `src/rules/engine.ts` +
  `test/rule-engine.test.ts` survive with zero importers — tested but
  unwired. If a future strategy needs wallet-level automations
  (set_aside/transfer/pause), the executor verbs must land first; then
  re-open as a locked decision (WIRE inside PositionManagerService, one
  exit engine — the 37b draft's WIRE sketch stays valid).

- **`/dev/restart` (dev-tab "restart watcher") is defective — 39-series
  candidate (measured 2026-12-09, reproduced live):** the user's 01:55 click
  killed the desk and the replacement died SILENTLY (UI showed "Restarting..."
  regardless). Repro at 03:41 succeeded (child bound the port ~2s later), so
  it is a race + observability gap, not deterministic. Three defects in
  `web/app.ts:165–199`: (1) the exec line replays `process.argv`, which under
  `bun --watch` is `[bun, .../src/index.ts]` — `--watch` DROPS (argv probed);
  (2) child `stdio: ["ignore","ignore","ignore"]` → any boot crash
  (EADDRINUSE from the fixed `sleep 1` racing port release, pidfile-conflict
  `exit(0)`) leaves zero trace — the silent death at 01:55; (3) old desk's
  exit hook unlinks PIDFILE unconditionally (`index.ts:37–41`) and can delete
  the NEW desk's pidfile written during that window. Fix sketch: spawn
  `bun --watch src/index.ts` explicitly; append child stdio to the log file;
  poll /health + retry instead of `sleep 1`; guard the unlink with
  content == own pid. Until fixed: manual restart = kill the desk, then the
  setsid line above.

- Two test dirs coexist after 35an: `test/` and `tests/` (recipes + gate-
  predicates tests in `tests/`). Fold into one when convenient.
- **nuke backfill queue starvation (found 37a-1, tape side):** one RPC
  snapshot per 20s poll, due clock+5min, oldest-first queue — fills only ~527
  rows ever; 98% of open nulls are already past-due. TAPE-ONLY nuke gates now
  land live (37a-2): backtest is the enforcement side; if the 40b sweep finds
  nuke gates useful, the tape-side fix is a snapshot budget knob
  (`MIGRATIONS_MAX_PER_POLL` is the insert cap, NOT the snapshot cap) or
  multi-snapshot per poll. Not desk scope; parking until the sweep says
  otherwise.
- **GMGN payload carries beta inputs (37a-1 census):** `renounced_mint` /
  `renounced_freeze_account` (89.5% present) + `rug_ratio` (100%) arrive in
  the SAME trenches item the watcher already reads and discards. 40a's beta
  forensics needs no new RPC — map these into facts (cheap, payload-only,
  present-rate measured; the 37a-2 `poolCreatedAtMsFromItem` pattern shows
  where). Also: `complete_cost_time` 89.4% (grad-speed gate candidate),
  `sniper_count` 1.2% present — do NOT gate on sniper_count without a source
  fix.
- **Backtest payload mapping (37a-2):** holders/top10 replay facts come from
  the migration row's `raw_json` (`holder_count`/`top_10_holder_rate`) so
  generic predicates on those fields don't fail closed in replay while
  passing live. `creator_status` NOT mapped (key name unconfirmed in the
  payload — needs a census before wiring; currently no recipe authors a
  creator predicate beyond the filter-owned `present` op anyway).
- **nuke predictive value unproven on current data (37a-1 spot-check, n=205
  filled, selection-biased):** nuke≥1 bucket had the HIGHEST tp30-first rate
  (59.4%) and lower rug rate than 0.3–1. Ingredient doc ("max supply in
  single wallet" → rug risk) is folklore until the 40b sweep runs on a
  complete nuke corpus (tape-side queue fix first).
- **RECIPES_ENABLED mismatch (found 36a, still true — mechanism corrected at
  review):** desk + tape restarted 20:39:47 local now run CURRENT (37a-2)
  code, but **recipe matching is still OFF live**: the launcher env (parent of
  PID 7, open_terminal supervisor) carries `RECIPES_ENABLED=0` and
  `dotenv.config()` does not overwrite already-set vars. A plain restart does
  NOT flip it — the change must happen at the launcher/supervisor env (or
  unset there). Pairs with 38b auto_start. 37a-3 HAS landed (the pool_age
  misgate risk is cleared). CORRECTION (37c, measured): the desk is NOT
  pinned to old code — `bun --watch` hot-reloads on every src save (see
  Last verified green, 37c reload evidence), so the desk already runs
  CURRENT code; the ONLY blocker to recipe matching is the launcher env
  flag.
- 37c CLOSED; residuals: (a) threshold table shipped prompt-derived —
  **user sign-off still open** (table in Deviations above; tune via
  `ALPHA_HEURISTIC` block, single edit site); (b) resolved in-phase: 8C
  DISSENT kept verbatim; DEFER survives as thin-data + borderline branches;
  trade-verb DEFER retired (generator can't emit verbs); (c) mixed-era
  watchlist rows noted (see Deviations), no migration.
- 40a pre-work discovered at 37a-0: gamma queue requires BOTH decisions
  (`WatchlistService.ts:462`) — the plan-driven queue replaces that query;
  `?? 0.5` defaults in `synthesizeCommitteeSignals` must become explicit
  renormalization when a scorer is absent (fixture-proven in 40a).
- 40a vocabulary: `web/ai.ts` + `ingredients.ts` gate descriptions are now
  honest per-gate (37a-2); 40a's alpha/beta toggles extend the same pattern.
- `characters/*` files (deleted 36a) had carried `SOLANA_RPC_URL`/
  `SOLANA_PUBLIC_KEY` for the retired Eliza Solana plugin. Runtime RPC comes
  from `SOLANA_RPC_URL`/`RPC_URL` env (`env.ts:196`, interlock) — unaffected.
- Ledger tense fix: web surface is `src/web/` (app served by desk :3000),
  NOT a root `web/` — threads below say `web/app.ts`; paths mean `src/web/app.ts`.
- `web/app.ts` `/strategies` list open-codes a `better-sqlite3` connection
  instead of using `recipes/db.ts` helpers (~L211). Its import is `require`-
  resolved at call time so it never noticed 37a-2's db.ts changes.
- `web/app.ts` `/swarm/*` routes (L536–570) still speak retired committee
  vocabulary; fold into 40b. The startup/shutdown Telegram banners in
  `index.ts` still say "AI Committee War Room ... Agents: Alpha, Beta,
  Gamma" — vocabulary-only fix rides 39a.
- `PROJECT_SPEC.MD` L18 ("no recipe match means no buy") will need a tense
  fix when 38b lands.
- `.env` has both `DRY_RUN` and `DRY_RUN_MODE` (fail-closed alias exists in
  ConfigService; leave alone unless 39a says otherwise).
- Live desk runs with `DRY_RUN=true` (paper) — all phase smoke stays paper
  until the user flips it. Smoke pattern used at 37a-2 (works, leaves live
  untouched): copy `/tmp/ridsolbot.pid`, `mv` it aside, boot side desk with
  `WEB_PORT=3100`, health+gamma-tick check, kill, restore pidfile, `kill -0 7`.
- 39e review: `POST /setup/connection` is auth-exempt UNCONDITIONALLY
  (app.ts:97) — required for first-token adoption, but on a token-SET box
  any networked client can rewrite RPC_HOST or SET WEB_TOKEN without
  auth. Decide gating in 39f item 3; today WEB_TOKEN is unset so the
  exposure is theoretical.

## Deviations from plan

### 40a (2026-12-23)
- (a) **Plan host = JSON blobs, not SQL columns.** The plan line (2026-12-09)
  assumed "40a must ADD the columns" to recipes.db; census (opening record
  (2)) measured the strategies table (id,name,recipe_json,compiled_json,
  status,created_at,updated_at,auto_start) and the 37b rules-cut precedent:
  the compiled blob is the contract host. EvaluationPlan rides compiled_json
  (defaults materialized at compile) + recipe_json (authored), recovered on
  hydrate for pre-40a blobs (the 37A-2 recompile-fallback pattern; corrupt
  blobs still yield a plan keyed to the ROW ID — the 38a attribution join
  survives bad data). Zero ALTER on recipes.db. The candidate-side plan is
  the one real column: PRAGMA-guarded additive `plan_json` on
  watched_tokens — in the WATCHLIST db (the prompt's "recipes.db" mention
  for the candidate row conflated the two dbs; the 40a open record recorded
  the delta BEFORE patching, code wins).
- (b) **`PENDING_EVAL` is the door; legacy `PENDING_ALPHA` stays readable.
  No row migration shipped.** Live backlog in PENDING_ALPHA was 0 at open
  (measured) and the column DEFAULT stays 'PENDING_ALPHA' for the unused
  `addToken` path (zero callers; grep-proven) — a DEFAULT flip would be an
  untestable schema edit; the INSERT that matters hard-codes PENDING_EVAL
  in the one door every watcher uses. All three queue selectors ACCEPT both
  vocabularies (alpha queue keeps PENDING_ALPHA + the
  `alpha_decision IS NULL OR status IN (PENDING_ALPHA, DEFERRED)`
  re-eval clause verbatim; beta queue keeps legacy rows via
  `plan_json IS NULL OR …`; gamma's beta-clause COALESCE(…,1)=0 rejects
  plan-less rows that never saw forensics). 10,000+ terminal legacy rows
  needed no touch — cutover is by INSERT, not by UPDATE.
- (c) **Committee fallback plan != PLAN_DEFAULTS, deliberately.** A
  plan-less candidate means "the committee path itself" ->
  COMMITTEE_FALLBACK_PLAN runs BOTH scorers at 0.45/0.55/0.72 (boot
  identity, bit-identical to the pre-40a formula, fixture-pinned). A
  RECIPE with an absent plan block means "the operator wrote a recipe
  without alpha" -> alpha defaults OFF (the locked decision's "alpha only
  if the recipe includes it"). Two seams, two defaults, both exported and
  pinned; conflating them would have silently switched 14,000 legacy-queue
  rows to beta-only conviction.
- (d) **Gamma queue widened honestly (ALPHA_FAILED + DEFERRED join;
  BETA_FAILED stays terminal).** The 39f-era queue keyed on persisted
  STATUS (ALPHA_FAILED = dead). 40a's order-independent pipeline must not
  race: an alpha verdict landing before beta used to block forensics
  entirely, and an alpha FAIL is a SCORE under a sole-arbiter doctrine,
  not a gate. So ALPHA_FAILED drains through beta (once-per-row budget
  kept via `beta_decision IS NULL`) and into gamma; DEFERRED joins the
  gamma selector too (when a plan excludes a scorer, no other queue drains
  the retry — the per-ingredient B/A clauses still gate each stage, so a
  DEFERRED row with alpha-on + alpha-pending stays out until alpha scores
  it — all 12 truth-table rows asserted in the fixture). The beta-FAIL
  terminal rule rides `beta_decision IN ('PASS','DISSENT')` and was
  verified RED pre-fix.
- (e) **One-tick scheduling NOT consolidated.** The opening design sketch
  floated a single `runEval` seam (beta+alpha fused). Measured risk
  (beta batch-of-5 starvation + the ConfigReconciler 39d-3 fixture contract
  pinning runBeta/runAlpha as SEPARATE injectable seams) beat the tidiness:
  beta-then-alpha per interval is ALREADY order-independent by the queue
  design (beta-first is an admission property of the gamma selector, not a
  tick-order dependency), so the reconciler seam stayed as-is. Gamma keeps
  its 30s arbiter cadence. Deviation recorded rather than churn a
  39d-3-proven seam for zero behavioral gain.
- (f) **No live BUY fired during the functional proof window** — the
  prompt's functional bar is "a live PAPER buy/defer through the new
  pipeline"; the DEFER half fired for real (FeyC1kmxxz…, `DEFER (PA): bars
  10 < 20`, 03:19:21, under the shipped arbiter + new queue selectors).
  The BUY half is fixture-proven end-to-end (executeBuy args asserted:
  conviction, plan size_sol, plan strategy_id) but did not fire live
  because the tape is thin and PA vetoes dominate (the standing
  conviction-ceiling thread, 0.7137 < 0.72 while Twitter dark, explains
  the live stream honestly — NOT a 40a defect). Recorded rather than
  force-gamed with a synthetic live candidate.

### 39f (2026-12-22)
- (a) **JITO row split, not shipped whole**: the 39a row bundles
  JITO_TIP_LAMPORTS / JITO_SELL / PRIORITY_FEE_MAX_LAMPORTS under one
  verdict. Only the TIP has a plane key (the FAKE card row); SELL and
  PRIORITY_FEE have none and no card — wiring inputs for them would have
  MEANT inventing two new plane keys + readers nobody asked for. TIP
  repaired (call-time `getNumberSafe` + input at the bundle-tip site, now
  TES:207 — 39f REVIEW CORRECTION: this row claimed "TES:204 … re-grepped"
  but :204 was the PRE-39f line; the shipped reader sits at :207 post-patch
  and the pre-flight's :207 was right all along — a line number cited as
  re-grepped that was actually remembered); the other two stay env (c) with
  this reason recorded. The prompt's re-verify-FAKE mandate is satisfied
  for exactly the FAKE keys (MIN_LIQ, JITO_TIP): both had cards lying
  about plane authority; both now tell the truth.
- (b) **"Decide whether the four belong or DEFER honestly" resolved: all
  four shipped** (TRAILING_STOP_PCT, EXIT_ATR_K, STALE_POSITION_MINUTES,
  POSITION_CHECK_INTERVAL_MS) — hot readers verified BEFORE the inputs, so
  no DEFER was owed and the (b)-set was not narrowed (the 39e-review
  correction the operative prompt embeds).
- (c) **Path correction: the interlock lives at `src/boot/interlock.ts`**
  (the prompt's bare "interlock.ts"; every earlier ledger mention resolves
  to this file). Its MAX_TRADE_SIZE_SOL refuse-live floor now reads
  `configService.getNumberSafe("MAX_TRADE_SIZE_SOL", parseFloat(env.
  MAX_TRADE_SIZE_SOL))` — the comment-vs-behavior class the prompt named,
  closed with prose naming the source. init()-before-interlock ordering
  verified against index.ts (line 17 import, :210 call, after ConfigService
  boot-load).
- (d) **The /setup/connection exemption was never method-strict**: pre-39f
  `c.req.path === "/setup/connection"` exempted EVERY method; GET 404'd
  only because no GET route existed, and POST rewrote rpc_host
  unauthenticated (200). 39f shipped `c.req.method === "POST"` at the
  gate + an in-handler guard (defense in depth): with a token set, any
  body key other than web_token requires the bearer. The 39e fixture's
  textual pin `c.req.path === "/setup/connection"` STILL MATCHES (as a
  substring of the method-strict condition) — the 39e test was untouched.
- (e) **WLS/BNLW cap fields became private TS getters** over the cache
  (constructor-cached fields deleted). The call sites (WLS:921/985,
  BNLW:124) are unchanged source-wise; per-call reads are the point. The
  39f fixture pins both the accessor contracts and the absence of the old
  constructor writes.
- (f) **Tooling-class fixture bugs found by the first run, not by review**:
  better-sqlite3 `.get()` yields `undefined` for no row (NOT null —
  `!row ||` is the correct guard); `Bun.file()` needs the `.pathname`
  before `.text()`/`.exists()` (passing a URL object builds a file whose
  methods differ). Both are silent-green traps; both now fixed and pinned
  implicitly by passing tests.
- (g) **Anti-vacuity honesty budget**: 1 of the 17 shipped tests was GREEN
  at pre-fix (the cache-side set/get pin on MAX_TRENDING/MIN_LIQ — those
  plane rows always resolved; pre-fix the CARD read them and the engine
  didn't). The repoint-class contract lives in the source-contract pins,
  which measured RED. The fixture header records this split; 16/17 RED →
  17/17 GREEN is the phase's real number.
- (h) **Env-identity proof rides the .env values that DISAGREE with the
  zod/schema defaults** (MAX_CONCURRENT_POSITIONS 4≠3, POOL_DROP_PCT
  20≠30, STALL_SEC 0≠45-fallback): live /settings returning 4/20/0 with a
  4-row plane proves the descriptors seed from the ENV GETTERS, not from
  schema opinions — the strongest available boot-identity evidence short
  of a fresh-process diff.

- 39d-3: **scope judgments + process lessons** (nothing below changes a
  locked decision). (a) **The plane must not invent a third opinion on feed
  flags** — the 7 `INGEST_*` descriptors shipped with hardcoded defaults that
  contradict `SOURCE_REGISTRY`'s `spec.defaults` (ds_latest plane "true" vs
  spec "false"; birdeye_trending + phantom likewise). 39d-3 made the plane
  authoritative, so boot silently gained 3 watchers the operator runs OFF —
  caught by the phase's own divergence WARN at 20:44:46 and fixed by seeding
  the plane from `env ?? registry default` (`flagSeed()`). LESSON for any
  "make the plane authoritative" phase: enumerate EVERY existing authority for
  that value first (env, spec defaults, zod schema defaults) or the plane
  becomes a silent behavior change. Checked the same class elsewhere and it is
  CLEAN: every non-flag numeric descriptor seeds from the env getter already
  (`String(getMaxTrendingTokens())` etc.), so only the 7 flags carried a
  plane-invented default. (b) **`/dev/restart` is not the supervisor's friend** (measured,
  not assumed): it spawns `sh -c "sleep 1; exec <argv…>"` with
  `stdio:"ignore"`, so the child inherits the PARENT's argv — if the desk was
  launched as `bun --watch src/index.ts >> swarm.log.1`, the restart drops
  `--watch` AND the log redirect (that is how PID 13049 died and why the
  21:10 boot left no lines in swarm.log.1). For THIS operator's launch line
  the button means "relaunch bare, unwatched, console to /dev/null". The
  affordance documents that honestly instead of pretending the supervisor
  survives; making the restart preserve the supervisor is a thread, not a
  silent fix. The button's real value this phase = the `boot_at_ms` marker it
  proves against. (c) **Anti-vacuity worktrees need node_modules** — the
  first attempt reported `Cannot find package 'hono'` (0 pass / 1 error),
  which is an ENVIRONMENTAL red, not a fix-proof red; symlink the repo's
  node_modules into the worktree, then re-measure. (d) **`configUpdated`
  carries the DISPLAY value** (39d-1 deviation (d) again bites): a reconciler
  that trusted `event.value` would compare "set" against a real value, so it
  ignores the payload and re-reads the cache. Also: the event fires BEFORE the
  `Updated K = V` log line, so log order in a smoke is not causality. (e)
  **Bulk patchers need a boundary spot-check, not just a green build** — a
  hand-computed splice offset double-counted its own anchor and ate 10 chars
  (`stop() {his.intervalId) {`) across 8 watcher files; caught by reading the
  splice boundary. Same class of lesson as Deviation 39d-2 (e): measure the
  artifact, not the exit code. (f) **A patcher anchor remembered from memory
  is a hypothesis** — the first reconciler patch failed with "Target string
  not found" because it anchored on `onConfigChange`/`ConfigChangeEvent`,
  which do not exist; grep the surface before you anchor (this is the
  "memories are orientation caches, never the ledger" rule biting in code).
  (g) Two self-inflicted defects found and fixed IN PHASE, recorded because
  they were real: a TDZ bug in `saveSetup` (`results.push(...)` before
  `const results = []`) and a duplicate `configService` import injected into
  3 watchers. (h) **Deliberately NOT done:** the browser token plumbing
  (index.html sends no Authorization anywhere → the whole UI would 401 once a
  token exists — 39d-4); the feed-flag/KEY parity gap: 3 flags have NO plane
  key at all (`INGEST_MIGRATION_EDGE`, `_DEXSCREENER_BOOSTS`,
  `_DEXSCREENER_PROFILES` — grep-measured 0 in ConfigService), so they are
  reconciled only at BOOT (`effectiveFlag()` falls back to env/spec defaults,
  and no event can ever fire for them); `INGEST_DEXSCREENER_TRENDING_BULLISH
  IS a plane key and is in the reconciler's hot set, but is missing from
  `FEED_FLAGS`, so the wizard cannot write it. Fixing that parity means
  adding the 3 keys + seeding them + widening FEED_FLAGS — real work, logged
  as a thread rather than half-done here. `virtual_wallet_sol` (its two
  readers did not need to move; thread stays), `WALLET_MIRROR_INTERVAL_MS`
  (the service has ZERO importers — measured — so a reconciler branch would
  be dead code; the tg `/config` forensics panel still prints it as if live,
  thread), and `MAX_DEPLOYED`/`MAX_DAILY_LOSS` (remain env per the prompt's
NOT-scope). (i) **One 39d-3 prompt ask shipped differently, on purpose:**
the token write is guarded by "empty/absent = leave unchanged" + a
tail-only echo rather than the prompt's "require the new token twice". Both
satisfy the locked lockout rule (a blank save can never wipe the token; the
operator already holds the value they typed), the fixture pins it, and a
twice-typed confirm is worthless until the browser can even SEND a token —
so it moves to 39d-4 with the client plumbing instead of shipping a second
confirmation box for a write no client can make.
- 39d-4: **scope judgments, two prompt claims corrected, and four
  self-inflicted defects found and fixed in phase** (all measured):
  (a) **Item 1's display policy, decided inside the prompt's fork — the
  finding stays OPEN until the architect review ratifies it.** The prompt
  offered "mask host+tail vs raw-behind-auth" and forbade secret-classing
  the key; it did not prescribe a shape. Shipped: a credential-SHAPED mask
  (`[A-Za-z0-9_-]{20,}`) applied to the **path+query tail only**, so the
  scheme+authority survives. Measured basis: the operator's URL is 66 B with
  exactly one 26-char run at path-segment lengths [2, 26], and its longest
  host label is 14 — a length threshold ON THE TAIL is therefore a
  credential detector, not a guess, while masking the authority would break
  the card's edit/paste UX and misread a cloud-generated host as a secret.
  Deliberate properties, each pinned: self-hosted URLs display RAW (no long
  run exists — correct, there is no credential); the masked form stays
  PASTEABLE (regex, never URL re-serialization, which percent-encodes the
  ellipsis); the class excludes `/` and `.` so a mask can never merge
  segments; query-string credentials are covered. The route ALSO ships
  `rpc_url_masked: <bool>`: the client must know whether it holds the whole
  value or a display form, because the wizard PREFILLS an editable field
  from that exact string (the coupling this ledger flagged — a masked
  prefill invites a lossy write-back). UI consequence, pinned: a masked
  endpoint leaves the box EMPTY (= keep current, the shipped contract) and
  the status line names what is live; a masked string can never be POSTed
  back as a write.
  (b) **The 39d-3 review's `INTERVAL_KEYS` instruction was stale, and is
  corrected rather than satisfied.** It said to remove
  `WALLET_MIRROR_INTERVAL_MS` from `INTERVAL_KEYS`; measured at `cb59ade`
  line 49 read `[INGESTION_INTERVAL_MS, POSITION_CHECK_INTERVAL_MS]` — the
  key was never there (the reconciler landed AFTER the 39a audit row was
  written). Nothing to remove; the tg `/config` row, the plane descriptor,
  the env schema field, the accessor and the service file all went.
  (c) **Item 4 deleted the whole orphan set, not just the knob.**
  `WalletMirrorService.ts` (147 lines, ZERO importers — re-grepped
  case-insensitively across src+tests) is gone. Its body was Eliza residue
  (`this.runtime.getRoom("warmroom")` — an API not on the live path), which
  is the honest reason the service could not be RESURRECTED rather than
  deleted. Also gone: the EnvSchema field, `getWalletMirrorInterval()`, the
  DEFAULT_CONFIG descriptor, the tg Mirror-Interval row. The operator's
  `.env` row was left in place and pinned inert.
  (d) **The twice-typed confirm moved from declined to shipped.** Deviation
  39d-3 (i) had declined it as "worthless until the browser can even SEND a
  token" and explicitly deferred it HERE; 39d-4 shipped it: a pre-POST
  `window.prompt` that aborts the ENTIRE save on mismatch or cancel
  (measured: both abort sites precede the connection POST, so a cancel
  cannot leave a half-saved wizard). Server-side semantics unchanged from
  39d-3: blank = keep current, tail-only echo, and the lockout rule intact
  (env owns the token until a write lands).
  (e) **A recorded KNOWN GAP that named the wrong surface — corrected at
  the 39d-4 review, and the correction is MORE serious than the claim.**
  The close said the AI path "uses XMLHttpRequest, outside the wrapper."
  Measured on this very tree: ZERO `XMLHttpRequest` in src/ (and none ever
  existed at `3e319d4` — the phase's own premise, inherited from the 39d-4
  prompt's stale sentence, was invented); `/ai/chat` goes through
  `deskFetch` and consumes `res.json()` — COVERED. What IS outside the
  wrapper is the page itself: the auth middleware skips only `/ui/`
  (with slash) while the dashboard is served at `/ui` (no slash), and
  `app.use("*")` registered at app.ts:79 AFTER the routes still guards
  them — proven empirically against this repo's own Hono:
  `/ui -> 401`, `/ui/app.js -> 200`, `/setup/summary -> 401`. Setting a
  WEB_TOKEN therefore locks the OPERATOR OUT OF THE ONLY BROWSER ON THE
  BOX — the exact lockout the lockout-RULE was written to prevent. The
  shipped 39d-4 fixture even asserts "open pre-write … clear restores
  open" but never GETs `/ui` with a token set. Fix in 39e item 2a (skip
  the exact `/ui` HTML route like `/ui/`, or serve the shell open and
  gate only the data routes) + pin `/ui` 200-with-token in a fixture.
  (f) **Four self-inflicted defects, recorded because three are the SAME
  mistake and one is the 39a class this ledger bans:** (1) TWICE a patch
  script called its `once()` helper without assigning the result back, so
  the write silently NO-OPPED while printing OK — caught only because the
  on-disk byte count disagreed with the expectation. Every patch since
  re-reads the file and asserts its needles are present (POST-WRITE VERIFY),
  now the standing convention. (2) A plane cleanup `DELETE` issued through
  Python's `sqlite3` without `commit()`: the delete rolled back at close,
  while the same connection's own SELECT still saw its uncommitted write and
  printed "4 rows" — the plane actually held 6. Fixed by an explicit commit
  plus an INDEPENDENT re-measurement. (3) A newly-written assertion was
  **vacuous** — `expect(masked).toBe(cond ? masked : masked)` is a tautology,
  the 39a fake-verdict class — replaced with a real invariant measured
  against `configService.effectiveSolRpcUrl()`. (4) A per-line
  no-stragglers scan inflated the suite to **12,794** expects for ONE fact;
  collapsed to one assertion over a collected offender list (937).
  **Lesson: an `expect()` inside a line loop measures LINES, not facts.**
  (g) **Process fact worth keeping:** `git diff --stat` counts changed
  LINES, not bytes — a 177-line diff on this HTML file looked like a
  double-apply until bytes were compared directly, and "bytes" themselves
  differ from character counts on a file with multi-byte copy. Size claims
  in this ledger are BYTES; the cheap decisive check is served-vs-disk
  equality (`GET /ui` == the file), which also proves the running desk
  ships the final UI.
  (h) **Deliberately NOT done:** 39c observability; the
  MAX_DEPLOYED/MAX_DAILY_LOSS/KILL_SWITCH rows (named NOT-scope by the
  prompt — that is 39e); no supervisor command file for `/dev/restart`;
  no secret-class on SOLANA_RPC_URL (the prompt forbade it and the card's
  edit UX depends on the value being visible-when-raw).
  (i) **I closed item 2 prematurely and a structural assertion caught it ~4
  minutes later — the anti-vacuity rule working on ME, recorded because the
  ledger is allowed to be wrong but not to stay wrong.** The 23:28 close
  entry declared item 2 DONE at 294/0 (937, 35) / 1,715,272 B. While
  VERIFYING its own proof column ("every feed flag is writable AND hot") I
  diffed `FEED_FLAGS` (9) against the reconciler's `INGEST_FLAG_KEYS` (10)
  and found **`INGEST_BIRDEYE_TOP_TRADERS` carried a ConfigKey + a zod
  schema case + hot membership but was in NEITHER hand-enumerated list**: no
  summary row → no checkbox, and `/setup/feeds` would 400 it. That is the
  identical class the 39d-3 review named for the trio (key ≠ writable), and
  it was PRE-EXISTING — pre-fix `FEED_FLAGS` had 5 entries and never
  contained it. Shipped in-phase: added to `FEED_FLAGS` + the summary map,
  and `INGEST_FLAG_KEYS` EXPORTED so parity is asserted by DERIVING from the
  engine's own `sourceRegistry()` instead of trusting a third hand-list.
  Proof the new test is not decorative: run BEFORE the app.ts fix it went
  **RED naming that exact flag** (`notListed = ["INGEST_BIRDEYE_TOP_TRADERS"]`),
  and RED9 joined the probe (0/8 pre-fix → 8/8 phase). Two general lessons:
  **a hand-enumerated list of another module's exports is a bug factory** —
  assert against the source of truth (second occurrence in two phases: the
  39d-3 trio, then this); and **"suite green" ≠ "scope done"** — the suite
  was green at 294 while item 2 was still open, because no test derived the
  flag set from the engine.
  (j) **I re-created this repo's OWN documented dotenv footgun in `.env.example`,
  and my dedup attempt then silently no-opped.** Item 2 added a
  `INGEST_MIGRATION_EDGE` row — but the file ALREADY had one, with an accurate
  comment, so the example env shipped a duplicate key. That is exactly the
  `DRY_RUN`/`DRY_RUN_MODE` last-wins trap the ledger warns about, and the
  RECIPES_ENABLED deviation's "keep exactly one line" rule. Worse, my first
  dedup patch searched with a **CRLF** pattern; `.env.example` is **LF**, so it
  found 0 matches, wrote the file back unchanged and printed a success-looking
  report (Deviation (f) again — a patch that computes and never lands). Fixed by
  removing MY row and keeping the pre-existing, more accurate one, then
  re-measuring the whole file for duplicate keys: **NONE** (5,497 B, 2-line
  comment-only diff). Two rules to carry: **grep for a key BEFORE adding an env
  row** (the same enumerate-every-authority lesson as 39d-3's flagSeed), and
  **measure a file's line endings before anchoring** — and the review
  STRIKES the "STATUS.md was CRLF for 39d-3" clause: it was false
  (`git show cb59ade:STATUS.md` = **0 CRLF**; every blob of this file,
  `99eee67`/`3e319d4`/`5e2eea2`/HEAD, = 0 CRLF; `core.autocrlf` unset;
  no `.gitattributes`; ZERO tracked files contain a CR byte). Line
  endings are not even per-file here — THIS repo is uniformly LF. The
  recurring "CRLF" belief was a transport artifact (a tool escaping
  `\r\n` inside its own error message, quoted into prose three times
  across three phases). Standing convention now: edit with the
  tool-default LF, anchor on single lines when possible, and treat any
  line-ending claim as false until `od`/blob-bytes prove otherwise.
  (k) **…and the same trap on the OTHER end of a patch: a newline-SENSITIVE
  post-write verifier produces FALSE failures on a hard-wrapped file.** Three
  times in this close a patch had landed correctly and my own verification then
  reported FAILURE, because the needle spanned a line break the file did not
  contain (`Boot registrations UNCHANGED` is wrapped as `Boot\n  registrations`;
  a `// All TEN entries` needle missed because the real line began `…write it).
  All TEN`). Each false alarm cost a full diagnostic round, and the risk is not
  only wasted time: a needle tuned until it passes by accident can certify an
  edit that never happened — the 39a fake-verdict class, arriving through the
  verifier instead of the product. Rule to carry: **match anchors with exact
  bytes (line endings measured first), and verify results NEWLINE-INSENSITIVELY**
  (`re.sub(r"\s+", " ", text)`) plus one exact-bytes needle for the shape that
  matters. Cheap corollary, also true this close: an aborted `once()` guard
  leaves the file UNCHANGED, so "the patch failed" and "the file was edited"
  must be re-read from disk, never inferred from which script ran last.
- 39d-2: **scope judgments + process lessons** (all four user-locked
  decisions honored verbatim: DELETE ×5 orphans, RETIRE the dry_run
  dropdown, MIGRATE the 2 llm rows, feeds = STATUS ONLY no copies).
  (a) **RugCheck joins the wizard as `RUGCHECK_API_URL`** (plain URL, NOT
  a secret, new plane key + z.http-ish validator + FEED_URLS whitelist):
  plan row 39d-2 names "RugCheck keys" under Data feeds, and the deleted
  orphan was `RUGCHECK_MAX_SCORE` — a DIFFERENT key; the live reader
  (`ContractForensicsService.ts:23`, boot-order env getter) stays exactly
  as the 39a verdict (c) said, RESTART PENDING badge in the UI. (b) The
  wizard's Connection fields are **read-only this phase** (RPC host,
  WEB_TOKEN): their engines are boot-order (39a verdicts), and shipping
  an editable field that changes nothing would recreate the 39a FAKE
  verdict — status + honest badge instead; 39d-3 lands the writes. Model
  fields DO write (LLM reads are per-call = hot). (c) Feed KEY writes
  land on the PLANE (`GMGN_API_KEY`/`BIRDEYE_API_KEY` secret class) but
  engine readers stay env this phase — the summary shows BOTH resting
  places honestly (`source: plane|env|unset`, `(from .env)` tail) with
  the RESTART PENDING badge; this is the locked "status only, no copies"
  decision honored (no plane→env copy, no env→plane steal).
  (d) `POST /settings` whitelist = plane key set (lowercase input →
  uppercase key map in app.ts); `llm_api_key` input now writes the plane
  SECRET `OPENAI_API_KEY` (39d-1 flags it; absorb maps the legacy name
  there), never settings.db again. (e) **PROCESS LESSON — `sed -i '$ d'`
  is a loaded gun on files with NO trailing newline:** my deploy-proof
  probe (`echo >> ; sed -i '$ d'`) deleted `main().catch(console.error);`
  from index.ts (the append concatenated onto the newline-less last line,
  so the delete removed the STATEMENT not my probe). The desk then
  "reloaded" into an imports-only process that exited 0 — silent dead
  desk, no crash trace, health refused. Recovered by restoring the call
  + relaunching the supervisor (new **PID 13049**, old PID 7 dead — the
  ledger's ops facts now say 13049). Probe protocol going forward: probe
  with a CONTENT edit that keeps the file syntactically complete
  (e.g. modify a comment line), never append-to-then-delete-from a file
  whose end-of-file newline you have not verified. (f) **`bun --watch`
  does NOT re-exec on a bare `touch`** (metadata-only mtime bump) — only
  on content change; the 39d-1 close's no-op-touch reload claim predates
  this measurement. Deploy-proof therefore = make the final edit a real
  content change where possible, else one comment-line edit, and cite
  the boot marker pair at/after it.
- 39d-1: **scope judgments + mechanism notes** (every locked decision
  honored verbatim; none reopened). (a) The seed mapper ships as
  `seedDryRunMode(rawA, rawB)` — PURE over raw strings — and `isDryRun()`
  was KEPT as a thin non-memoized legacy wrapper (env.ts): the prompt
  allowed "its memoization may cache only until a persisted value
  exists"; I deleted the memoization instead — the ceiling was the bug,
  and a pure wrapper keeps any straggler import honest. Fixtures pin the
  table without touching process.env. (b) `tradeExecutionService.paperMode()`
  is the single gate mapper (public on purpose: routes + fixtures mirror
  THE executor's expression rather than re-deriving it — 39a lesson); its
  import into app.ts adds no cycle (TES never imports web). (c) Secret
  class ships WITHOUT a write path (user-locked): the 5 flags have EMPTY
  defaults so nothing moved from env; redaction covers set()-success-log,
  `configUpdated` payload, `getAll()` (GET-mask "set" + `secret:true`
  marker) and the tg `/set` echo; `setString` (log-level bypass) emits a
  redacted event too. (d) `configUpdated` payload shape changed from raw
  value to display value — zero subscribers existed in src/tests at close
  (audited), so the contract change is safe; 39d-3's reconciler gets the
  redacted stream by construction. (e) KILL_SWITCH env remains a
  fail-safe OR *ahead* of the cache (`cacheOn || envOn`): you cannot
  disarm an env-set kill switch from the UI — deliberate, the env posture
  is operator-sovereign until 39d-3 says otherwise. MAX_DEPLOYED/MAX_DAILY_
  LOSS NOT moved to the cache this phase (audit said LIVE-cache, but the
  39d-1 prompt scopes kill-switch; caps stay env — logged for 39d-3).
  (f) Interlock additionally REFUSES a LIVE boot while the kill switch is
  on (new refuse rule, ordered before the keypair checks; park-thread
  decision shipped — a kill-switch boot cannot accidentally trade). The
  tg `/dryrun` toggle keeps its no-confirmation behavior (the typed-LIVE
  confirm lives on the header pill where LIVE state is persistently
  visible; the prompt only demanded the pill confirm). (g) The 39a
  mirror fixture (`web-knob-wiring` dry_run test) was UPDATED to compare
  against `paperMode()` — code-wins ledger rule: its old `isDryRun() ||
  …` expression encoded the dead 0C ceiling and would have gone red the
  first time the desk legitimately went live; the other 39a assertions
  untouched. (h) Live-desk evidence came from 39d-1-ONLY surfaces (the
  new route, the new /desk wallet fields, the pill in served HTML) — the
  `Scheduling Gamma` marker alone cannot distinguish reloads of new vs
  old code, so the route probe is the stronger proof; the fresh boot
  markers + gamma ticking are recorded in Last verified green. (i) The
  fixture's plane writes were restored exactly: `KILL_SWITCH` row deleted
  (plane had none), `DRY_RUN_MODE` restored to its pre-test cached value
  via the shipped setter (row back to `true`); `/swarm/dryrun
  {paper:true}` on the live desk is an idempotent write of the value it
  already had. (j) `getHouseKeypair()` warns "No private key set" on bare
  /desk requests in test/launcher envs — pre-existing warn behavior, now
  visible in the /desk path too; harmless, recorded.
- 39a: **audit held its scope — no refactor — but 3 wiring fixes shipped
  under the prompt's explicit "wiring exists + broken" exception, each
  pinned in `tests/web-knob-wiring.test.ts`; ALL 4 tests measured RED
  against the pre-fix tree (1 pass / 3 fail) before the fixes landed, so
  every fix is load-bearing.** (a) `src/web/app.ts` `/swarm/status`
  `dry_run:` raw `process.env.DRY_RUN === "1"` → `isDryRun() ||
  configService.getBoolean("DRY_RUN_MODE")` — mirrors TradeExecutionService
  :718, the line deciding whether a buy touches the chain (+1 import line).
  Measured live: the desk showed "Live" while paper-trading; flipped to
  `dry_run:true` on the running desk post-reload. (b) `src/web/ai.ts`
  sample_tape: the dynamic import `../../tape/backtest.ts` resolved
  OUTSIDE src/ (the tool ALWAYS errored — reproduced live on :3000);
  fixed to `../tape/`, AND the result mapping fixed —
  `result.policies.map(...)` mapped a field `runBacktest` never returns
  (real shape: `{strategy_id,n,median,green,rugs,rugRate}`), and the call
  passed `window_hours` as the REQUIRED first arg (CompiledRecipe); a
  minimal probe recipe stands in (no recipe is in the assistant's scope).
  ~25 lines with comments — slightly beyond one line, same broken function,
  recorded as a scope judgment. Live post-fix: `{ok:true,result:{ok:true,
  n:8,median:-0.2548,green:2,rugs:3,rug_rate:0.375}}`. (c)
  `src/services/ConfigService.ts` +1 import: `logger` was referenced at
  :407/:448/:453 with NO binding — `set()` threw ReferenceError AFTER the
  cache+DB mutation (Telegram /set always replied ❌ while state HAD
  changed), `setString()` swallowed it silently. Bound to the LIVE
  LoggerService; `utils/logger.ts` is NOT the intended import — zero-
  importer dead twin (39a finding E). Cycle LoggerService→ConfigService
  pre-exists; verified all cross-module reads here are call-time (neither
  ctor touches the other).
- 39a: **NEW BASELINES: build 1.68 MB (1,684,287 B; was 1,670,878 — delta
  fully explained: the tape/backtest subgraph now bundles through ai.ts's
  dynamic import), suite 222/0 (580, 30).** The 38c "1.67 MB byte-exact"
  contract is superseded.
- 39a: **fixture writes the operator db (disclosed):** the ConfigService
  test drives the SHIPPED setter, which persists — `config_settings
  SLIPPAGE_BPS=50` now exists in the live watchlist.db (== the shipped
  default, behavior identical; harmless, moot once 39b-4 boots from the
  table). The audit's one honest write; it exercised persist→log
  end-to-end. recipes.db: readonly probes only, zero writes.
- 39a: **ledger corrections:** (i) the drift thread's auto_start=1 posture
  is STALE — re-measured 0 (update appended to that thread); (ii) the
  36b-2 stall expectation relied on `.env:78 STALL_SEC=0`, but STALL_SEC
  is NOT in EnvSchema — the line was NEVER readable; measured
  getStallSec()=45, the stall exit has been ACTIVE the whole time (39a
  table: schema addition = behavior change, needs sign-off);
  (iii) index.html untouched — the 4 DEAD /settings inputs are (b) 39b
  scope per the table; the UI correctly binds what it reads.

- 38c: **scope lives on the evaluator instance, not in call-site opts**
  (the seam the P1 needed): a `requireAutoStart` private field set by
  bootAutoStart() and cleared by startMatching()/restartMatching();
  evaluateCandidate threads `this.requireAutoStart` into reloadEnabled. The
  38b prompt's loader-visibility rationale stands — one visibility point,
  the field just makes the per-candidate load AGREE with the boot count.
  Default false ⇒ a bare `new RecipesEvaluator()` (every existing fixture,
  incl. recipes-evaluator.test.ts against the real db) behaves as before.
  Fixture wiring — two Bun 1.4.2 mock.module findings, both measured:
  (1) `?query` does NOT propagate to a module's internal imports (an
  import.meta.url probe: a `?q`'d holder still receives the PLAIN instance
  of its deps) — so a fresh evaluator instance alone never reaches a fresh
  db.ts; (2) mock.module binds consumers at LOAD time — importing plain
  db.ts (or anything importing it, e.g. gate-predicates.test.ts's
  RecipesEvaluator) BEFORE installing the mock permanently binds the REAL
  (operator-db) instance for every later consumer, ?query included. The
  working order: fresh `?query` db.ts instance first (the `?query` load
  does not populate the plain registry), mock.module(plain → fresh
  namespace), THEN plain-import the shipped evaluator so its internal
  db.ts binding resolves through the overlay — the same mechanism
  no-strategy-no-buy.test.ts relies on. afterAll re-installs the real
  exports (?query snapshot — module eval opens no db, no side effect).
- 38b: **auto_start scoping = loader visibility, not buy permission**
  (measurement-forced, the 38b prompt demanded the rationale): `startMatching`
  is a global singleton gate and `enabledCount` already drives watcher gating,
  matcher reload, and `/swarm/status` counts — a second buy-permission check
  could disagree with those three. So `loadEnabledRecipes({requireAutoStart})`
  is the ONE visibility point: `bootAutoStart()` (index.ts boot) passes
  requireAutoStart:true; `startMatching()`/`restartMatching()` (manual
  `/swarm/start`, enable/disable flows) use the full enabled set — an explicit
  operator on-switch is not gated by auto_start. Toggle flips land at NEXT
  boot (route comment + UI title say so; no restartMatching on toggle).
- 38b: **MIN_LIQUIDITY/MAX_LIQUIDITY/MIN_HOLDERS KEPT** — the prompt's
  conditional resolved on measurement: their readers are the LEGACY
  watchlist-INSERT filter blocks in `poll()` (:245-257) and `recheckPending()`
  (:344-359), NOT the buy path. Deleting them while recipes are OFF would
  change what feeds the watchlist → committee path (insert-side gate,
  orthogonal to fallback death). The maybeBuy `recipePath ? … : legacy`
  ternary — the fall-through — died as planned; the insert-side blocks are
  40a's deletion targets (watcher becomes plan-driven emitter). mig-edge-v1
  mirrors their numbers so the enabled-recipe path reproduces the filter.
  NOTE: there is no `recipePath` identifier in poll()/recheckPending — the
  session-summary framing of "legacy branch in both" mapped to these blocks.
- 38b: **executeBuy's 3rd param is a CONVICTION score, not SOL** (measured
  TradeExecutionService.ts:673 signature + :700-706 sizing:
  `size = MAX_TRADE_SIZE_SOL * clamp(0.5, 1.25, conviction)`). The dead
  fallback's `0.75` therefore bought at **0.0525 SOL** (live .env
  MAX_TRADE_SIZE_SOL=0.07), NOT 0.75 SOL — historic sentinel rows are
  0.0525-SOL-sized. The seed's `size_sol: 0.75` mirrors the SAME scale
  semantics (recipe size scales conviction; it does not pin SOL). Recorded in
  the maybeBuy NOTE + seed meta. No behavior change shipped.
- 38b: **maybeBuy no longer calls `isMatching()`/`getEnabledCount()`** —
  `evaluateCandidate` gates on `matching` itself (early `[]` before any db
  read, measured no-throw with matcher off). Hoisting the candidate build +
  calling it unconditionally removes two states that could disagree with the
  evaluator's own. `pool-age-clock.test.ts` still stubs both; harmless.
- 38b: **UI toggle lives on the strategy LIST row, not the editor** (the row
  is where status + enable/disable actions already render; GET /strategies
  gained the column in the same route). `POST /strategies/:id/auto-start`
  body `{auto_start: bool}` (default true when field absent); GET row list
  now returns `auto_start`; `/swarm/status` gained `auto_start_count`
  (enabled AND auto_start=1, readonly `better-sqlite3` open, `null` when the
  db is missing/unreadable → UI hides). Editor surface untouched (39b owns
  dashboard work).
- 38b: **migration lives in `getDb()`** (CREATE gains the column; existing
  dbs take the PRAGMA-guarded ALTER) — verified live: operator recipes.db
  migrated by `bun --watch` hot-reload with zero manual steps. `upsertRecipe`
  deliberately never touches the column (edits preserve it; new rows = 0).
  `RECIPES_DB_PATH` env override added to db.ts for fixtures (production
  sets nothing; read once at import).
- 38b fixture-found (Bun 1.4.2, extends the 38a mock record): `mock.restore()`
  does NOT unbind a `mock.module` for modules LATER test files import —
  mocking db.ts reddened `tests/recipes-evaluator.test.ts` until afterAll
  re-installed the captured real exports (`{...await import(...)}` snapshot).
  `describe()` callbacks are sync — the `?query` fresh-module imports must
  use top-level await. `better-sqlite3` `readonly:true` throws if the file
  doesn't exist — call getDb() (via loadEnabledRecipes) before the readonly
  probe open.



- 38a: **committee anchor id = `recipe:committee_v1`** (prompt suggested
  `committee-v1`): the `recipe:` prefix is the namespace web/app upserts
  (`recipe:${name}`), PositionManagerService exit lookups, and compileRecipe
  ids already share — one string joins positions, tape, book, and backtest.
  Seed `artifacts/examples/committee_v1.recipe.json` ships **gates=[] and
  exits={}**, both load-bearing: exits={} ⇒ PMS env fallback identical to
  `undefined` (attribution ≠ behavior change); gates=[] would match EVERY
  mig_edge candidate if someone ENABLES it (matcher ignores `sources`,
  measured) — `meta.import="draft"` pins import mode, fixture asserts both
  empties.
- 38a: **trade_journal untouched** (prompt item 3 was conditional: "if the
  desk writes strategy_id into journal rows, surface the join"). Measured:
  journal has no strategy column and needs none — the join is end-to-end via
  `positions.strategy_id` → TradeBookService → `/book` `by_strategy`
  (live-verified). A journal column would duplicate state; UI owns 39b.
- 38a: **extra in-phase fix — `migrationGrid.main()` import guard**
  (discovery, not scope): `main()` ran unconditionally at module scope, so
  EVERY import of migrationGrid.ts (backtest.ts ⇒ backtest-worker.ts on every
  desk-triggered run, and now the required 38a fixtures) executed ~185s of
  tape analysis at import and polluted stdout before the JSON. Guarded
  `if (import.meta.main)` — direct execution unchanged (measured: worker 4s;
  first 38a suite run without the guard: 347s vs 219ms with).
- 38a: `decisions.ts` split into exported `ensureDecisionsTable` +
  `insertDecisionRow` (same SQL, same fire-and-forget path) so fixtures drive
  the shipped write against temp dbs (DEV-PROCESS v1.2); `strategy_id` joins
  the existing PRAGMA-guarded additive-ALTER pattern (source/conviction
  precedents). New index `idx_decisions_strategy`. Stale 15B comment
  ("populated by harness, not Gamma") corrected.
- 38a fixture-found (Bun 1.4.2 — record for future mocks): `mock.module`
  patches bindings of ALREADY-LOADED modules AND module-internal calls; the
  2nd arg is a FUNCTION returning exports. Snapshotting imported functions
  into consts is NOT enough (the real `insertDecisionRow` ran, but its
  internal `ensureDecisionsTable` call resolved to the mock ⇒ INSERT failed
  on missing column). Fresh-instance import via `?query` suffix is the seam
  for unmocked shipped code; `mock.restore()` in afterAll prevents
  process-wide leakage.
- 38a: gamma evaluator full-file rewrite during edit collapsed some
  multi-line returns to one-liners — `git diff -w` re-verified: 1 deleted
  line total (the executeBuy arg), semantics unchanged.

- 37c: **threshold table (all prompt-derived; no user sign-off available
  in-session, so per the prompt: shipped defaults, every number recorded —
  see `ALPHA_HEURISTIC` in AlphaNarrativeEvaluator.ts for the live set).**
  Organicity = 1 − (0.7·max(bot,0) + 0.3·cashtagSpamRatio), capped 0.70 when
  bot unknown (bot<0 = not queried; unknown ≠ organic). Bot-farm FAIL ≥ 0.60
  (prompt “>60% bot farming”); bearish DISSENT at bot ≥ 0.90 AND accel ≥ 3.0
  (prompt “90%+ bot farms” on “massive pump”); bullish DISSENT at tweets ≥ 15
  ∧ organicity ≥ 0.70 ∧ accel < 0.5 (prompt “viral momentum despite low DEX
  metrics”); PASS needs narrative ≥ 0.55 ∧ organicity ≥ 0.55 ∧ chatter ≥
  0.30 ∧ bot < 0.40 (prompt guideline #1), confidence
  clamp(0.70 + 0.15·narrative + 0.15·organicity, ≤ 0.95) (prompt band
  0.7–1.0; heuristics never reach 1.0); FAIL on queried-0-tweets (quiet is
  evidence — the dark case DISSENTs instead, prompt NOTE) or narrative <
  0.30 (guideline #2 “low chatter/generic ticker”); DEFER only on thin data
  (≤2 tweets + no samples + accel ≤ 1.2 + buySell∈[0.8,1.2]) or borderline
  (conf 0.30 / 0.45 — both < 0.5 so the deferMinutes formula re-evaluates
  ≥60–66 min). Narrative = 0.40·platforms/3 + 0.30·chatter/10 + 0.20·
  min(accel,3)/3 + 0.10·buyPressure(1.3 full / 1.0 half) − 0.10 if
  dexBoosted; dark Twitter enters chatter NEUTRAL at 0.50.
- 37c: **semantic change recorded (behavior, not just mechanism):** old LLM
  path DEFERred on its own failure/invalid output (`used_fallback: true`);
  the deterministic scorer always produces a real verdict — fallback-DEFER
  is gone, DEFER now means “thin/borderline evidence”. `used_fallback: true`
  now only on the 8C social-unknown DISSENT. Mixed-era watchlist rows
  (LLM-era alpha scores) untouched — no migration (per draft (c)); tape
  analysis of conviction history must treat pre-37c rows as a different
  scorer era.
- 37c: `alphaEvaluateNarrative` exported (was module-private) so fixtures
  drive the shipped function (DEV-PROCESS v1.2 mapper rule); still called
  only from `evaluateAlphaNarrative` in prod. Trade-verb DEFER branch +
  invalid-decision DEFER branch + parse-fail DEFER branch all died with the
  LLM (single-source generator cannot produce them); the no-trade-verbs
  invariant survives as a fixture assertion instead.
- 37c: ledger drift fixed in this commit — STATUS.md is **LF** (measured
  `file`, 0 CRs), not CRLF as an earlier memory claimed; DEV-PROCESS.md
  also LF.
- 37b: decision = CUT on the prompt's own rule (0/7 users AND no 1:1
  primitive mapping — audit: TradeExecutionService exposes only
  executeBuy/executeSell; no set_aside/transfer/pause verbs anywhere in
  PositionManagerService). Measurements recorded under the locked decision.
  Tolerance mechanism = **default strip** (not `.strip()` call, not
  optional-but-ignored): `rules` is simply absent from `RecipeSchema`, so
  zod silently drops it on parse — fixture-proven incl. the old full
  sub-shape. `hydrateCompiled` exported for fixtures (pure, no db access).
  Editor removal also deleted the strategy-detail Rules summary and the
  `.rule-row`/`.summary-rules` CSS selectors; whole-page JS re-parsed (new
  Function) to prove no syntax damage from the surgery.
- 37b architect review (2026-12-09, post-close): **PASS, all four v1.2
  steps.** Diff vs Decisions clean (8 files, all prompt-scope). Close claims
  re-verified live: 172/0 (391 expects, 23 files); /strategies serves all 7
  legacy rows on current code; engine.ts has zero importers outside
  src/rules/ (dormant claim true); no rules refs left in the builder surface
  (comments only). Load-bearing evidence RE-MEASURED independently: rules
  census 0/7 (table is `strategies` — a first query guessing `recipes` failed
  loudly, the prompt's column warning earned its keep); executor-verb grep
  confirms zero set_aside/transfer/pause hits in the money services. SCOPE
  NOTE for the strategy-builder roadmap: 37b cut only the never-used rules[]
  side-vehicle (timer/pnl triggers → wallet verbs). The builder core —
  sources + gates[]/predicates + exits + entry_delay + size — is untouched
  and grows in 40a (EvaluationPlan: beta/alpha toggles, weights, threshold).
  CUT narrows nothing the UI ever built; it deletes a parallel, unbuildable
  contract.

- 37a-3: **fixture-found gap fixed in scope:** the recheckPending facts
  omitted `source_clock_ms` (the poll path had it) — `entry_delay`
  enforcement was inert for candidates routed through the pending map. One-
  line fix (`source_clock_ms: item.completeTimestamp`). The new fixture
  caught it on first run because it asserts forwarded CandidateFacts rather
  than stubbing them — same latent-bug class as 37a-2's db.ts finding.
  In-scope (watcher mapper wiring), recorded here.
- 37a-2: **pre-existing latent bug found and fixed in passing:** the live
  evaluator reads `compiled.entry_delay_sec` / `compiled.size_sol` but
  `db.ts` never persisted those fields into `compiled_json` — recipe
  `entry_delay_sec` was silently inert on the LIVE path (backtest always
  recompiled from recipe_json so it honored it). 37a-2's blob write now
  persists both + `hydrateCompiled` recovers them from recipe_json for old
  rows. Effect: the first restart (RECIPES_ENABLED=1) activates entry_delay
  live for the first time. Locked semantics unchanged; this is the ledger
  disagreeing with code, fixed in the same commit.
- 37a-2: `CandidateFacts` gate naming for volume = `vol_1h` (NOT the census'
  tape-column name `vol_1h_usd`) — gate fields map to fact keys through
  `GATE_FACT_KEYS`, facts mirror gate vocabulary 1:1. Recorded so nobody
  "fixes" the mismatch.
- 37a-2: `LEGACY_HANDLED` skip is (field:op)-pair-granular, not per-field —
  the prompt said "existing behavior identical", and per-field skips would
  have re-introduced silent drops for unhandled ops on legacy fields
  (e.g. `liq_usd eq`). Predicate reasons replace legacy reasons when the
  generic loop fails first (e.g. `liq:undefined` → `liq_usd:undefined`) —
  reason-string drift only; pass/fail identical.
- 37a-2: backtest gate facts additionally map holders/top10 from the
  migration `raw_json` (not in the prompt's parity list) — without it,
  generic predicates on those fields fail closed in replay while passing
  live. Same engine, same skip set; recorded in open threads with the
  creator_status gap.
- 37a-2: `getTicksForMint` entry SELECT extended with vol_1h_usd +
  pair_created_at_ms (only the entry SELECT; window SELECT untouched) —
  required for entry-tick parity; Tick interface gained both as optional.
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

### 39e (2026-12-13)
- **(a) My own afterAll leaked 2 plane rows on its first run — the 39d-4
  (f) ordering class.** The cleanup DELETED the created rows, then
  cache-restored them via `configService.set()` — and set() PERSISTS, so
  the MAX_* rows came back (measured 6 rows; values were the env seeds, so
  boot was neutral, but the invariant is the invariant). Fixed: restore
  caches FIRST, delete rows LAST, then measure. The post-run re-measure
  rule caught it within one cycle — that rule is why the leak never
  shipped.
- **(b) New standing rule discovered the hard way: a fixture that fires an
  AUDITING engine path must clean its audit rows.** The daily-loss halt
  calls `notifyDailyLossHalt` → `watchlistService.logTradeJournal` → an
  append-only `trade_journal` BUY_FAILED/HALT row per process run (the
  notify throttle is per-process). 7 rows accumulated across my fixture
  runs before I noticed; the fixture now DELETEs its own rows by exact
  signature (measured 8→0 after a run). Plane discipline was never the
  only db discipline.
- **(c) The 39d-4 review's item-2a premise was wrong on measurement — and
  the real defect was bigger.** `/ui` did not 401 pre-fix (200 via
  registration order, re-measured in-process with a token). The actual
  lockout: `POST /setup/connection` 401s once ANY token exists — the
  browser cannot set the first token, and with WEB_HOST=0.0.0.0 the only
  recovery is a db poke. 39e fixed the measured defect and pinned both
  facts; the review's premise correction is recorded in its own ledger
  entry, unchanged.
- **(d) build +1,345 B accounted code-only** (comments stripped by the
  bundler); no silent re-baseline, arithmetic in the green bullet.

## 38b close review (2026-12-10, in-close audit per DEV-PROCESS v1.2)

- **PASS on mechanism + decisions.** Locked "fallback death" shipped with no
  fallback: `maybeBuy` reaches `executeBuy` ONLY through `passing[0]`;
  every other exit returns after logging (`no_strategy` or per-recipe
  reasons); `let tradeSize = 0.75` is gone (remaining `tradeSize =` grep
  hits: the deletion NOTE comment :15 and the match-path
  `const tradeSize = passing[0].sizeSol ?? 0.75` — 0.75 kept as the default
  ONLY to preserve executeBuy's own signature default when a recipe omits
  size_sol). Locked "not
  auto-enabled on restart": column DEFAULT 0, boot scopes to auto_start=1,
  no code path sets the flag except the UI route. Append-only honored:
  positions rows never written, strategies gains a column only (ALTER, no
  UPDATE of existing rows beyond the column default). recipes.db still
  gitignored; seed ships in-repo, NOT auto-inserted.
- **Close claims re-verified:** 212/0 (547, 28) re-run on the final tree;
  build 1.67 MB; side-desk smoke clean (see Last verified green); live desk
  final-src confirmed via reload marker 22:49:38 == web/app.ts mtime
  (index.ts 22:48:51 earlier — same watch cycle, later edits win); new routes
  exercised against the LIVE desk on :3000 (auto-start ON→OFF round-trip,
  value restored). The 38a-review hazard "fallback is the ONLY live buy
  path" re-measured as CLAIM-CARRIED: 0 new sentinel rows since reload while
  the watcher kept polling (9 historic rows untouched).
- **RE-MEASURED, load-bearing for 39a:** `GET /strategies` returns rows
  sorted by updated_at DESC incl. legacy bare ids (`test_liq_range`,
  `test_holders_high` — auto_start=0 like everything); `/swarm/status` shape
  `{ok, process, matching, recipes_enabled, auto_start_count, dry_run}`;
  ConfigService already keys MAX_TRADE_SIZE_SOL (36/192/500) — 39a's table
  must record whether the /settings UI surface is wired for it; live .env:
  RECIPES_ENABLED unset, MAX_TRADE_SIZE_SOL=0.07, DRY_RUN=1.
- **Known-benign:** Telegram 409 while two desks poll; swarm.log rotation
  means live-window greps must cover swarm.log.1 (rotation boundary at the
  22:49:38 reload).

## 38a close review (2026-12-09, in-close audit per DEV-PROCESS v1.2)

- Diff vs Decisions: "gamma = sole arbiter" untouched (formula, vetoes,
  thresholds byte-identical — `git diff -w` on the evaluator: 1 deleted line,
  the executeBuy arg); "never auto-insert recipes" honored (seed is repo
  JSON + draft import; operator strategies.db confirmed WITHOUT
  `recipe:committee_v1` post-close); "append-only tape" honored (additive
  CREATE/ALTER/index; fixture proves old rows keep NULL, never UPDATEd);
  "backtest==live parity" preserved (no gate/exit semantics touched;
  exits={} ⇒ PMS env fallback identical to `undefined`).
- Close claims re-verified live: 203/0 (501 expects after the index-
  ordering fixture addition, 27 files — re-measured on the final tree);
  build 1.67 MB; side desk 3100 boot
  clean (pidfile parked/restored, live PID 6509 untouched); reload measured
  (`Scheduling Gamma` 18:39:41 + sentinel position 19:13:15 + 13 attributed
  tape rows); worker 4s with strategy_id in JSON.
- What the next phase depends on, re-measured at close:
  `positions.strategy_id` census = 3517 runner_delay / 1604 NULL / 189
  clock / 136+4 test rows / 1 sentinel (the 3 new NULL rows since the
  37c-era 1601 census are pre-38a buys from the 18:38/18:39 reload churn —
  the desk hot-reloads on ANY src save; positions created between reloads
  ran old code). `/book` by_strategy serves: none=1597 trips (= 1604 NULL
  minus 7 open). Committee anchor has ZERO rows anywhere yet (Twitter-dark
  ceiling — attribution cannot be observed on gamma until a BUY happens;
  the watcher sentinel is the live proof today).

## Draft NEXT-PROMPTs (starting points — the operative one is always regenerated at close)

**39e — (CLOSED green 2026-12-13) kill or wire the three knobs 39a left FAKE/urgent** (`KILL_SWITCH`,
`MAX_DEPLOYED_SOL`, `MAX_DAILY_LOSS_SOL`) — DRAFTED at the 39d-4 close
2026-12-12; the OPERATIVE prompt is the fenced block at the foot of this
file. **Do NOT start it before the 39d-4 architect review PASSES.** 39c is
deliberately not promoted — see "What 39d-4 did NOT touch".

**37b — rules decision.** Corrected path: the rules engine is
`src/rules/engine.ts` (NOT `src/execution/rule-engine.ts` — that ledger path
was wrong; measured 37a-2: no such file). `evaluateRules(rules, context) ->
FiringAction[]` is pure/side-effect-free, unit-tested in
`test/rule-engine.test.ts`, and has ZERO production callers (grep-confirmed
37a-2). Recipe schema carries `rules` (trigger: timer|pnl|wallet_size;
action: set_aside|transfer|resize|pause; editor UI exposes the field via
ingredients.ts rule_triggers/rule_actions). Decision per prompt: (a) WIRE —
call `evaluateRules` inside `PositionManagerService`'s existing per-position
tick (the ONE exit engine; rules run inside it, not as a second engine),
map FiringActions to its primitives (which of set_aside/transfer/resize/
pause already have executor support? audit `tradeExecutionService` first);
or (b) CUT — remove `rules` from schema + editor + ingredients catalog +
ai.ts prompt. Evidence first: grep tape/backtest for rule-shaped setups and
check whether any authored strategy uses rules at all (`SELECT
recipe_json FROM strategies` — read-only, .eliza db; if zero users, CUT is
the honest default and costs nothing). Record the decision + measurement as
a deviation-free deliverable. Fixture tests only (stub positions/contexts).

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

**38a — strategy attribution.** CLOSED green this commit (see 38a close
review + Last verified green). Committee anchor `recipe:committee_v1`
(seed JSON, draft import, exits={}); watcher sentinel
`hardcoded:30a-fallback`; tape decisions.strategy_id additive; backtest
+ /book join by id verified live. 40a consumes the anchor (per-recipe
EvaluationPlans replace it; deletion line is IN the anchor's header
comment). The watcher buy path this phase named may die in 40a (locked
decision) — the sentinel naming is 38b's fallback-deletion target either
way.

**38b — kill the fallback (locked decision, see Decisions).** CLOSED green
this commit (see 38b close review + Last verified green + Deviations). The
fall-through + `tradeSize = 0.75` + sentinel writer are deleted; the three
liq/holder consts survived on their measured non-fallback readers (insert-
side legacy filters, 40a deletes). auto_start column + boot scoping + UI
toggle shipped; mig-edge-v1 seed ships in artifacts/examples/ (draft import).
`RECIPES_ENABLED` master-switch posture rides 39a's decision table.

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
with 38a — plan-driven buys carry the plan's recipe id; committee_v1 stays
as the no-plan fallback until every path has one). `MigrationEdgeWatcher.
maybeBuy` stops calling `executeBuy` — emits candidates into the plan path
(38b's sentinel writer dies here). Alpha/Beta/Gamma intervals become one
plan-driven evaluator tick. Fixtures: plan compile, renormalized weights,
beta-off recipe skips forensics, gamma BUY carries strategy_id. This is the
biggest diff in the roadmap — boot smoke + live desk restart verification are
mandatory, never push mid-red. The 37a-2 predicates map (`predicates.ts`) is
the EvaluationPlan's fact-gate foundation — plan gates reuse it, don't
duplicate it.

**40b — gamma policy tuning + UI.** Conviction weights + buy threshold as
backtest sweep params (25R/25S machinery) over the now-deterministic path;
UI editor exposes beta toggle, alpha toggle, weights, threshold; retire
`/swarm/*` vocabulary (open thread).

**37b** CLOSED (CUT — see Decisions + plan row). **37c** CLOSED green —
heuristic scorer live on the desk via `bun --watch` (see Last verified green;
threshold sign-off still open, see Deviations). **38a** CLOSED green —
attribution live on the desk (watcher sentinel measured in operator db;
committee anchor ships but cannot BUY while Twitter is dark, see open
thread). **38b** CLOSED green — fallback dead + auto_start live (sentinel
writer measured dead on the operator db; desk dark-armed for mig_edge until
the user imports/enables/auto-starts + flips RECIPES_ENABLED, see open
thread). **39a** moved to OPERATIVE at the bottom (regenerated at the 38b
close; 38b measurements embedded there).

## 38a architect review (2026-12-09, post-close; 47061d5 audited)

- **PASS on mechanism + decisions.** Locked decision ("every BUY carries
  strategy_id") shipped on BOTH call sites: gamma passes
  `COMMITTEE_STRATEGY_ID` as executeBuy's 6th arg (:163) and stamps every tape
  decision row (:134); watcher fall-through carries the named sentinel
  (MigrationEdgeWatcher.ts:423). Tape append-only invariant honored — additive
  CREATE + PRAGMA-guarded ALTER + index created AFTER the ALTERs (correct
  ordering; a pre-38a table throws on index-before-column); old rows keep NULL,
  never UPDATEd (fixture #3 proves both halves). Seed safety claims verified
  against shipped code: matcher loads ENABLED-only (RecipesEvaluator
  reloadEnabled) and the seed pins draft import; PMS checks every exit field
  `!== undefined`, so `exits={}` ⇒ env fallback bit-identical to `undefined`.
  `recipe:committee_v1` prefix deviation is right — compile.ts:90 and web/app
  POST both use `recipe:${name}`. `diff -w` claim verified exactly: 1 deleted
  line (the executeBuy arg), 22 added comment lines, zero semantic churn.
- **Close claims re-verified:** 203/0 (501, 27) re-run; build 1.67 MB; reload
  marker 19:46:26 == decisions.ts mtime (desk runs final src; tests/ mtime
  19:46:43 post-dates the marker but tests aren't in the desk's import graph —
  claim holds). Live: attributed tape rows 15 (ledger said 14 — grows with
  ticks, consistent); backtest-worker RE-TIMED **1.4s**, JSON carries
  `result.strategy_id` (verified — it nests under `result`, top level is
  `{ok,result}`); /book by_strategy buckets live incl. sentinel.
- **RE-MEASURED, HAZARD FOR 40b (the join 38a builds, 40b consumes):
  14 of 15 tape day files have NO strategy_id column** (measured per-file:
  only tape-2026-12-09 has it; 3,590 rows in 11-25…12-08 predate it), and BOTH
  tape readers open `readonly:true` (backtest.ts:29, migrationGrid.ts:25) — so
  ensureDecisionsTable's ALTER can NEVER heal old files. A naive
  `SELECT strategy_id … FROM decisions` across the corpus throws
  `no such column` on the first old file (reproduced on tape-2026-12-08
  verbatim). 40b must PRAGMA-guard per file (read-side, same pattern) or accept
  attribution only from 2026-12-09 forward. NOT a 38a defect — the additive
  write path is exactly right — but the ledger's "backtest↔tape join by id"
  is forward-only until 40b handles it.
- **RE-MEASURED, STAKES FOR 38b: the sentinel is the desk's ONLY live buy
  path right now.** Fallback rows grew 1→6 since close (buys at 21:12:26
  QNTS, 21:34:26 CLAWDE carry `strategyId: hardcoded:30a-fallback`); gamma
  cannot BUY (37c ceiling), launcher env still `RECIPES_ENABLED=0` (verified in
  PID 6509's environ — a restart does not flip it), matcher never loads.
  Therefore: 38b killing the fall-through while recipes remain OFF ⇒ **zero
  buys desk-wide** until (a) mig-edge-v1 seed imported AND enabled/auto_start=1
  AND (b) the desk relaunched with RECIPES_ENABLED=1 (user action, launcher
  env). Ship order matters more than the prompt implies — see open thread.
- **MEASURED, minor (id-convention drift):** strategies.db carries TWO bare
  legacy ids (`test_holders_high`, `test_liq_range`) beside `recipe:*` rows,
  and positions show both shapes (measured GROUP BY: legacy bare
  test_holders_high=136 + test_liq_range=4 rows beside recipe:* rows n=3706 +
  sentinel 6 + NULL 1604). Prefix is
  correct going forward (both writers add it), but 39b grouping / any
  `startsWith("recipe:")` logic must treat bare ids as legacy, not foreign.

## 38b architect review (2026-12-10, post-close; 3f84b2d audited)

- **PASS on the locked decision + mechanism.** Fallback death shipped clean:
  maybeBuy buys ONLY through a passing recipe; both dead paths (no matches →
  `reason=no_strategy`; matches-but-all-fail → per-recipe reasons) return
  without buying; sentinel writer deleted, string kept in fixtures/ledger for
  historic rows (38a fixture retargeted to assert NO buy — honest tracking, not
  deletion). Kept-consts claim verified exactly: MIN_LIQUIDITY/MAX_LIQUIDITY/
  MIN_HOLDERS readers are the insert-side blocks poll() :245/:249/:257 +
  recheckPending() :344/:349/:359, NOT the buy path. maybeBuy hoist verified
  safe: evaluateCandidate early-returns `[]` on matcher off before any db read
  (:82) — no throw, no crash path. Conviction-scale correction re-derived from
  shipped code: clamp(0.5,1.25,0.75) × MAX_TRADE_SIZE_SOL (.env:57 = 0.07) =
  0.0525 — arithmetic exact; historic sentinel rows were 0.0525-SOL-sized.
  Seed: all 5 gate fields exist in GATE_FACT_KEYS (no fail-closed `:unknown`
  trap) and LEGACY_HANDLED skip prevents double-fire with the legacy filter;
  fixture drives the SHIPPED compiler (v1.2-compliant). upsertRecipe verified
  to never touch auto_start (INSERT column list + ON CONFLICT SET both exclude
  it — edits preserve the flag).
- **Close claims re-verified:** 212/0 (547, 28) re-run; build 1.67 MB; desk
  live on final src (reload marker 22:49:38 == web/app.ts mtime; index.html's
  23:00:16 mtime is HARMLESS — served per-request via Bun.file, verified live
  /ui serves the 38b page: 302 → /ui, 129,522 bytes, 5 auto-start refs).
  auto_start column live in operator recipes.db (cid 7, NOT NULL DEFAULT 0,
  all 7 rows present, 3 enabled all =0). Route re-probed: POST ON→OFF on
  recipe:mig_run_hunter round-trips through GET and the db (restored to 0).
  /swarm/status auto_start_count=0 matches db. Sentinel dead LIVE, re-measured:
  9 historic rows, last entered 21:46:26, ZERO new sentinel rows AND zero new
  positions of ANY kind since the reload (5,459 unchanged) — dark-until-flip is
  the measured live state, exactly as the close reported.
- **DEFECT P1 (latent, arms at the flip): auto_start scoping does not hold at
  the load point that matters.** `evaluateCandidate` re-loads via
  `this.reloadEnabled()` — NO opts — per candidate, ignoring the boot scope.
  Measured on a temp copy of the operator db: `bootAutoStart()` →
  enabledCount=0 (scoping works for the count) but shipped
  `evaluateCandidate(facts)` returned **3 matches, all pass=true** — every
  enabled recipe regardless of auto_start=0. So a RECIPES_ENABLED=1 boot with
  zero auto_start=1 rows does NOT "boot dark" — it buys through ANY enabled
  recipe (test_holders_high + test_liq_range would gate the desk's flow). The
  chosen semantics (loader visibility) is implemented only in the boot-time
  COUNT, not in the per-candidate load. Why fixtures missed it (v1.2
  composition gap — both halves correct, the seam never driven): :219 asserts
  which OPTIONS the mocked loader was called with (mock returns []); :321
  asserts the shipped LOADER filters; nothing drives bootAutoStart + shipped
  evaluateCandidate together. Hidden live only because matching=false
  (RECIPES_ENABLED unset → bootAutoStart never ran; /swarm/status measured
  matching:false). FIX (small, recommended as a 38c micro-phase — 39a is
  audit-only): remember the scope on the evaluator (bootAutoStart sets
  requireAutoStart, start/restartMatching clear it) and pass it into
  evaluateCandidate's reloadEnabled; composition fixture: temp db with one
  enabled+auto_start=0 row and one enabled+auto_start=1 row → bootAutoStart →
  shipped evaluateCandidate sees ONLY the auto_start=1 row; /swarm/start path
  → sees both.
- **Stale line in the 39a prompt (fixed at this review):** "reason=no_strategy
  has 0 live occurrences" was true at close; 5 occurrences now exist (first
  00:34:38, latest 01:41:38). Nuance for the audit: the seen ones come from the
  recheckPending() path (:385) — poll()'s insert-side filters do eat first, but
  the recheck path reaches maybeBuy with facts and logs no_strategy. The
  "don't chase it" framing still holds (it is the 38b path working).

## NEXT-PROMPT — 38c (CLOSED 2026-12-10; kept for the audit trail)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md first — Decisions + open threads are binding. HEAD = the 38b
review commit; bun test = 212/0 (547 expects, 28 files). CAUTION: the live
desk (PID 6509) runs `bun --watch` on THIS checkout — every src save
hot-reloads it; you are EDITING THE RUNNING DESK. Never push mid-red. Smoke:
WEB_PORT=3100 side desk, /tmp/ridsolbot.pid parked then restored; kill the
side desk + prove 3100 free before close. Live recipes state (measured 38b
review): matching=false (RECIPES_ENABLED unset in launcher env), all enabled
rows auto_start=0, desk dark-by-design for mig_edge.

DEFECT (P1, found at the 38b architect review 2026-12-10 — the review section
in STATUS.md has the full evidence): auto_start scoping is implemented only in
the BOOT COUNT, not the per-candidate load. RecipesEvaluator.evaluateCandidate
re-loads via `this.reloadEnabled()` with NO opts — so after bootAutoStart()
(enabledCount=0, scoped), evaluateCandidate STILL sees every enabled row:
measured on a temp copy of the operator recipes.db → 3 matches, all pass=true.
Consequence at the recipes-on flip: a boot with ZERO auto_start=1 rows does
NOT boot dark — the watcher would buy through any ENABLED recipe
(test_holders_high / test_liq_range gate live flow). Contradicts the locked
38b decision ("if none auto-start, the desk boots dark") and the flip is a
user action away.

TASK (micro-phase, one seam):
1. src/services/RecipesEvaluator.ts: the evaluator REMEMBERS its load scope.
   bootAutoStart() sets requireAutoStart=true on the instance;
   startMatching()/restartMatching() clear it (explicit operator start = full
   enabled set, exactly the shipped 38b semantics — do NOT change those
   methods' loader calls). evaluateCandidate passes the remembered scope to
   reloadEnabled. Keep reloadEnabled as the ONE visibility point (38b
   Deviations rationale stands). Default instance scope = unscoped (a bare
   new RecipesEvaluator() behaves as before).
2. COMPOSITION fixture (the v1.2 lesson from this defect — both existing
   fixture halves were correct, the seam was never driven): temp db with TWO
   enabled rows, one auto_start=1 (gates pass for your facts) and one
   auto_start=0 (also passable); FRESH evaluator instance per scenario (do NOT
   mock loadEnabledRecipes here — drive the shipped loader, RECIPES_DB_PATH +
   ?query pattern from tests/no-strategy-no-buy.test.ts):
   a. bootAutoStart() → shipped evaluateCandidate returns ONLY the
      auto_start=1 row (assert recipeId list, not just counts);
   b. startMatching() → returns BOTH.
   Also assert enabledCount consistency: after bootAutoStart,
   getEnabledCount() === number of auto_start=1 rows (the count and the
   candidate path must never disagree again).
3. Live smoke (cheap, no buys at stake — desk is dark anyway): side desk on
   3100 with RECIPES_ENABLED=1 exported in the SPAWN env (launcher stays
   untouched): boot with all auto_start=0 → log shows count=0 AND (probe) a
   candidate evaluates to []; flip one enabled row auto_start=1 via the route,
   restart the side desk → count=1; restore the row to 0. Prove the fix on
   the side desk, not the fixtures alone.
4. Retarget tests/no-strategy-no-buy.test.ts :219 ONLY if its mock-based
   assertions conflict with the seam change (they should still pass — they
   assert loader CALL OPTIONS, which do not change). pool-age-clock.test.ts
   stubs isMatching/getEnabledCount — harmless, leave.
Close: bun test green (212/0 baseline + yours; exact counts, mismatch =
stale tree, stop and report); build 1.67 MB expected; STATUS.md (check 38c
box, deviations if any scope drifted, mark the P1 open thread RESOLVED with
the measurement, last-green sha + counts, regenerate 39a as operative — keep
its 38b-review amendment about no_strategy liveness); commit
`phase-38c: auto_start scope holds at the per-candidate load`; push; stop.
Secrets never in diffs. Architect review of 38c before the next prompt runs.
```

## 38c architect review (2026-12-10, post-close; 9477ab7 + a133be6 + a6c4ef0 + 5795161 audited)

- **PASS on the locked decision + the seam.** `git show 9477ab7` = 3 files, and
  the src diff is EXACTLY the prescribed seam and nothing else: a
  `private requireAutoStart = false` field, `bootAutoStart` sets it true,
  `startMatching`/`restartMatching` clear it in lockstep with their counts, and
  `evaluateCandidate` threads it into `reloadEnabled` — `reloadEnabled` stays
  the ONE visibility point (the 38b Deviations rationale untouched). Default
  scope is unscoped, so a bare `new RecipesEvaluator()` (and the
  recipes-evaluator.test.ts shape) behaves exactly as before — proven by the 3
  unchanged-behavior tests passing against BOTH evaluator versions.
- **Anti-vacuity re-measured personally (the load-bearing fixture claim):
  restored the pre-38c evaluator (`git checkout 3f84b2d --
  src/services/RecipesEvaluator.ts`) and ran the composition fixture → 3 pass /
  3 fail, the failures exactly on the seam-targeting tests (:216 names the
  boot→restart leak). Restored HEAD → 218/0, tree clean.** The fixture is
  genuinely load-bearing. This also resolves the ledger's internal
  contradiction (5/6 in the audit line vs 3 in the close): the measurement says
  3, so the audit line is now corrected above.
- **Fixture quality: above the v1.2 bar.** Drives the shipped loader AND the
  shipped evaluator through the seam — mock.module wraps a real db.ts instance
  on a temp file, so only the module BINDING is mocked while the auto_start
  filter and every gate run real shipped code; asserts recipeId LISTS (not
  counts); asserts enabledCount/candidate agreement, the exact disagreement that
  defined the P1; operator db never written; afterAll reinstalls the real
  exports. Records two NEW Bun 1.4.2 findings worth keeping: `?query` does NOT
  propagate into a module's internal relative imports, and `mock.module` does
  NOT rebind already-loaded consumers (the first draft leaked the OPERATOR db —
  count 1 = runner_delay — which is how the constraint was discovered).
- **Stronger end-to-end proof than the ledger's own (new this review): probed
  the shipped evaluator against a temp copy of the REAL operator recipes.db —
  `bootAutoStart` → count=1 → `evaluateCandidate` returned ONLY
  `recipe:mig_edge_runner_delay:true`; `startMatching` → count=3 → all three
  (test_holders_high, test_liq_range, runner_delay). Boot count and
  per-candidate load agree on production data, including the legacy bare-id
  rows. Pre-38c that first line returned 3 matches (the P1).**
- **Manglement re-verified independently (the user-flagged question):** reflog
  since e24904c shows only my own chain (9477ab7 → a133be6 → a6c4ef0 → 5795161,
  no foreign commit/reset); `stash@{0}` is **2026-09-17** on base f04a6af with
  **zero** src/tests files (`git stash show --name-only | grep -c '^src/|^tests/'`
  = 0 — old .eliza db binary churn); `origin/phase-11a2-dex-pa-fallback` tip is
  **2026-09-30** (abandoned era). Port 3100 free; only tape (53) + desk (6509)
  running; pidfile holds 6509; /health ok; secrets grep of the pushed range = 0
  hits. The PASS-with-no-repair conclusion stands, and correctly needed no
  ledger commit — though the phase made one anyway for the HEAD pointer, which
  is legitimate.
- **Numbers re-measured:** 218/0 (567 expects, 29 files), delta from 38b's 212/0
  (547, 28) fully accounted by the one new file; build 1,670,878 B = 1.67 MB
  (byte-exact claim confirmed); live desk `RECIPES_ENABLED=0` in the launcher
  environ, `/swarm/status` → `matching:false, recipes_enabled:0,
  auto_start_count:1`; ZERO new positions since the 05:51:14 reload.
- **Confirms the LIVE DRIFT thread's stakes with a stronger probe (auto_start
  was all-0 at the 38b review; operator `recipe:mig_edge_runner_delay` now
  carries auto_start=1):** the drift thread already names the consequence (one
  `RECIPES_ENABLED=1` relaunch from real buys) and this review agrees — what is
  NEW here is that the scoped behavior was verified against the REAL operator
  db's row set, not a zeroed VACUUM copy: boot sees exactly runner_delay,
  operator-start sees all 3 including the legacy bare-id rows. That is the
  closest thing to a dress rehearsal of the flip available without touching
  money state, and it passes.
- **Minor undercount (snapshot drift, corrected):** the close said the side desk
  left "2 DRY paper buys"; the shared operator watchlist.db in fact carries 4
  runner_delay rows in that window — QDOGE+QOGE @04:14:28 and QOGE+RUMORS
  @04:52:58, all CLOSED at 0.0525 SOL. Paper-only, attribution correct, harmless
  — the number was read after boot #1 only.
- **Ops note for the next session:** my anti-vacuity probe temporarily reverted
  src/RecipesEvaluator.ts on the checkout the live desk watches, so the desk
  hot-reloaded pre-38c code for ~14 s (markers 05:50:50/05:51:03) before I
  restored HEAD (marker 05:51:14). Zero buys in the window (recipes OFF) —
  recorded so a future reviewer seeing those markers does not read them as
  manglement. Probe pattern is safe while RECIPES_ENABLED=0; do NOT do it after
  the flip.

## 39a architect review (2026-12-11, post-close; ac59ff1 audited)

- **PASS on scope + all three wiring fixes.** The prompt allowed src changes
  only for "a knob's UI wiring already exists and is broken in a
  one-line-fixable way (then fix + fixture)" — all 3 fixes are in that class
  and each shipped a shipped-route fixture per v1.2. Spot-verified every loud
  claim against committed code: (1) pre-fix ConfigService referenced `logger`
  at :407/:448/:453 with NO binding in the module (grep of `ac59ff1^` — only
  the dead utils/logger.ts existed) and the `logger.info` at :453 sits AFTER
  the cache set + DB persist + emit, so the ReferenceError really did throw
  post-mutation (partial-state setter — Telegram /set said "Failed" while
  state HAD changed); (2) the dry_run field mirrored exactly TES:718's shipped
  gate `isDryRun() || configService.getBoolean("DRY_RUN_MODE")` — re-read
  TES:714-719 verbatim; (3) the LoggerService->ConfigService cycle comment is
  accurate: LoggerService reads configService ONLY inside functions
  (getEffectiveLevel :37/:47, setLevel :72/:82), module scope has just the
  LEVEL_PRIORITY const + instantiation — no eval-time read, cycle resolves.
- **Audit table spot-audited (the rows 39b depends on): all TRUE.**
  max_trade_size_sol DEAD input verified (index.html:552/2029/2048 write it,
  zero `getSetting("max_trade_size_sol")` readers in src/); dry_run dropdown
  DEAD verified (SettingsService:47 lists the key, only readers are llm_* +
  virtual_wallet_sol + rebuy_cooldown_sec — never dry_run); the RECIPES_ENABLED
  two-line footgun verified live (.env :26 `=1`, :58 `=true`, supervisor env
  `=0` beats both — pid 7's environ re-checked). `walletMode = "dry_run"` at
  app.ts:886 is a label, not a reader — the DEAD verdict stands.
- **Anti-vacuity re-measured via a NEW safe mechanism: `git worktree add
  --detach /tmp/rev39a ac59ff1^`** (node_modules symlinked, fixture copied).
  Pre-fix tree: fixture file **0 pass / 4 fail**, full suite **218 pass /
  4 fail** — exactly the 4 new tests, zero collateral. The close's "1 pass /
  3 fail" was an intermediate-state snapshot; the honest number is 4/4 RED.
  This pattern is the right answer to the 38c-review ops warning ("never
  revert src/ on this checkout once recipes are ON"): a worktree never touches
  the watched checkout, so the live desk never hot-reloads mid-probe. Reuse it
  for every anti-vacuity re-measure from now on; remember to symlink
  node_modules + copy .env.
- **Build baseline change attributed correctly (verified):** 1,684,287 B;
  the tape/backtest subgraph now bundles through ai.ts's dynamic import —
  `discoverTapeFiles` + tape path strings appear in dist/index.js (3 hits).
  Every future phase compares against 1.68 MB per the close.
- **Fixtures above the v1.2 bar:** the dry_run test pins its own
  preconditions (`isDryRun()===true` AND `process.env.DRY_RUN==="1"===false`)
  so it can never be vacuously true; the header honestly documents the bare-app
  import posture (no index.ts boot => deterministic matching=false), read-only
  db opens, and WEB_TOKEN-unset auth being open in the fixture env. The 1.6 s
  sample_tape fixture (the suite's new 4.6 s runtime) drives the REAL backtest
  over the live tape corpus read-only — slower but honest; it asserts shape
  (ok:true), not corpus size, so it won't flake on a thin window.
- **Live state re-measured (OPS FACTS FOR 39B — prompt corrected):** desk
  restarted by the supervisor at 23:09 UTC — **PID 7** (not 6509), pidfile
  /tmp/ridsolbot.pid holds 7 (the prompt's `.eliza/desk.pid` DOES NOT EXIST);
  boot log `[boot] mode=DRY_RUN ... dry_run=true max_sol=0.07 eliza_boot=0` +
  `recipe system disabled`; **log-handle drift flipped — swarm.log is the LIVE
  file again** (swarm.log.1 frozen at the 23:09 restart), so the prompt's
  "marker in swarm.log.1" instruction is now wrong (the known log-drift thread
  behaving exactly as recorded); `/swarm/status` `dry_run:true` post-fix on
  production, `POST /ai/tools/sample_tape` returns the real shape
  (n:114, median -0.7477, rug_rate 0.579); auto_start posture flipped back —
  ALL enabled rows auto_start=0 again (operator toggled runner_delay off;
  the volatility thread is re-confirmed, desk DARK).
- **Honest side effect of THIS review:** re-running the suite wrote
  `config_settings SLIPPAGE_BPS=50` (updated_at 23:39:50) — the fixture's
  set+restore round-trip; 50 is the .env default so the effective value is
  unchanged. Recorded per the partial-state rule.
- No new defects found. One watch-item: sample_tape now runs a real,
  unthrottled backtest inside the web process on every assistant call (1.6 s,
  full-corpus read) — fine at assistant call-rates, worth a rate-limit if the
  assistant ever gets chatty.

## 39d-1 architect review (2026-12-11, post-close; 3cb34c9 audited)

**Verdict: PASS** — every locked decision verified against shipped code;
both anti-vacuity claims re-measured personally; two ledger corrections below
(one false ops claim at close, one reviewer-induced artifact recorded);
no src changes required by the review.

- **Step 1 — diff vs locked Decisions:** single commit `3cb34c9` (15 files,
  +1153/−96), HEAD == origin/master, tree clean, reflog chain own-only since
  `4f153ab`, stash@{0} still the 2026-09-17 `f04a6af` relic (zero src/tests),
  secrets grep of `4f153ab..3cb34c9` = 0 hits. Locked decision (1) shipped
  EXACTLY: `seedDryRunMode(rawA,rawB)` pure mapper — either-truthy→PAPER,
  both-explicit-false→LIVE, missing/unparsable→PAPER, disagree→PAPER +
  seed-time warning only; memoized ceiling DELETED (isDryRun() survives as a
  non-memoized legacy seed expression, zero hot-path readers — grep proves
  TES/PMS/MEW/WLS/CrashRecovery/interlock/tg/index/app all read the cache,
  and the executor exposes ONE mapper `paperMode()` which /swarm/status +
  /desk mirror by DELEGATION, not re-derivation). Locked decision (2) shipped
  EXACTLY: 5 secret flags declared, defaults EMPTY, fixture asserts
  `get(key) === ""` (no operator value moved); redaction covers setString log
  line, configUpdated payload, getAll — AND the tg /set echo (beyond the
  prompt's ask; the chat-screenshot leak vector gets the same treatment).
  init() = persisted-override load with typed validation (corrupt row → warn
  + env default, stale rows counted-ignored), awaited in main() BEFORE every
  consumer; db-injection seam = the 38c-endorsed constructor pattern. The
  locked seed-persist applies to DRY_RUN_MODE ONLY — RECIPES_ENABLED has NO
  boot-persist row, so a fresh box still follows launcher env at boot (the
  hot flip is 39d-3; recorded deviation, not a surprise). KILL_SWITCH =
  cache ∪ env fail-safe OR in the SAFE direction (a cache-read failure keeps
  the env posture halting — `getBooleanSafe` never opens the gate on error);
  interlock refuses LIVE boot while on. RECIPES_ENABLED boot gate = cache
  read; seed accepts `1` AND `true` (footgun root half; live proof: launcher
  env `=0` → boot marker `recipe system disabled (RECIPES_ENABLED false at
  boot)` — the CACHE path booted dark honestly).
- **Step 2 — ledger vs code, re-measured:** `bun test` **234/0 (650 expects,
  31 files, 4.75 s)** twice (full + file-scoped) == close claim; `bun run
  build` **1,691,112 B byte-exact** == claimed NEW BASELINE. Operator plane
  rows exactly as recorded (`SLIPPAGE_BPS=50, DRY_RUN_MODE=true`, no
  KILL_SWITCH row — fixture deletes its own); recipes.db untouched;
  /swarm/status `{dry_run:true, matching:false, recipes_enabled:0,
  auto_start_count:0}` = desk DARK/paper unchanged.
- **Step 3 — load-bearing re-measurements, all personal:**
  1. **Anti-vacuity (import-level) re-run:** fresh worktree at `4f153ab` +
     the new fixture → **0 pass / 1 fail / 1 error**, `SyntaxError: Export
     named 'ConfigService' not found` — EXACTLY the recorded signature. The
     12 tests cannot even load against pre-fix code.
  2. **Behavioral RED re-probed from scratch** (own probe script, both
     trees, booleans only): env `DRY_RUN` truthy + persisted `false` →
     OLD gate expression = PAPER on BOTH trees; NEW gate (`paperMode()`) =
     LIVE only on the new tree. The one-way-toggle fix is load-bearing,
     confirmed by an independent instrument.
  3. **Live surfaces re-probed on production (:3000):** `POST /swarm/dryrun
     {"paper":true}` → `{ok:true,dry_run:true}`; `{}` → 400
     `body.paper must be true or false`; `/desk` wallet block carries
     `mode:dry_run, address:null, max_trade_size_sol:0.07,
     rpc_host:…alchemy…` (the typed-LIVE confirm's fields, engine-sourced —
     UI reads exactly these three + mode); `/ui` serves the pill +
     `live-confirm-box` + `lc-input` typed gate (21 pattern matches);
     probes wrote NO new rows (plane byte-identical after).
  4. **CORRECTION — the close's reload-post-dating claim was FALSE at
     close:** it asserted "the 05:41:34 reload post-dates EVERY src edit
     (stat ≤ 05:41:34)", but `src/web/public/index.html` mtime 05:50:41 and
     `src/index.ts` mtime 06:16:12 both POST-DATE that marker — at close the
     live process predated the final index.ts revision (the init() await +
     boot-mode marker themselves). Harmless (old and new code agree on the
     operator rows either way) and SELF-HEALED: my 07:06 no-op touch on
     index.ts proved watch-reload fires (boot markers 07:06:08 + 07:06:32,
     `persisted config loaded {rows:2,applied:2}` + `boot mode: PAPER`), and
     I restored the tree clean afterwards. The live desk NOW runs exactly
     `3cb34c9`. Rule reinforced for all future closes: the proof is a
     post-final-edit boot marker, never a stat-vs-marker comparison.
  5. **REVIEWER ARTIFACT recorded (not a close defect):** mid-review the
     persisted `DRY_RUN_MODE` row read `false` — traced to MY OWN probe
     script (it flipped the switch through the shipped setter on the live
     checkout to prove the ceiling was dead; probe files must use the
     constructor seam or restore, like fixtures). Restored to `true` via
     direct UPDATE; subsequent fixture + full-suite runs leave it `true`
     (before/after pinned twice). Final plane rows: `SLIPPAGE_BPS=50,
     DRY_RUN_MODE=true` — matches the close entry.
- **Fixture honesty:** `tests/config-plane-39d1.test.ts` drives SHIPPED
  paths throughout (constructor seam for precedence/secret; `app.request`
  for routes; the executor's OWN `paperMode()` as the mirrored truth; the
  real `killSwitchOn()`); preconditions pinned (fresh-default `true` before
  override, env-KILL_SWITCH-unset before flip); restore discipline explicit
  and verified. The 39a `web-knob-wiring` fixture was amended HONESTLY to
  mirror the shipped mapper instead of the dead OR expression (comment
  records why: the old mirror stayed green under a paper row but would have
  gone red on the first honest live flip).
- **Design judgments accepted:** `/swarm/dryrun` trusts the caller past the
  typed gate and keeps a server-side audit log line (prompt-sanctioned);
  unparsable env spellings fail closed to PAPER; RECIPES_ENABLED seed is
  NOT persisted at boot (deliberate asymmetry with DRY_RUN_MODE — a fresh
  box's launcher env keeps authority until someone persists; 39d-3 reopens
  it on purpose).
- **Ops facts at review time (39d-2 session must re-measure, not trust
  these):** desk PID 7 (`bun --watch`, started Dec 10 23:09:05) ==
  `/tmp/ridsolbot.pid`; LIVE log handle = `swarm.log.1` (there is NO
  `swarm.log` right now — rotation + drift; find freshest mtime);
  `/health` ok; :3000 LISTEN, :3100 free; processes = desk 7 + tape 53
  (+51 wrapper) only; worktree removed (`git worktree list` clean).
  NEW liveness signal for 39d-1+ closes: the `persisted config loaded` +
  `boot mode:` pair in the live handle (stronger than the bare
  `Scheduling Gamma` marker — it proves the config plane booted clean).

## NEXT-PROMPT — 39d-1 (CLOSED 2026-12-11; kept verbatim for the architect review diff)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch
master. Read STATUS.md top to bottom before editing — Decisions (especially
the NEW locked "Config is the control plane; .env is bootstrap-only"), the
39a knob audit table, and plan rows 39d-1/39d-2/39d-3 are binding. Baseline:
bun test **222 pass / 0 fail** (580 expect() calls, 30 files); build
**1,684,287 B = 1.68 MB** byte-exact. The desk runs `bun --watch` on THIS
checkout — every src save reboots it (paper, but treat it as hot). AT OPEN,
always re-measure live state (the ledger's last reading is stale by design):
`cat /tmp/ridsolbot.pid` (last seen PID 7; `.eliza/desk.pid` does NOT exist),
`ls -la swarm.log*` (live-handle drift flips after every restart — last flip:
`swarm.log` IS the live file), `curl -m5 localhost:3000/health`, and the
recipes.db auto_start posture (operator toggles from the UI; last measured:
ALL enabled rows auto_start=0 + launcher RECIPES_ENABLED=0 = desk DARK).
Secrets never in diffs, never echoed. Never push mid-red. ANTI-VACUITY =
throwaway worktree (`git worktree add --detach /tmp/x <pre-fix-sha>`, symlink
node_modules, copy .env + the new test file) — NEVER revert src/ on the
watched checkout; report the broken-state count measured at the FINAL tree.

MEASURED (trust, re-verify cheaply):
- THREE config stores coexist. (1) ConfigService over `config_settings`
  (.eliza/watchlist.db): 30 typed keys, boot-seeded from env getters,
  WRITTEN by set()/setString() but NEVER re-read at boot — "the persistence is
  a lie" (39a finding B; live rows today DRY_RUN_MODE=true, SLIPPAGE_BPS=50).
  (2) SettingsService over `.eliza/settings.db`: 9 keys (llm_base_url,
  llm_model, llm_api_key, dry_run, virtual_wallet_sol, max_trade_size_sol,
  default_tp_pct, default_stop_pct, default_clock_sec). FIVE have ZERO engine
  readers = DEAD inputs (dry_run, max_trade_size_sol, default_tp_pct,
  default_stop_pct, default_clock_sec); llm_* + virtual_wallet_sol +
  rebuy_cooldown_sec ARE read per-call — that hot-read pattern is the template
  39d-2 absorbs. (3) raw process.env.
- env.ts `env` is a parse-time SNAPSHOT (49 getters, ZERO configService refs):
  writing process.env in-process changes nothing. Only the ConfigService cache
  is hot.
- Dry-run chain: TES:718 `isDryRun() || configService.getBoolean(
  "DRY_RUN_MODE")`; `isDryRun()` MEMOIZES on first call (env.ts:95-110) and
  force-dry-runs when the two env flags disagree → with .env DRY_RUN=true the
  tg/config toggle is ONE-WAY (live unreachable). PMS:60 reads ConfigService
  only. /swarm/status `dry_run` already mirrors TES:718 (39a fix, live-
  verified). The dashboard wallet branch is app.ts:878-895.
- set() logs `Updated ${key} = ${strValue}` (ConfigService:460) and emits
  `configUpdated {key, value}` (:416/:459). BOTH would ship a secret value to
  the log and to every listener; NO secret class exists. Today's secrets are
  raw process.env only (GMGN/BIRDEYE/OPENAI/TELEGRAM tokens,
  SOLANA_PRIVATE_KEY + GAMMA_PRIVATE_KEY) — ConfigService has ZERO secret
  keys. GET /settings already masks llm_api_key → "set" (copy that pattern).
  Logs are UNTRACKED at HEAD (36b-2), so the leak vector is operator
  log-paste / support screenshots / the UI event, not a git diff.
- KILL_SWITCH: env.ts:26 → risk.ts:121 getter read LIVE per checkBuyRisk —
  hot control = a ConfigService key + risk.ts reading the cache (39a marked
  this (b) URGENT: a kill switch needing .env edit + restart is anti-safety).
- The .env MODEL ZOO is mostly dead twins (measured, zero readers each):
  SMALL/MEDIUM/LARGE_OPENAI_MODEL, OPENAI_SMALL/MEDIUM/LARGE_MODEL,
  OPENAI_EMBEDDING_MODEL, OPENAI_API_URL. The live LLM truth = 3 module-scope
  consts in src/llm/LlmClient.ts:4-6 (OPENAI_BASE_URL||OLLAMA_BASE_URL,
  OPENAI_API_KEY||OLLAMA_API_KEY, MODEL_NAME) + per-call options
  {base_url, api_key, model} that src/web/ai.ts already passes from
  settings.db llm_* (:182-190, :262-264). So "model endpoint for recipe /
  strategy / backtest help" = make those 3 consts a per-call resolved config
  read (39d-2), not a restart.
- WEB_TOKEN is read ONCE at app.ts:69 module scope; unset = open on
  127.0.0.1 (the fixture env has it unset). Hot-changing it risks locking the
  operator out — 39d-3 owns it; do NOT hot-change it here.

TASK (plan row 39d-1) — the foundation + the one switch the user named. Three
parts ship together because each makes the others honest:
1. PERSISTED-OVERRIDE BOOT LOAD: ConfigService re-reads `config_settings`
   AFTER env seeding so a persisted value WINS over the env default (typed
   coercion + unknown/stale key rows handled honestly; one init() seam, called
   before any consumer reads). `index.ts:205` RECIPES_ENABLED moves to the
   cache read (persisted UI value wins AT BOOT; the live flip is 39d-3 —
   record the split in Deviations). Fixture against a temp db: env default X +
   persisted Y → Y wins; fresh db → X.
2. SECRET CLASS, same slice (precedence makes secrets persistable, redaction
   makes that safe): a per-key `secret` flag in the schema; when set the value
   is redacted in the set()/setString() log line, OMITTED/redacted in the
   `configUpdated` payload, and masked in every GET ("set" + optional masked
   tail). A fixture asserts a set secret appears NOWHERE in captured log
   output nor in the emitted event payload. Whether to migrate the existing
   env secrets into the plane now is YOUR call with the tradeoff recorded —
   the /setup write path is 39d-2, so it is acceptable to ship the class +
   flags only; say which you did.
   UPDATE (user-locked 2026-12-11): migration is NOT your call — "Keep in env
   until /setup exists". Ship class + flags, declare the flags for the keys
   39d-2 will migrate, move NO operator value.
3. DRY-RUN SINGLE SOURCE + HEADER MODE PILL (the user's explicit ask: easy to
   find, with a warning going live): ONE truth for paper/live that flips BOTH
   directions with NO restart. LOCKED shape (user 2026-12-11 — see "TWO
   USER-LOCKED DECISIONS" below for the exact precedence table + fixtures):
   persisted `DRY_RUN_MODE` is the switch, env `DRY_RUN` is a fail-closed
   FIRST-RUN seed only (stop the permanent memoized lock; "either flag true ⇒
   paper" stays as a seed-time default, never a permanent ceiling). Every consumer reads it: TES:718, PMS:60,
   /swarm/status, dashboard wallet branch (app.ts:878-895), tg /dryrun, and
   the crash-recovery mode label. UI: an always-visible PAPER/LIVE pill in the
   HEADER (not buried in /settings); clicking to LIVE opens a confirm naming
   size (MAX_TRADE_SIZE_SOL), network (RPC host), mode, and the wallet
   address, and requires TYPING "LIVE"; PAPER is immediate. Fixtures: shipped
   routes via app.request + the executor's gate expression; prove paper→live
   AND live→paper without restart; prove the confirm's fields come from the
   ENGINE (mapper-level, per DEV-PROCESS v1.2).
TWO USER-LOCKED DECISIONS (asked and ANSWERED 2026-12-11 — do not reopen):
(1) dry-run precedence = **"Option one. Fail closed first run seed"** — env
    `DRY_RUN` is a FIRST-RUN seed only; the persisted value wins afterwards.
    Implement EXACTLY this precedence for the mode, and pin it with fixtures:
      persisted DRY_RUN_MODE row present  -> it wins, BOTH directions
      no persisted row                    -> seed from env (DRY_RUN or
                                             DRY_RUN_MODE truthy => PAPER),
                                             then persist the seeded choice
      neither set / unparsable            -> PAPER (fail closed; a fresh db
                                             can NEVER boot live)
    Mechanically: `isDryRun()` (env.ts:95-110) must stop being a permanent
    ceiling — its memoization may cache only until a persisted value exists.
    Keep the "two env flags disagree => refuse live" behaviour as a SEED-time
    warning, not a lifetime lock. Fixture must prove paper->live AND
    live->paper with no restart, and prove a fresh-db boot is PAPER.
(2) secrets = **"Keep in env until /setup exists"** — 39d-1 ships the secret
    CLASS (schema flag + redaction) and declares the flags for the keys 39d-2
    will migrate (GMGN_API_KEY, BIRDEYE_API_KEY, OPENAI_API_KEY,
    TELEGRAM_BOT_TOKEN, SOLANA_PRIVATE_KEY) so 39d-2 only adds the write path.
    NO real secret value is read, moved, logged or echoed in this phase; prove
    redaction with a SYNTHETIC secret key in a temp db, never the operator's
    tokens. Record in Deviations that values intentionally stayed in env.
Keep all smoke PAPER — going live is the user's call, not a phase outcome.
NOT scope: /setup wizard, llm_* absorption, dead-input repoint, orphan keys,
INGESTION_INTERVAL_MS unification (all 39d-2); reconciler + live
RECIPES_ENABLED flip + WEB_TOKEN hot-change (39d-3); tape-process knobs (a
separate daemon's snapshot can never be hot-set from this process); never
write recipes.db operator rows. If a 39a table verdict proves wrong mid-phase,
CORRECT THE TABLE in the ledger with a dated note — the table is the contract.
Definition of done: precedence + secret-redaction + dry-run fixtures green via
the SHIPPED paths, each re-measured RED in a throwaway worktree of the pre-fix
sha (report the count at the final tree); suite + build green with EXACT new
counts + byte-exact size; live desk verified healthy after the final src edit
(/health + a fresh `Scheduling Gamma` marker in whichever log file is LIVE at
that moment); record every config_settings row your fixtures wrote (key/value)
and restore any non-default value. Close: STATUS.md — check 39d-1, deviations
(every precedence + secret-flag judgment + the user's answer), update the
dry_run / orphan / REBUY threads, last-green sha + counts + size, then
regenerate **39d-2** as the operative prompt (seed it with this phase's
findings + 39a table sections B/C/D + the 39b items it carries). Commit
`phase-39d-1: ...`; push; end the engraphis session with the handoff.
```

## (superseded) NEXT-PROMPT — 39b (superseded at the 39d config-plane design 2026-12-11; content kept verbatim for the audit trail — its 6 items are carried into 39d-1/39d-2)

```
Repo /home/user/eliza-sol-agent, branch master. Read STATUS.md top to bottom
before editing — it is the only source of what's next. Baseline: bun test
**222 pass / 0 fail** (580 expect() calls, 30 files, measured at the 39a
close). build: **1.68 MB = 1,684,287 B is the CURRENT byte-exact baseline**
(supersedes 1.67 MB — see 39a deviations; the tape subgraph bundles through
ai.ts now). The live desk runs `bun --watch` on THIS checkout — **CORRECTED AT
THE 39a REVIEW: PID 7 (supervisor restarted 23:09 UTC), port 3000, pidfile
/tmp/ridsolbot.pid (`.eliza/desk.pid` does not exist); the LIVE log is
swarm.log AGAIN (swarm.log.1 froze at the restart — the log-handle-drift
thread flipped)**: NEVER edit
src/ before tests are green — every save reboots the trading desk (it
paper-trades: DRY_RUN=true in .env, but treat it as hot). After any src
change verify /health + a fresh `Scheduling Gamma evaluator` marker in
swarm.log (re-check which file is live at open: `ls -la swarm.log*`).
ANTI-VACUITY MECHANISM (39a review): re-measure broken-variant runs in a
throwaway `git worktree add --detach /tmp/x <sha-before>` with node_modules
symlinked + .env copied — NEVER revert src/ on the watched checkout (live
desk hot-reloads old code mid-probe). Secrets: never in diffs, never echoed (TELEGRAM_*,
*PRIVATE_KEY, WEB_TOKEN, API keys). Anti-vacuity: RE-MEASURE every new test
against a deliberately broken variant; report the broken-state count.
Anti-manglement: check git status/reflog/stash/origin before editing; the
operator toggles auto_start from the UI between sessions (see the drift
thread — posture is VOLATILE; re-measure the recipes.db rows at open, never
trust the ledger's last reading).

TASK — 39b: give the operator a REAL control surface for the knobs the 39a
decision table (STATUS.md, "39a knob audit") marked (b), in its recorded
priority order:
1. SINGLE DRY-RUN SOURCE: the /settings `dry_run` dropdown (currently a
   DEAD input — zero readers) becomes the switch the engine reads. Resolve
   the one-way-toggle defect (table row DRY_RUN: the memoized env truth ORs
   over the ConfigService toggle, so with env DRY_RUN=true the desk can
   never go LIVE). Decide WITH THE USER: retire env DRY_RUN/DRY_RUN_MODE to
   a config_settings default, or have the dropdown write what the engine
   reads — pick ONE source; /swarm/status, the dashboard wallet branch
   (app.ts:878), TES:718, PMS:60, and the tg /dryrun toggle must all read
   it. Fixture: drive the SHIPPED routes via app.request + pin the
   executor's gate expression; show the toggle working BOTH directions
   (paper→live AND live→paper) without restart.
2. REPOINT the 4 dead /settings inputs (max_trade_size_sol, default_tp_pct,
   default_stop_pct, default_clock_sec) onto their real ConfigService-backed
   knobs (table A); whitelist POST /settings to the merged key set (no more
   arbitrary-key accumulation).
3. KILL_SWITCH hot control: ConfigService key + risk.ts checkBuyRisk reads
   the cache (NOT the env snapshot); surface in UI + tg. Fixture: a BUY is
   blocked WITHOUT restart after the flag flips (drive the shipped
   checkBuyRisk or a route that calls it).
4. config_settings boot-load: ConfigService constructor reads the table
   AFTER env seeding (DB overrides env) — persistence becomes honest (39a
   finding B: writes persist, boot never re-reads). Pin with a fixture that
   sets, then re-imports fresh (read the 38c mock.module load-time-binding
   notes before wiring), asserts survival. The 39a-written SLIPPAGE_BPS=50
   row must keep working.
5. Orphan ConfigKeys (MIN_TRADER_PNL_USD, MIN_NARRATIVE_SCORE,
   ALPHA_EVAL_INTERVAL_MS, RUGCHECK_MAX_SCORE, MAX_TOP10_CONCENTRATION_PCT;
   JITO_TIP entry): DELETE from ConfigKey unless wiring is genuinely
   wanted — ASK the user per-key; deletion shrinks the AdminBot /config
   phantom list.
6. INGESTION_INTERVAL_MS unification: index.ts:245, AlphaEvaluator:47,
   IngestionManager:35, Boosts:49/Profiles:45/MigrationEdge:74 read the
   SAME source as the scheduleNext watchers (ConfigService). Pin the
   read-source expression honestly (timer reschedules optional).
NOT scope: STALL_SEC schema declaration (behavior change 45→0 — ASK first,
it arms/disarms the stall exit); tape-process knobs (separate daemon);
WEB_TOKEN auth refactor; 40a (watcher buys die — rebuy_cooldown_sec retires
there anyway); never write recipes.db operator rows.
UI: index.html /settings panel is the integration point; keep the masked-key
GET (never leak llm_api_key). Every new input must READ BACK the engine's
value after save — a control showing what the engine ignores is the FAKE-
knob class 39a just eliminated.
Definition of done: every (b) knob is UI-live (fixture via the shipped
route/executor path, value honored WITHOUT restart) or explicitly deferred
with a ledger line; dry-run has ONE source of truth with a two-direction
toggle fixture; suite + build green against the CURRENT baselines (the
ledger carries the new numbers); live desk verified healthy after the final
src edit (health + Gamma marker). Close: STATUS.md — checkbox, deviations
(record every scope judgment + every user decision), open threads (update
the dry_run/rebuy threads), last-green sha + counts + NEW byte-exact size,
then the 39c prompt (candidates: dashboard DEFER reasons; 40a prep —
watcher-buy death list); commit `phase-39b: ...`; push; end the engraphis
session with the handoff. If a 39a table verdict proves wrong mid-phase,
CORRECT THE TABLE in the ledger with a dated note — the table is the
contract now, not a chat message.
```

## NEXT-PROMPT — 39d-4 (CLOSED 2026-12-12 — kept as the phase record for the
architect diff; the operative prompt is 39e at the foot of this file. The
text below is the prompt AS ISSUED, amended with the 39d-3 review's
corrections; two of its measured claims turned out stale — the
`INTERVAL_KEYS` one and the 156,783 B `index.html` size — and are corrected
in Deviations 39d-4 (b) and the close entry)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch
master. Read STATUS.md top to bottom before editing — Decisions ("Config is
the control plane; .env is bootstrap-only"), plan row 39d-4, the Open threads
marked 39d-3/39d-4, and Deviations 39d-3 (a)-(h) are binding. Baseline: bun
test **278 pass / 0 fail** (818 expects, 34 files); build **1,713,594 B =
1.71 MB byte-exact**. Live desk: `bun --watch src/index.ts` under **PID
20469** (pidfile /tmp/ridsolbot.pid agrees; RE-MEASURE at open, drift is
routine), live log handle `swarm.log.1`. Liveness signal = the `persisted
config loaded` + `boot mode:` + `web API listening` trio, now joined by
`reconciler online (configUpdated consumer)` and `LLM configuration
(effective)`. DEPLOY-PROOF RULE: boot marker timestamped AFTER the final src
edit; `bun --watch` re-execs on CONTENT change, not bare touch; NEVER
`sed -i '$ d'` on a file whose trailing newline you have not verified.

MEASURED (trust, re-verify cheaply):
- Config plane today: `ConfigReconciler` owns the beta/alpha timer and
  reacts to INGESTION_INTERVAL_MS / POSITION_CHECK_INTERVAL_MS / the 7
  INGEST_* flags / RECIPES_ENABLED (10 hot keys, logged at boot). Watcher
  registration keys are `spec.source`. `effectiveFlag()` = plane row wins,
  else `process.env[flag] ?? spec.defaults[flag]`.
- Plane rows: DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS (exactly
  4). Settings written by fixtures must be DELETED and re-measured absent
  before close — twice this phase a fixture row leaked onto the operator
  plane (RECIPES_ENABLED, INGEST_PHANTOM).
- **NEW from the 39d-3 review — the rpc_url credential display:**
  `GET /setup/summary` renders `connection.rpc_url` RAW and the effective
  Alchemy URL embeds the operator's `alch_…` token; WEB_TOKEN is unset and
  the API binds 0.0.0.0, so any LAN GET reads it. Diff is clean (verified
  0 hits) but UI/screenshot is the measured leak vector. In item 1's scope:
  decide mask host+tail vs raw-behind-auth; do not silently secret-class
  the key (that changes what the card can show).
- **Posture note (review):** the 21:44:07 RECIPES hot-ON flip is TRANSIENT
  BY DESIGN — the fixture plane row was deleted at close, env authority
  (=0) restored, desk DARK today. Not a regression; do not chase it.
- Auth middleware resolves `configService.effectiveWebToken()` PER REQUEST
  (hot, and clearing the row falls back to .env). WEB_TOKEN is in the secret
  class (displayValue "set"). The plane key seeds EMPTY so env keeps
  authority until a write lands.
- `index.html` (156,783 B, size re-verified at review) sends NO
  Authorization header anywhere — grep it; every fetch would 401 the moment
  a token exists. **CORRECTED at the 39d-3 review:** the shipped
  `restart_required` for BOTH connection fields is FALSE (live-measured;
  the close says the same) — the 401 hazard is a UX fact, not a badge, so
  do NOT "fix" an honest badge; fix the missing plumbing (item 1).
- `POST /setup/feeds` whitelist = FEED_KEYS + FEED_URLS + FEED_FLAGS (5
  flags); response is now `restart_required:false` honestly. The 3 flags
  without a ConfigKey never appear in the summary's `ingests`.
- `POST /dev/restart` (app.ts:170): SIGTERMs sibling desk pids, clears the
  pidfile, spawns `sh -c "sleep 1; exec <process.argv…>"` detached with
  stdio:ignore, then exits. Verified live: the child LOSES --watch and the
  operator's log redirect. `/setup/summary` carries `boot_at_ms` (the
  affordance polls it — a NEW boot is proof, never a promise).
- `WalletMirrorService`: ZERO importers (grep), yet WALLET_MIRROR_INTERVAL_MS
  is in the reconciler's INTERVAL_KEYS and tg `/config:520` prints it.
- Bun test needs `.test`/`_test_`/`.spec`/`_spec_` in the filename; a
  worktree at an old sha has NO node_modules — symlink it before you claim a
  RED (Deviation 39d-3 (c)).

DO (one phase, nothing more):
1. Token plumbing in the browser: ONE fetch wrapper that attaches
   `Authorization: Bearer <token>` from a page-level holder (prompt on 401,
   never persist a secret in localStorage unless you say why in the copy),
   every existing call site routed through it. Fixture: drive the SHIPPED
   app with a token set and assert (a) an unauthenticated request 401s,
   (b) the wrapper's header path 200s, (c) a token WRITE returns tail-only
   and the NEXT request honors it. Keep the lockout rule: never require a
   plane row when env owns the value.
2. Feed-flag parity: add + seed the 3 missing ConfigKeys from
   `env ?? registry default` (the flagSeed discipline), widen FEED_FLAGS,
   and pin in a fixture that a flip of EACH flag registers/stops its watcher
   through the shipped reconciler. Re-measure that a fresh boot's
   `enabledWatchers` list is IDENTICAL to today's (ds_boost, ds_profile,
   mig_edge) — a new plane default that changes boot is a regression, not a
   feature.
3. `/dev/restart` honesty: either relaunch from a fixed command (not
   `process.argv`) so the supervisor survives, or keep argv re-exec and make
   the response + UI copy name the degradation. Whichever you pick, the
   `boot_at_ms` proof must stay.
4. Kill or resurrect `WALLET_MIRROR_INTERVAL_MS`: no third option (a knob
   with no engine is the 39a fake-verdict class). If you delete it, also
   remove it from INTERVAL_KEYS + the tg line + DEFAULT_CONFIG/env schema,
   and grep for stragglers.
5. Close per ritual: suite green vs ledger ON THE FINAL TREE, byte-exact
   build vs 1,713,594 B, anti-vacuity worktree at THIS close's sha with the
   FINAL test files (+ a behavioral probe if the fixture is import-level
   RED), deploy-proof trio after the final src edit, plane re-read and
   restored to the 4 rows, STATUS.md rewrite + commit `phase-39d-4: ...` +
   push + engraphis handoff. Secrets never in diffs; smokes stay PAPER.
NOT scope: settings.db retirement (wallet key STAYS, 39d-3 verdict); tape
knobs; MAX_DEPLOYED/MAX_DAILY_LOSS; the 39c observability half; do NOT
re-design the reconciler's hot set without a measured consumer.
```
## 39d-3 architect review (2026-12-12, post-close; cb59ade + two ledger-only commits audited)

**Verdict: PASS** — every close claim re-measured personally and TRUE; the
ledger-only commits on top are honestly STATUS.md-only (4/4 + 4/4 lines), so
the pinned "last-green CODE sha = `cb59ade`" check (`git log --oneline -1 --
src`) is correct and worth keeping as the open ritual. Two review-found
threads folded into 39d-4 (one credential-display finding + one STALE claim
in the drafted 39d-4 prompt, corrected in place). No src changes required.

- **Step 1 — diff vs locked Decisions:** single src commit `cb59ade` (23
  files, +1835/−108), HEAD == origin/master, reflog = own chain (two ledger
  amends + the final), stash@{0} still the `f04a6af` relic, tree clean.
  Secrets grep over the diff = 0 (fixture tokens synthetic; the operator
  model string and the Alchemy URL never entered the diff). Locked decisions
  honored: plane-wins precedence extended to flags via `flagSeed()` =
  `env ?? the engine's OWN registry default` — the phase CAUGHT and fixed
  its own plane-invented-defaults divergence (deviation (a): promoting the
  plane to authority with hardcoded defaults would have silently turned 3
  feeds ON; the boot divergence WARN at 20:44:46 fired, the fix is
  boot-identical, live-verified: `enabledWatchers
  [ds_boost, ds_profile, mig_edge]`, no WARN at the final boot). 38c
  scoping survives the hot path: reconciler flips RECIPES_ENABLED through
  `bootAutoStart()` (ConfigReconciler.ts:290), live marker 21:44:07 "scoped
  like boot (auto_start only)"; `auto-start-scope-composition.test.ts` NOT
  modified — the pin survived untouched.
- **Step 2 — ledger vs code:** `bun test` **278/0 (818 expects, 34 files,
  5.72 s)** re-measured; delta +26/+90/+2 exactly accounted. `bun run build`
  **1,713,594 B byte-exact** == the claimed NEW BASELINE. Plane = exactly
  the 4 recorded rows (DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL,
  SLIPPAGE_BPS); settings.db mtime STILL 2026-10-29; strategies table 7 rows
  / auto_start all 0; index.html exactly 156,783 B as the 39d-4 prompt
  claims. My own probes (empty-body POST /setup/connection → `{ok:true,
  saved:[]}` keep-semantics) wrote ZERO rows — re-measured 4 after.
- **Step 3 — load-bearing re-measurements, all personal:**
  1. **Anti-vacuity BOTH halves re-run:** worktree at `99eee67` (+symlinked
     node_modules, per deviation (c)) → fixture **0 pass / 1 error**
     (import-level RED, ConfigReconciler.ts absent) and the behavioral probe
     **0 pass / 5 fail** — then the SAME probe on the phase tree **5/5
     GREEN**. The named-RED pattern (each fail = one shipped-then-absent
     surface) reproduced exactly.
  2. **Deploy-proof causal:** newest src mtime = `MigrationEdgeWatcher.ts`
     22:29:52.13 (the import-cleanup edit) and the boot marker QUARTET —
     `persisted config loaded {rows:4,applied:4}` + `boot mode: PAPER` +
     `reconciler online (configUpdated consumer)` + `web API listening` —
     ALL at 22:29:52 in the live handle, plus `LLM configuration
     (effective)` printing the PLANE ollama (the 39d-2-review honesty fix
     landed and is live). Functional proof re-checked: feeds
     `restart_required:false` on production.
  3. **Live evidence chain:** phantom_trending registered 21:21:52 →
     `watcher stopped + unregistered` 21:21:54 through the UI path; RECIPES
     hot flip 21:44:07. **Review clarification (not a defect):** the ON
     state is TRANSIENT by design — the fixture RECIPES_ENABLED row was
     deleted at close (leak discipline), restoring env authority (=0), so
     the desk is DARK again today (`recipes_enabled:0, matching:false`).
     A future session must not chase "the flip vanished".
- **Deviations audit (a)–(h):** all honest and load-bearing, especially (a)
  (the plane-must-not-invent-a-third-opinion lesson — generalized for every
  future authority-flip phase), (b) (`/dev/restart` argv re-exec measured to
  lose --watch + the log redirect; the affordance documents the degradation
  instead of pretending — PID 13049's death is fully explained), (c)
  (worktree node_modules — I followed it, it is what makes the REDs
  trustworthy), (e) (the bulk-patcher splice near-miss caught by reading the
  boundary — the 39d-2 (e) family; probe protocols are compounding).
- **REVIEW-FOUND, folded into 39d-4 (non-blocking):**
  1. **`connection.rpc_url` is displayed RAW on `/setup/summary`** — the
     effective Alchemy URL embeds the operator's `alch_…` credential (66-char
     env value), the API is open (WEB_TOKEN unset) and bound 0.0.0.0, so any
     LAN GET reads the key. The DIFF is clean (0 hits, verified) but the
     UI/screenshot vector is exactly the one the 39d design measured. 39d-4
     item 1 (token plumbing) should decide: mask host+tail like a secret, or
     show raw only when auth is enforced. Do not silently classify the key
     secret — that changes what the card can show.
  2. **STALE claim in the drafted 39d-4 prompt, corrected in place:** it
     said the web_token card's `restart_required` "is TRUE today"; the
     shipped tree returns FALSE for BOTH connection fields (live-measured,
     and the close says the same). The 401-without-Authorization-header
     hazard is real and still the reason for item 1 — but it is a UX fact,
     not a badge to "fix".
- **Ops facts at review time (39d-4 re-measures at open):** supervisor **PID
  20469** == pidfile, live handle `swarm.log.1`; desk **PAPER/DARK** (post
  row-cleanup, see clarification above); tape daemons 51/53; plane 4 rows;
  LLM endpoints still unreachable from this container.

## NEXT-PROMPT — 39d-3 (CLOSED 2026-12-11; kept verbatim for the architect review diff — all 6 items shipped; the scope judgments it forced are Deviations 39d-3 (a)/(b)/(h))

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch
master. Read STATUS.md top to bottom before editing — Decisions ("Config
is the control plane; .env is bootstrap-only" + the locked 39d
decisions), plan row 39d-3, the 39a knob audit verdicts (c)/(d), and the
Open threads marked 39d-3 are binding. Baseline: bun test **252 pass /
0 fail** (728 expects, 32 files); build **1,701,610 B = 1.70 MB
byte-exact**. Live desk: `bun --watch src/index.ts` under **PID 13049**
(PID 7 is dead — Deviations 39d-2 (e)); live log handle swarm.log.1
(re-check `ls -la swarm.log*` at open — drift is routine); liveness
signal = the `persisted config loaded` + `boot mode:` + `web API
listening` trio. DEPLOY-PROOF RULE: boot marker timestamped AFTER the
final src edit; `bun --watch` re-execs on CONTENT change, not bare
touch; NEVER `sed -i '$ d'` on a file whose trailing newline you have
not verified (Deviation (e) killed the desk that way).

MEASURED (trust, re-verify cheaply):
- Plane rows at 39d-2 close: DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL,
  SLIPPAGE_BPS. settings.db: llm_* historic, virtual_wallet_sol (ONE
  live key, TWO readers: app.ts:1050 + app.ts:1241), rebuy_cooldown_sec.
  recipes.db untouched (7 rows).
- `configUpdated` events fire with DISPLAY values (39d-1 deviation (d));
  ZERO subscribers in src today — the reconciler is its first consumer.
- IngestionManager registers watchers ONCE from the env snapshot (ctor,
  `process.env[spec.flag]`); the interval is already cache-backed.
  MEASURE each watcher's start/stop contract before designing the
  reconciler — the lifecycle contract (register → start → stop →
  re-register) is the real work of this phase.
- index.ts boot order: init() → migrateLlmSettings() → boot mode →
  telegram → beta/alpha setInterval(cache INGESTION_INTERVAL_MS) → gamma
  setInterval(30s) → ingestionManager.start() → Bun.serve.
  RECIPES_ENABLED boot gate is cache-backed since 39d-1; the HOT flip is
  here — and 38c's scoping semantics MUST survive it: a hot re-enable
  scopes like BOOT (`bootAutoStart`, requireAutoStart=true), NOT the
  full enabled set (that is `startMatching`/`restartMatching` only).
  tests/auto-start-scope-composition.test.ts pins the semantics; extend
  it, do not weaken it.
- WEB_TOKEN: boot-order (39a verdict (d)). The hot-change story must be
  LOCKOUT-SAFE: show current status (39d-2 summary already does),
  require the new token twice, echo only the tail after save, keep .env
  as the fallback until a plane row exists; a wrong write must not lock
  the operator out of the only browser on the box.

DO (one phase, nothing more):
1. Reconciler: subscribers to configUpdated (or a reconciler that diffs
   cache vs registered state) that RESCHEDULE the beta/alpha loop +
   position-check + wallet-mirror + watcher intervals when their key
   changes, and start/stop watchers on INGEST_* flips. Every reschedule
   path gets a fixture driving the SHIPPED seam (fake timers fine) —
   no assertion that merely re-reads the cache.
2. RECIPES_ENABLED live flip: the 39d-2 Run-mode row (badge today)
   becomes interactive; watcher registration + recipesEvaluator
   boot/stop through shipped seams; 38c scoping survives the hot path
   (above).
3. Connection writes: RPC host + WEB_TOKEN editable on /setup with
   honest engine reads — if a consumer keeps boot semantics, KEEP the
   badge and say so; do NOT ship a FAKE verdict (39a lesson).
4. One-click restart affordance: MEASURE /dev/restart first — if it
   already re-execs the watcher cleanly for the single-process desk,
   surfacing it in Setup may be all that is needed.
5. Close per ritual: suite green vs ledger, byte-exact build,
   anti-vacuity worktree at the pre-fix sha with the FINAL test files,
   deploy-proof (content-change reload + marker trio after the final
   edit), STATUS.md + commit `phase-39d-3: ...` + push + engraphis
   handoff. Secrets never in diffs; keep smokes PAPER.
6. Two honesty fixes from the 39d-2 review (small, in-scope where they
   land): index.ts boot log must print the EFFECTIVE LLM endpoint (plane
   value, env fallback noted) — today it prints env while the plane wins;
   and the Model card's api_key should get the feeds' {set,tail,source}
   contract when the write path lands. LLM endpoints are UNREACHABLE from
   this box (ollama AND arceus measured 000) — /setup/model/test
   passed:false here is environmental; never chase it from inside the
   container, and note it in the close rather than "fixing" it.
NOT scope: settings.db retirement beyond what the reconciler forces
(virtual_wallet_sol joins the plane ONLY if its two readers repoint in
this phase — otherwise keep the thread); tape-process knobs (separate
daemon, separate snapshot); MAX_DEPLOYED/MAX_DAILY_LOSS caps stay
env-cached unless a consumer path demands otherwise (thread).
```

## 39d-2 architect review (2026-12-11, post-close; 167094f audited)

**Verdict: PASS** — all four user-locked decisions shipped verbatim; every
load-bearing claim re-measured personally and TRUE; one ledger bookkeeping
gap corrected by this review (the four decisions were never entered in the
Decisions section — now done below); two minor honesty threads opened
(non-blocking, folded into 39d-3). No src changes required.

- **Step 1 — diff vs locked Decisions:** single commit `167094f` (15 files,
  +1308/−117), HEAD == origin/master, tree clean, reflog own-chain since
  `37921aa`, stash@{0} still the `f04a6af` relic, secrets grep = 0 hits (the
  operator model-name string lives in the DB, never in the diff). The four
  39d-2 decisions were ASKED and ANSWERED in-session (the implementing
  chat's ask_user round — verified against its transcript) but had NOT been
  written to the Decisions section; they are recorded there now by this
  review. Shipped-exact verification: (1) **DELETE ×5 orphans** — only
  comments remain in ConfigService (grep: 6 comment lines, zero live
  entries); tg /config rows deleted with honest inline comments; fixture
  pins get()-throws + getAll()-omits + legacy-row-STALE-at-init. (2)
  **MIGRATE llm rows** — `migrateLlmSettings(getLegacy?)` runs at boot
  AFTER init() (index.ts:176), plane-wins via persisted-row check,
  idempotent (fixture), summary keys-only, legacy reader INJECTED so
  fixtures never open the operator store; LIVE absorb marker 13:44:02 in
  the live handle + plane rows `LLM_BASE_URL=http://ollama:11434/v1` +
  `LLM_MODEL=hf.co/…` verified live; **settings.db file mtime 2026-10-29**
  — the "rows kept historic, unchanged" claim proven at the filesystem
  level (and CLARIFIES the 39a "9 keys" wording: that was the schema
  key-space; the table itself holds 3 rows). (3) **RETIRED dry_run
  dropdown** — grep of index.html = 0; GET /settings shows `dry_run:null`
  (historic row, no writer). (4) **Feeds STATUS-ONLY** — live
  /setup/summary renders `{set:true, tail:"(from .env)", source:"env"}`
  per feed key + per-INGEST `restart_required:true` — honest dual-source,
  NO plane→env copy, no env→plane steal. Locked precedence holds on
  production data: boot log `persisted config loaded {rows:4,applied:4}`
  — the persisted ollama row beats env `OPENAI_BASE_URL=http://arceus:11434/v1`.
- **Step 2 — ledger vs code:** `bun test` **252/0 (728 expects, 32 files,
  4.34 s)** re-measured, delta +18/+78/+1 vs 39d-1 exactly accounted;
  fixture alone 18/0/78; `bun run build` **1,701,610 B byte-exact** == the
  claimed NEW BASELINE. Operator plane rows exactly as recorded (4 rows);
  fixture-written rows (MAX_TRADE_SIZE_SOL / EXIT_CLOCK_SEC) verified
  ABSENT at review — restore discipline real.
- **Step 3 — load-bearing re-measurements, all personal:**
  1. **Anti-vacuity re-run:** worktree at `37921aa` + fixture → **1 pass /
     17 fail** at the FINAL tree, EXACTLY as recorded; the lone pass named
     and legit — "GET masks llm_api_key from the plane secret too" is an
     invariance assertion (masking predates 39d-2 by design).
  2. **Deploy-proof rule satisfied:** final content edit index.ts
     15:20:50.29 (the probe-line revert — a CONTENT change, honoring
     deviation (f)); marker trio `persisted config loaded {rows:4}` +
     `boot mode: PAPER` + `web API listening` all at 15:20:50 + full boot
     sequence (Gamma scheduled, listeners up) — causal and honest. Root
     cause of deviation (e) also fixed: index.ts now ends with a real
     newline (`tail -c 1` = \n).
  3. **Live surfaces re-probed on :3000:** `/setup/summary` five sections
     engine-sourced (rpc alchemy host, web_token set:false +
     restart_required, feeds with honest source labels, run_mode); POST
     /settings `{bogus_key_39d2}` → **400 naming it + the full allowed
     list**; /setup/feeds garbage → 400; /setup/model/test answers the
     contract `{passed:false, model, base_url, latency_ms:1, hint}`
     (passed:false is environmental — BOTH ollama AND arceus endpoints
     unreachable from this box, measured 000; the ledger thread already
     says so); GET /settings overlays plane values (0.07/30/15/60) and
     masks llm_api_key to null.
- **Deviations audit:** (a) RUGCHECK_API_URL as a plain plane URL key —
  sound: plan row names RugCheck in feeds, the DELETED orphan was
  RUGCHECK_MAX_SCORE (different key), the ContractForensics reader stays
  boot-order per 39a verdict (c) with the badge. (b) Connection fields
  read-only + RESTART PENDING instead of editable no-ops — the correct
  anti-FAKE call. (c) feed-key writes land on the plane while readers stay
  env — displayed honestly (the whole point of the STATUS-ONLY decision).
  (d) llm_api_key → plane SECRET, never settings.db again. (e)/(f) process
  lessons are true, recorded, and already propagated into the 39d-3 prompt
  (the sed warning + content-change-not-touch).
- **NEW threads (minor, non-blocking; folded into 39d-3):** (i) index.ts
  boot log `LLM configuration {url:…}` still prints the ENV endpoint
  (arceus) while the EFFECTIVE endpoint is the plane (ollama) — a log-
  honesty drift; print the plane value with the env fallback noted. (ii)
  The Model card's `api_key` shows `{set:false}` from the cache only,
  while feeds got the richer `{set,tail,source:plane|env|unset}`
  contract — `.env` DOES carry an OPENAI_API_KEY value (6 chars — the
  "ollama" placeholder LlmClient falls back to); unify the display when
  39d-3 lands the Connection/Model write paths. Neither is a money-path
  defect.
- **Ops facts at review time (39d-3 must re-measure, not trust these):**
  supervisor **PID 13049** == pidfile (PID 7 dead — deviation (e)); tape
  daemon PIDs 53(+51); :3000 only; live handle **swarm.log.1** (no
  swarm.log); plane = DRY_RUN_MODE + LLM_BASE_URL + LLM_MODEL +
  SLIPPAGE_BPS; settings.db = llm_base_url + llm_model +
  virtual_wallet_sol (3 rows, mtime 2026-10-29); desk PAPER/DARK
  (`dry_run:true, matching:false, recipes_enabled:0, auto_start_count:0`);
  LLM endpoints unreachable from this box (both hostnames → 000), so
  model TEST passes only when the operator's LAN can answer — do not
  chase passed:false from inside the container.

## NEXT-PROMPT — 39d-2 (CLOSED 2026-12-11; kept verbatim for the architect review diff)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch
master. Read STATUS.md top to bottom before editing — Decisions ("Config is
the control plane; .env is bootstrap-only" + the two user-locked 39d
decisions), the 39a knob audit table sections B/C/D, and plan row 39d-2 are
binding. Baseline: bun test **234 pass / 0 fail** (650 expects, 31 files);
build **1,691,112 B = 1.69 MB byte-exact NEW BASELINE**. The desk runs
`bun --watch` on THIS checkout — every src save reboots it (paper, but
treat it as hot). AT OPEN always re-measure live state: `cat
/tmp/ridsolbot.pid` (last seen PID 7), `ls -la swarm.log*` (live handle was
`swarm.log.1` at the 39d-1 close — drift is the norm, find the freshest
mtime), `/health`, `/swarm/status` (expect dry_run:true, matching:false,
recipes_enabled:0, auto_start_count:0 unless the operator toggled).
Secrets never in diffs, never echoed. Never push mid-red. ANTI-VACUITY =
throwaway worktree of the pre-fix sha (symlink node_modules, copy .env +
the new test), report the broken-state count at the FINAL tree.
DEPLOY-PROOF RULE (39d-1 review correction — do NOT repeat it): the close
claim must be a boot marker timestamped AFTER the final src edit, never a
"stat says mtimes predate the last reload" argument (the 39d-1 close made
that claim and it was false — the live process predated the final index.ts
revision). Best marker pair since 39d-1: `persisted config loaded
(overrides env defaults)` + `boot mode: PAPER (DRY_RUN)` in the live handle,
plus `Scheduling Gamma`. Probe scripts must use the ConfigService
constructor seam or restore every value they write — a review probe that
flips DRY_RUN_MODE through the shipped setter mutates the OPERATOR row
(this happened to the 39d-1 reviewer; recorded in its review).

MEASURED AT THE 39d-1 CLOSE (trust, re-verify cheaply):
- ConfigService now: constructor db-injection seam (`new
  ConfigService(() => db)`); `init()` = persisted-override boot load,
  awaited in index.ts main() BEFORE every consumer; secret class live
  (isSecret/displayValue; redaction on log + event + getAll + tg /set);
  new keys RECIPES_ENABLED, KILL_SWITCH + the 5 secret flags (defaults
  EMPTY, values still in env). init() persists the seeded DRY_RUN_MODE
  when the plane has no row (DRY_RUN_MODE ONLY — RECIPES_ENABLED is not
  persisted at boot; 39d-2/39d-3 may change that deliberately).
- dry-run single source: `tradeExecutionService.paperMode()` is THE gate
  expression (executeBuy/executeSell/position filters); /swarm/status +
  /desk + tg + PMS + MEW + CrashRecovery + interlock all read the cache.
  `seedDryRunMode(rawA, rawB)` is the pure env seed mapper. New route
  `POST /swarm/dryrun {paper:true|false}` (garbage → 400). Header pill
  lives in index.html (`mode-pill`, `live-confirm-modal`, `refreshModePill`
  on the 5s loop) — its confirm fields come from /desk wallet fields
  (`address`, `max_trade_size_sol`, `rpc_host`).
- killSwitchOn() = cache ∪ env fail-safe OR (HOT); interlock refuses LIVE
  boot while on. The plane currently has NO KILL_SWITCH row (the fixture
  deletes its own) — do not be surprised.
- Bun module facts that bit 38c and stayed true: mock.module is
  order-sensitive; prefer constructor seams. HTML/TS here are LF (tool
  renderings show \r\n; do not target CRLF).

SCOPE (plan row 39d-2, the "organized place"): the **/setup wizard** —
Connection (RPC / wallet pubkey / WEB_TOKEN status), Model (base URL, name,
key, TEST CONNECTION probe), Wallet (pubkey + address + balance,
read-only), Data feeds (GMGN/Birdeye/RugCheck keys + INGEST_* toggles),
Run mode. **Absorb `llm_*` out of settings.db** via an idempotent boot
migration into ConfigService (its per-request hot-read is the template),
then deprecate that store's llm keys; **repoint the 4 DEAD /settings
inputs** (max_trade_size_sol, default_tp_pct, default_stop_pct,
default_clock_sec — all measured zero engine-readers) onto their real
ConfigService keys + whitelist POST /settings (carries 39b-2); orphan-key
decisions asked PER-KEY with the user (carries 39b-5 — ask, do not guess);
`INGESTION_INTERVAL_MS` split-brain unified (carries 39b-6). Secrets: the
39d-2 write path may now land ON TOP of the shipped class (set path +
masked GET already exist) — but ONLY behind the wizard's explicit save, and
never move an operator value without the user's per-secret YES.
NOT scope: reconciler + live RECIPES_ENABLED flip + WEB_TOKEN hot-change
(39d-3); tape-process knobs; never write recipes.db operator rows.
Definition of done: fixtures green via SHIPPED paths, each re-measured RED
in a worktree of the pre-fix sha (report the count at the final tree);
suite + build green with EXACT new counts + byte-exact size; live desk
verified healthy after the final src edit (/health + fresh `Scheduling
Gamma` marker in whichever log file is LIVE at that moment); record and
restore every config_settings row fixtures write. Close: STATUS.md — check
39d-2, deviations (every wizard-surface + migration judgment + every
user answer), threads updated, last-green sha + counts + NEW byte-exact
size, then regenerate **39d-3** as the operative prompt. Commit
`phase-39d-2: ...`; push; end the engraphis session with the handoff.
```

## NEXT-PROMPT — 39a (CLOSED 2026-12-10; kept verbatim for the architect review diff; amended at the 38c architect review)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md first — Decisions + open threads are binding. HEAD = the
38c architect-review commit (ledger-only; PASS with corrections — see the
"38c architect review" section) on top of the 5795161/a6c4ef0/a133be6
follow-ups on the 9477ab7 close, all ledger-only, suite green at each;
bun test = 218/0 (567 expects, 29 files). CAUTION (measured
37c, reconfirmed 38b+38c): the live desk (PID 6509, paper mode) runs
`bun --watch` on THIS checkout — every src save hot-reloads it. Live-window
log greps MUST read swarm.log.1 (log-handle drift, open thread — swarm.log
does not exist). Never push mid-red. Smoke pattern: WEB_PORT=3100 side desk
with /tmp/ridsolbot.pid moved aside then restored (Telegram 409 while both
desks poll = benign; kill the side desk and prove 3100 free before close).
NEW 38c CAUTION: RECIPES_DB_PATH scopes recipes.db ONLY — watchlist.db,
tape day files and Telegram are SHARED, so a side desk that reaches
maybeBuy writes paper positions into the operator book (38c did: 4 rows —
QDOGE+QOGE @04:14:28, QOGE+RUMORS @04:52:58, all CLOSED at 0.0525 SOL; the
ledger's earlier "2" was read after boot #1 only). Park the watcher
(INGEST_MIGRATION_EDGE=false) if the audit smoke must not touch money state.
38c-REVIEW OPS NOTE: reload markers 05:50:50 + 05:51:03 in swarm.log.1 are MY
anti-vacuity probe briefly running pre-38c src on the watched checkout (14 s,
zero buys, restored at 05:51:14) — not manglement; and do NOT revert src/ on
this checkout to run fixture probes once RECIPES_ENABLED is 1. Tape daemon independent — never restart
from tests.

MEASUREMENTS FROM 38c (trust, re-verify cheaply): the auto_start scope now
holds at BOTH load points — bootAutoStart count AND evaluateCandidate agree
(the evaluator remembers requireAutoStart; start/restartMatching clear it —
explicit operator start stays the full enabled set). LIVE STATE CHANGED vs
the 38b ledger: operator recipes.db `recipe:mig_edge_runner_delay` is
enabled + auto_start=1 (drift, see open thread — a RECIPES_ENABLED=1
relaunch is one step from real buys through it; do not re-claim "all
enabled rows auto_start=0" without checking). The flip smoke measured:
dark boot (all 0) -> count 0 + zero evaluations; one row flipped -> count 1
+ ONLY that row evaluated (the flip's DRY paper buys, 4 rows total, landed in
the SHARED operator book — see the CAUTION). Bun
mock.module wiring for db.ts-backed fixtures is now fully documented in
Deviations (?query non-propagation + load-time binding) — reuse the
auto-start-scope-composition.test.ts order verbatim.

MEASUREMENTS FROM 38b still valid: fallback DEAD — maybeBuy buys only via a
passing recipe; `reason=no_strategy` is live (5+ occurrences, recheckPending
path — still don't chase it, it is the 38b path working; 38c saw it live
again on the OFF desk). POST /strategies/:id/auto-start + GET auto_start +
/swarm/status auto_start_count round-trip verified (38c re-probed on a temp
db copy). ConfigService already keys MAX_TRADE_SIZE_SOL (env.ts default 0.5,
live .env = 0.07). positions table lives in .eliza/watchlist.db with
entered_at (TEXT, CURRENT_TIMESTAMP) — NOT created_at/buy_ts/mint (38c
session wasted two queries on those).

NEW 39a INPUT from the 38c smoke (measured, pre-existing, one-line class):
/swarm/status returns dry_run = (process.env.DRY_RUN === "1") while .env
ships DRY_RUN=true — the UI reports dry_run:false while execution IS paper
(crash-recovery logs mode DRY_RUN; every buy logs [DRY_RUN] BUY). That is
exactly the prompt's "key exists in ConfigService but the route reads raw
process.env" FAKE-knob class — put it in the decision table (verdict
probably (a)-broken: the route should read ConfigService; fixture required
if fixed).

TASK (plan row 39a): web-only audit of env-only runtime knobs. Enumerate by
grep, don't trust memory: env getters in src/utils/env.ts + the ConfigService
key union (~36/192/500) + process.env reads in src/index.ts (RECIPES_ENABLED
is one; WEB_PORT/DRY_RUN…) + process.env reads in src/web/app.ts (the
dry_run field above shows app.ts is in scope — grep it too). For EACH knob
decide: (a) already UI-manageable via /settings (verify the route writes AND
the runtime reads ConfigService, not raw process.env — a key that exists in
ConfigService but is read from process.env at boot or per-request is a FAKE
knob: name those loudly), (b) move to UI in 39b (list the wiring: key
exists? UI control? hot-reload vs restart needed — measure which consumers
read live vs cache at boot), or (c) stays env with a one-line reason
(secrets, boot-order, safety interlocks like KILL_SWITCH). Deliverable: a
decision table in STATUS.md under a "39a knob audit" heading — one row per
knob: name | where defined | who reads it (file:line) | UI today? | verdict.
NO src/ changes this phase unless a knob's UI wiring already exists and is
broken in a one-line-fixable way (then fix + fixture). If you touch web
code, ship a mapper-level fixture per DEV-PROCESS v1.2 (wiring field X ⇒ the
test calls the SHIPPED route/mapper with realistic payloads).
Close: bun test green (baseline 218/0 + yours; exact counts, mismatch =
stale tree, stop and report); build if src touched; boot smoke ONLY if src
touched (else live-desk curl evidence suffices); STATUS.md (check 39a box,
table, deviations, threads, last-green sha + counts, regenerate 39b — or
40a if the user's roadmap priority shifted — as operative); commit
`phase-39a: env-knob audit — decision table`; push; stop. Secrets never in
diffs (grep your diff for TOKEN|KEY|SECRET|MNEMONIC before committing).
The architect review of 38c happens BEFORE this phase runs (completed
phases get reviewed before the next prompt goes operative).
```

## (superseded) NEXT-PROMPT — 39a draft (amended at the 38b architect review 2026-12-10; content kept below for the audit trail)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md first — Decisions + open threads are binding. HEAD = the 38b
close commit; bun test = 212/0 (547 expects, 28 files). CAUTION (measured
37c, reconfirmed 38b): the live desk (PID 6509, paper mode) runs `bun --watch`
on THIS checkout — every src save hot-reloads it (verify final-src via
`Scheduling Gamma` line count / last marker timestamp in swarm.log.1; logs
ROTATE, check swarm.log.1 too). Never push mid-red. Smoke pattern: WEB_PORT=
3100 side desk with /tmp/ridsolbot.pid moved aside then restored (38b ran
this clean; Telegram 409 while both desks poll = benign; kill the side desk
and prove 3100 is free before close). Tape daemon independent — never restart
from tests.

MEASUREMENTS FROM 38b (trust, re-verify cheaply): fallback is DEAD —
maybeBuy buys only via passing recipe; `reason=no_strategy` is LIVE (5
occurrences by 2026-12-10 01:41:38, from the recheckPending path — the 38b-close
"0 occurrences" was a true-at-close snapshot, corrected at the 38b architect
review; still don't chase it, it's the 38b path working). NOTE: run 39a only
after 38c (auto_start per-candidate-scope fix) closes — its P1 evidence is in
the 38b review section; auto_start column live in operator recipes.db
(NOT NULL DEFAULT 0, all enabled rows 0); boot path = bootAutoStart()
(loadEnabledRecipes({requireAutoStart:true})); manual /swarm/start = full
enabled set; POST /strategies/:id/auto-start + GET auto_start column +
/swarm/status auto_start_count all verified round-trip on :3000. RECIPES_ENABLED
is still the boot master switch (launcher env, unset live) — whether it
stays env-only or gets a UI/env-management surface is a 39a DECISION ROW.
ConfigService already keys MAX_TRADE_SIZE_SOL (env.ts:23 default 0.5, live
.env:57 = 0.07) — audit whether the /settings UI surface actually reads/writes
it. positions table lives in .eliza/watchlist.db with entered_at (TEXT,
CURRENT_TIMESTAMP) — NOT created_at/buy_ts (38b session wasted queries there).

TASK (plan row 39a): web-only audit of env-only runtime knobs. Enumerate by
grep, don't trust memory: env getters in src/utils/env.ts + the ConfigService
key union (~36/192/500) + process.env reads in src/index.ts (RECIPES_ENABLED
is one; WEB_PORT/DRY_RUN…). For EACH knob decide: (a) already UI-manageable
via /settings (verify the route writes AND the runtime reads ConfigService,
not raw process.env — a key that exists in ConfigService but is read from
process.env at boot is a FAKE knob: name those loudly), (b) move to UI in
39b (list the wiring: key exists? UI control? hot-reload vs restart needed —
measure which consumers read live vs cache at boot), or (c) stays env with a
one-line reason (secrets, boot-order, safety interlocks like KILL_SWITCH).
Deliverable: a decision table in STATUS.md under a "39a knob audit" heading —
one row per knob: name | where defined | who reads it (file:line) | UI today?
| verdict. NO src/ changes this phase unless a knob's UI wiring already
exists and is broken in a one-line-fixable way (then fix + fixture).
If you touch web code, ship a mapper-level fixture per DEV-PROCESS v1.2
(the anti-drift rule: wiring field X ⇒ test calls the SHIPPED route/mapper
with realistic payloads).
Close: bun test green (baseline 212/0 + yours; exact counts, mismatch =
stale tree, stop and report); build if src touched; boot smoke ONLY if src
touched (else live-desk curl evidence suffices); STATUS.md (check 39a box,
table, deviations, threads, last-green sha + counts, regenerate 39b — or
40a if the user's roadmap priority shifted — as operative); commit
`phase-39a: env-knob audit — decision table`; push; stop. Secrets never in
diffs (grep your diff for TOKEN|KEY|SECRET|MNEMONIC before committing).
Architect review of 38b happens BEFORE this phase's close regenerates the
next NEXT-PROMPT (completed phases get reviewed before the next prompt goes
operative).
```

## NEXT-PROMPT — 38b (CLOSED 2026-12-10; kept for the audit trail)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch master.
Read STATUS.md first — Decisions + open threads are binding. HEAD = the 38a
close commit; bun test = 203/0 (501 expects, 27 files). CAUTION (measured
37c, unchanged): the live desk (PID 6509, paper mode) runs `bun --watch` on
THIS checkout — every src save hot-reloads it (verify reload via
`Scheduling Gamma` line count in swarm.log.1). Never push mid-red. Smoke
pattern: WEB_PORT=3100 side desk with /tmp/ridsolbot.pid moved aside, then
restored (38a ran this clean; Telegram 409 while both desks run = benign).
Recipes remain OFF via launcher env. Tape daemon (PID ~51) independent and
live — never restart it from tests.

MEASUREMENTS FROM 38a + its architect review (trust these, re-verify cheaply):
attribution is LIVE — watcher fall-through buys persist
`hardcoded:30a-fallback` (6 operator rows at review time, still writing — the
fallback is currently the desk's ONLY live buy path: gamma can't BUY per 37c
ceiling, RECIPES_ENABLED=0 in launcher env, matcher never loads); tape
decisions carry strategy_id (15 committee_v1 rows on day file 2026-12-09,
grows with ticks); backtest JSON carries strategy_id UNDER `result`
(`{ok, result:{strategy_id,…}}`); worker runs ~1.4-4s post import-guard
(migrationGrid.main() guarded
if import.meta.main — do NOT un-guard it, fixtures depend on pure imports).
positions.strategy_id NULL backlog 1604/5456 (never backfill — append-only
ledger semantics apply to attribution too; the 38b fallback death is what
stops the bleeding). STRATEGIC (from the 38a review): killing the fall-through
while launcher env keeps RECIPES_ENABLED=0 means ZERO buys desk-wide until the
user relaunches with recipes on AND the mig-edge-v1 seed is imported +
enabled/auto_start=1. So the seed + auto_start parts are not nice-to-haves —
land them WITH the fallback death, and say the dark-until-flip consequence in
the close report. Also: strategies.db has legacy BARE ids (test_holders_high,
test_liq_range) beside recipe:* rows — prefix is right going forward but treat
bare as legacy in any grouping. Bun 1.4.2 mock.module semantics are fixture-documented
in tests/strategy-attribution.test.ts + Deviations (function-arg, patches
internal calls, ?query for fresh instances) — reuse that pattern.

TASK (plan row 38b): kill the fallback per the locked decision.
1. MigrationEdgeWatcher.maybeBuy: when the recipe path is active and
   nothing matches — ALREADY returns (no buy). The FALLTHROUGH is the
   fallback: facts absent OR matcher off OR enabledCount==0 → today buys
   hardcoded with tradeSize 0.75 and the 38a sentinel. Flip it: log
   `reason=no_strategy` and return without buying. Delete the consts the
   hardcoded path alone uses (tradeSize 0.75, MIN_LIQUIDITY/MAX_LIQUIDITY —
   audit recheckPending's legacy skips FIRST: if those consts feed the
   legacy skip checks too, the deletion must come WITH the legacy-path
   removal, not before; measure which consts have non-fallback readers
   before deleting anything).
   NOTE: deleting the fall-through removes the ONLY writer of
   `hardcoded:30a-fallback` — keep the string alive in fixtures + this
   ledger (historic rows reference it) but assert no NEW writes.
2. auto_start: strategies table gains `auto_start INTEGER DEFAULT 0` via
   the existing additive-migration pattern in src/recipes/db.ts (PRAGMA
   table_info guard — mirror how decisions.ts adds columns). On boot,
   recipesEvaluator starts matching for a recipe only if auto_start=1...
   measure first: startMatching() is global (enabledCount over all enabled
   recipes), so scope the semantics: auto_start gates which ENABLED
   recipes reloadEnabled() returns, or it gates the watcher's buy
   permission — pick one, write it into Decisions-adjacent Deviations with
   the measurement that forced the choice.
3. Web UI: auto_start toggle on the strategy editor (web/app.ts
   POST/GET + public/ui editor surface — minimal, no redesign; 39b owns
   the dashboard). Seed JSON `mig-edge-v1` mirroring the deleted fallback
   constants (liq 25k–100k window, size 0.75, plus the current entry
   behaviors you measured in maybeBuy — the seed must make the enabled
   path behave like the dead fallback so the desk does not go dark on
   import). Ship in artifacts/examples/, import via the existing draft
   flow (same pattern as committee_v1; note meta.import="draft" convention
   from 38a), NOT auto-inserted.
4. Dark-desk honesty check (user decision 38b-adjacent, from Decisions):
   after the fallback dies, recipes OFF or zero auto_start ⇒ mig_edge
   buys NOTHING. That is intended (web is the brain) — state it in the
   ledger close, do not hedge with a resurrected default.
Tests: fixtures only (temp dbs / stubbed services, DEV-PROCESS v1.2 shipped
paths; mock.module pattern from 38a). Required: (a) maybeBuy with matcher
off → NO executeBuy call (fallback dead; assert via stubbed transport);
(b) recipe-match → buy carries recipeId (38a sentinel now inert — assert
fallback rows stop); (c) auto_start migration on a pre-migration temp db
(additive, DEFAULT 0); (d) reloadEnabled/auto_start scoping semantics
fixture per choice above; (e) mig-edge-v1 seed parses under RecipeSchema,
compiles, gates match the deleted consts' numbers.
Close: bun test green (baseline 203/0 + yours; exact counts, mismatch =
stale tree, stop and report); bun run build; boot smoke side desk 3100
(pidfile park/restore, /health, gamma tick, ZERO mig_edge buys expected
while recipes are OFF — log evidence of reason=no_strategy if the watcher
polls during the smoke); live reload check; STATUS.md (check 38b box,
deviations, open threads, last-green sha + counts, regenerate 39a — or 40a
if the user's roadmap priority shifted — as operative); commit
`phase-38b: kill the fallback — no strategy, no buy; auto_start gates
boot`; push; stop. Secrets never in diffs. Architect review of 38a happens
BEFORE this phase's close regenerates the next NEXT-PROMPT (completed
phases get reviewed before the next prompt goes operative).
```

## NEXT-PROMPT — 39e (CLOSED green 2026-12-13 — kept verbatim for the architect review diff; OPERATIVE at handoff was: 39d-4 CLOSED green 2026-12-12 + architect
review **PASSED 2026-12-13**, amended WITH the review's corrections: item 2a
adds the /ui lockout fix + fixture; regenerate this block at close from the
knobs that are actually DEAD at that time)

```
CONTEXT: eliza-sol-agent, Bun repo at /home/user/eliza-sol-agent, branch
master. Read STATUS.md top to bottom before editing — Decisions ("Config is
the control plane; .env is bootstrap-only"), the 39a knob audit table, and
Deviations 39d-3 (a)-(i) + 39d-4 (a)-(k) are binding. Baseline: bun test
**296 pass / 0 fail (951 expects, 35 files)**; build **1,715,414 B = 1.72 MB
byte-exact** (39d-4 moved it from 1,713,594 in THREE steps as REDs kept
finding work — a baseline is only final after the last RED closes; do not
re-baseline again without accounting the bytes). Last-green CODE sha =
`5e2eea2`; CHECK IT WITH `git log -1 -- src` (NOT `git log -1` — a
ledger-only commit sits on top, the 39d-3 shape), and a clean tree is
then the drift check.
Live desk: `bun --watch src/index.ts`, **PID 20469** (pidfile
/tmp/ridsolbot.pid agrees; RE-MEASURE at open, drift is routine), live log
handle `swarm.log.1` **at the repo root, NOT logs/** (measured: fds
1/2/183/205 all point there; `logs/swarm.NN.log` is a separate rotated set —
reading the wrong one cost a session's orientation). Liveness signal =
quartet `persisted config loaded` + `boot mode:` + `reconciler online
(configUpdated consumer)` + `web API listening`; the reconciler line logs 13
hot keys. The desk hot-reloads src edits continuously, so deploy-proof is
routine here — still mandatory, and a bare `touch` does NOT re-exec (CONTENT
change only). NEVER `sed -i '$ d'` on a file whose trailing newline you have
not verified.

MEASURED (trust, re-verify cheaply):
- Operator plane = EXACTLY 4 rows (DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL,
  SLIPPAGE_BPS); boot history: 2 rows before 39d-1, 4 since the LLM absorb.
  39d-4 leaked THREE times (twice from ad-hoc `bun -e` scripts, once from a
  probe run in the main tree). Discipline: an AD-HOC script that writes the
  plane needs its own cleanup, and a Python sqlite3 write WITHOUT commit()
  rolls back silently while your own SELECT still shows it (39d-4 (f)). The
  anti-vacuity worktree has its own `.eliza/`, so pre-fix runs are isolated
  from the operator plane already.
- EnvSchema is a plain `z.object`: an UNDECLARED env var is stripped, not
  rejected, so a stale `.env` line is inert (39d-4 pinned that). NEVER edit
  the operator's `.env` to make a test pass.
- `.env` posture (no secrets): DRY_RUN=true, RECIPES_ENABLED=1, WEB_TOKEN
  ABSENT, INGEST_MIGRATION_EDGE=true, _DEXSCREENER_BOOSTS=true, _PROFILES=true,
  everything else false. Boot registers EXACTLY [ds_boost, ds_profile,
  mig_edge]; anything that changes that list is a regression, not a feature
  (39d-3 (a) + 39d-4's boot-identity fixture).
- All 9 SOURCE_REGISTRY feed flags are plane keys, listed in FEED_FLAGS AND in
  the summary's ingests map (10 entries with the BULLISH modifier), and hot
  through the reconciler; `BULLISH` reads per poll, not at construction.
  Parity is asserted by DERIVING from `sourceRegistry()` — add a feed and
  that test names the hand-list you forgot. Do NOT re-design
  the reconciler's hot set without a measured consumer.
- `/dev/restart` is HONEST but still degraded by default: no `RESTART_CMD` is
  set on this box, so the button relaunches BARE and unwatched and the
  operator's log redirect dies (it killed the ledger's PID 13049). Introducing
  a command file is a product decision, not a drive-by.
- **CORRECTED at the 39d-4 review (the XMLHttp premise was false):** there
  is NO XMLHttpRequest anywhere in src/. The REAL auth-surface gap is the
  bare `/ui` dashboard route: the middleware skips only `/ui/` and Hono
  ordering (measured with this repo's own Hono) 401s `/ui` the moment a
  WEB_TOKEN exists — operator lockout. 39e item 2a closes it: make `/ui`
  itself auth-exempt (the HTML shell holds no secrets once rpc_url is
  masked) and pin `/ui` 200-with-token; `/setup/connection` stays
  reachable without a header (chicken-and-egg for adopting the first
  token).
- risk.ts reads knobs through env getters today (`:109/113/121` are per-check
  reads) — moving a value to the plane means moving the READER to
  ConfigService, and enumerating EVERY existing authority for that value
  FIRST (env snapshot, spec default, zod default): 39d-3's costliest mistake
  was inventing a plane default that flipped three feeds ON.

DO (one phase, nothing more):
1. Kill or wire the three knobs 39a named FAKE/urgent that 39b/39d left
   behind: **KILL_SWITCH** (39a: a kill switch needing a `.env` edit +
   restart is anti-safety), **MAX_DEPLOYED_SOL** and **MAX_DAILY_LOSS_SOL**
   (LIVE getters in risk.ts, no web input). Per knob: plane+web, or stays-env
   with a one-line reason. If it joins the plane, follow the 39d-3/39d-4
   seeding discipline EXACTLY — seed from the env snapshot / the engine's own
   default so boot is byte-identical.
2a. **/ui LOCKOUT FIX (from the 39d-4 review; the (e)-gap re-scoped):**
   make the dashboard shell reachable once a WEB_TOKEN exists — exempt the
   exact `/ui` HTML route like `/ui/` already is (or gate only data
   routes), keep `/setup/connection` header-free-reachable so the first
   token can still be adopted, and pin in a fixture: with a token set,
   GET `/ui` == 200, GET `/setup/summary` 401s without the header and
   200s with it, GET `/` still redirects. The shipped 39d-4 e2e fixture
   never GETs `/ui` — that is how the lockout shipped green.
2. Pin each with a fixture that drives the SHIPPED reader (never a copy), and
   re-measure that a fresh boot's risk posture is IDENTICAL to today's under
   the operator's .env. Anti-vacuity: worktree at the PREVIOUS close's sha,
   FINAL test files, a behavioral probe if the fixture is import-level RED,
   node_modules symlinked.
3. Close per ritual: suite green vs ledger ON THE FINAL TREE (>= 296/0 and
   account every expect delta), byte-exact build vs **1,715,414 B",,
   deploy-proof quartet after the final src edit, plane re-read and restored
   to 4 rows, STATUS.md rewrite IN THE SAME COMMIT as the code + commit
   `phase-39e: ...` + push + engraphis handoff. Secrets never in diffs; smokes
   stay PAPER; a patch script must POST-WRITE VERIFY (re-read, assert needles)
   before you believe its own OK line (39d-4 (f)).
NOT scope: settings.db retirement (wallet key STAYS, 39d-3 verdict); tape
knobs; MAX_TRADE_SIZE_SOL (already web-wired); the 39c observability half;
40a's unification; do NOT re-baseline the build without accounting the bytes.
```

## 39d-4 architect review (2026-12-13, post-close; 5e2eea2 + 80f4b90 audited)

**Verdict: PASS** — the phase shipped everything its prompt demanded and
nothing is broken, but the review found the close contained **three factual
errors** (one premise INVENTED, one count WRONG, one belief re-created from
transport artifacts) — all corrected in place, no src change required.
- **Step 1 — diff vs Decisions:** src commit `5e2eea2` (11 files,
  +1240/−238) + honest ledger-only `80f4b90`; `git log -1 -- src` ==
  `5e2eea2` verified; tree clean; reflog own-chain; stash still the
  `f04a6af` relic; secrets grep `3e319d4..80f4b90` = 0. Locked plane-wins
  precedence intact; 38c scoping untouched; the maskRpcUrl display decision
  (deviation (a)) is **RATIFIED by this review**: tail-only
  credential-shape masking + the `rpc_url_masked` honesty flag +
  empty-prefill rule is the right call — self-hosted URLs stay raw, hosts
  stay readable, the lossy-write-back trap is closed. Item ordering
  deviation (39e before 39c) **ratified**: finishing "no operator edit
  needs .env" IS the locked Decisions scope; 39c is a new surface and
  stays unqueued.
- **Step 2 — ledger vs code:** `bun test` **296/0 (951, 35)** re-measured;
  the expect-BALANCING verified independently:
  `config-reconciler-39d3.test.ts` standalone = **88**, `hot-config-39d4.
  test.ts` standalone = **18/128**, and `818−83+88+128 = 951` EXACTLY; only
  the NEW test file touched tests/ (no pre-existing assertion edited —
  true). `bun run build` **1,715,414 B byte-exact** == NEW BASELINE.
  `.env.example` 5,497 B, **0 duplicate keys among 68** (measured, the (j)
  footgun stays fixed); index.html 161,708 B; WALLET_MIRROR: 19 grep hits
  in src+tests = ALL comments + the anti-zombie fixture's own needles
  ("killed, not zombied" verified, including the non-comment-reference
  pin). Plane = exactly 4 rows, re-measured after MY suite runs (the
  standalone-run leak discipline holds).
- **Step 3 — load-bearing re-measurements, all personal:**
  1. **Anti-vacuity re-run:** worktree at `3e319d4` (+node_modules +`.env`
     SYMLINKED per the two recorded traps) → fixture **0 pass / 1 fail /
     1 error** — `SyntaxError: Export named 'INGEST_FLAG_KEYS' not found`
     exactly as named. The phase's behavioral probe was NEVER COMMITTED
     (lives only as text; both worktrees pruned — honest, recorded), so
     this review RE-DERIVED a 5-RED probe: **0/5 at pre-fix → 5/5 on the
     phase tree** (trio-keys / restart-posture / WALLET_MIRROR-dead /
     wrapper-present / masked-flag-present).
  2. **Deploy-proof causal:** newest src = app.ts **23:46:27.16**; quartet
     (`persisted config loaded {rows:4}` + `boot mode: PAPER` +
     `reconciler online` + `web API listening`) ALL at 23:46:27; boot
     registrations EXACTLY [ds_boost, ds_profile, mig_edge]; hot_keys =
     **13** (counted from the live line); desk PID 20469 == pidfile.
  3. **Live re-probes:** `rpc_url: …v2/…no8h` + `rpc_url_masked:true` and
     **0 occurrences of `alch_` in the whole live summary** — the 39d-3
     review's credential leak is CLOSED on production; feed posture matches
     `.env` 10/10 (script-diffed); `GET /ui` == disk byte-for-byte with 45
     deskFetch (the 2 remaining bare `fetch(` are INSIDE the wrapper —
     initial + retry). My only live write was `POST /setup/connection {}`
     → `{saved:[]}` keep-semantics, 0 rows.
- **Corrections the review wrote into the ledger:**
  1. **The (e)-gap was invented and masked the REAL gap.** No
     `XMLHttpRequest` exists in src/ at HEAD or at `3e319d4`; `/ai/chat`
     is deskFetch + `res.json()` (covered). The actual uncovered surface:
     middleware skip-prefix is `/ui/` but the dashboard is `/ui`, and Hono
     guards routes registered before a later `app.use("*")` — proven with
     THIS repo's Hono: `/ui -> 401`, `/ui/app.js -> 200` once a token
     exists. **Setting a WEB_TOKEN today locks the operator out of the
     only browser on the box.** The 39d-4 fixture's e2e never GETs `/ui`
     with a token — the test gap that let it ship green. 39e item 2a now
     owns the fix + the pin. (Harmless while WEB_TOKEN is unset, which is
     why no live probe ever hit it.)
  2. **Leak arithmetic:** the close says "FOUR leak events" and its own
     enumeration is FOUR EVENTS / **14 ROWS** (2+2+10); the 39e prompt's
     follow-up wording "leaked THREE times" matches neither — count events
     AND rows, and the final measurement (4 rows, verified twice) is what
     matters.
  3. **The CRLF belief, killed with evidence:** every STATUS.md blob ever
     committed = 0 CRLF; zero tracked files contain CR; autocrlf unset; no
     gitattributes. The "it was CRLF for 39d-3" line came from a TOOL
     ERROR MESSAGE escaping `\r\n` — quoted into prose three phases in a
     row. Repo-wide convention: LF, full stop; anchor patches on single
     lines; verify endings by bytes before believing any prose.
- **Probe-loss note:** the behavioral probes (phase's RED1–RED9 and this
  review's 5-RED) live only as text; re-derivation is cheap (one test per
  shipped-then-absent surface) and this review just proved that.
- **Ops facts at review time (39e re-measures at open):** supervisor **PID
  20469** == pidfile, tape 51/53, live handle `swarm.log.1` at repo ROOT
  (the prompt's fd evidence is correct — `logs/swarm.NN.log` is separate);
  desk PAPER/DARK; plane 4 rows; WEB_TOKEN unset (which is the ONLY reason
  the /ui lockout is latent today); LLM endpoints unreachable from inside
  this container (do not chase /setup/model/test passed:false internally).

## What 39d-4 did NOT touch (recorded so the next session does not guess)
- **39c (observability: dashboard DEFER reasons, matching state) is still
  unqueued.** The 39d line said "39d-4 then 39c"; this close promotes 39e
  because finishing "nothing important needs a .env edit" is LOCKED Decisions
  scope, while 39c is a new surface. Reorder at review if the architect
  disagrees — the gate is the review, not this preference.
- MAX_DEPLOYED_SOL / MAX_DAILY_LOSS_SOL / KILL_SWITCH stayed untouched
  because the 39d-4 prompt named them NOT-scope. That is exactly 39e's list.
- `virtual_wallet_sol` (39d-3 thread) stays; its two readers did not need to
  move. The settings.db retirement verdict stands (wallet key STAYS).
- **`index.html` is LF, not CRLF** (measured CR count 0). The 39d-4 prompt's
  "156,783 B" was the pre-phase figure; the file is now **161,708 B**. A CRLF-
  anchored patch there cannot match — that is how one 39d-4 patch failed
  outright, and it is the third stale line-ending belief this project has
  produced, so it is now written down as a fact rather than a memory.
- The operator's `.env` still carries `WALLET_MIRROR_INTERVAL_MS=20000`
  (line 45): inert by design, pinned by a fixture.

## 39e close record (2026-12-13) — measured, this commit
Items shipped (all three prompt items + the 2a sub-item):
1. **MAX_DEPLOYED_SOL + MAX_DAILY_LOSS_SOL joined the plane.** Enumerated
   every authority BEFORE making the plane authoritative (the 39d-3 (a)
   lesson applied to money knobs): env zod defaults (""), env getters
   (parseFloat, LIVE per checkBuyRisk via risk.ts wrappers), ZERO web
   readers, ZERO plane presence. Shipped: ConfigKey + env-seeded
   descriptors + explicit `z.coerce.number().min(0)` cases + `getNumberSafe`
   readers (env = fail-safe fallback, never inverted) + web inputs through
   the EXPORTED `SETTINGS_REPOINT` map + `/desk` fields + Telegram risk
   view. Boot byte-identical: live `/desk` shows 2 / 0.5 == env, and the
   operator plane holds no row for either key.
2. **KILL_SWITCH web half (the 39a urgent row, web-only).** Run-mode card
   checkbox → `toggleKillSwitch()` → `POST /settings {kill_switch}` → plane
   key, hot through `killSwitchOn()` (39d-1's cache ∪ env OR untouched).
   `/setup/summary` run_mode.kill_switch now reads `killSwitchOn()` — the
   39d-1 single-source rule 39a pinned for dry_run: an env trip can never
   render as "off" while the gate halts every buy. Env stays the
   process-level fail-safe the UI cannot out-vote (documented in the
   toggle's copy).
2a. **The auth surface is now explicit, not order-dependent.** Exempt:
   `/ui/*`, bare `/ui`, `POST /setup/connection` (the first-token adoption
   path). Everything else gated. Pinned behaviorally (200/401 matrix with
   a real token through the shipped setter) AND textually (the middleware
   names both exemptions). Pre-fix the bare /ui worked by registration-order
   luck and the connection POST 401'd — the measured lockout (deviation
   (c)).
2. **Fixtures drive the SHIPPED readers**: `checkBuyRisk` (the actual money
   gate at TradeExecutionService.executeBuy:723), `killSwitchOn`,
   `maxDeployedSol`/`maxDailyLossSol`, the `/desk` + `/settings` +
   `/setup/summary` + `/setup/connection` routes. Structural parity derived
   from `SETTINGS_REPOINT` (the 39d-4 export lesson, applied on day one):
   the fixture iterates the shipped map, never a hand list.
NOT touched: the other (b)-rows (pool_drop_pct, slippage web surface,
max_concurrent web surface, MAX_TRENDING/MAX_TOP_TRADERS), the STALL_SEC
schema defect, 39c observability, `/ui/` trailing-slash 500, settings.db.

## 39e architect review (2026-12-13, post-close; 4f5f8d7 + 932d743 audited)

**PASS.** Close claims re-measured TRUE at HEAD `932d743` (clean tree;
`git log -1 -- src` == `4f5f8d7`, exactly as pinned): `bun test` **305/0
(1,019 expects, 36 files)**; `tests/risk-knobs-39e.test.ts` standalone
**9 pass / 68 expects** = the exact claimed delta; `bun run build`
**1,716,759 B byte-exact**; `await deskFetch(` == **45**; quartet — ALL
FOUR lines incl. the one the entry omitted (`web API listening on
0.0.0.0:3000`) printed **2026-12-13T20:03:55**, boot_at_ms 20:03:55.399 ≥
newest src 20:03:55.289 (causal); boot registrations
`[ds_boost, ds_profile, mig_edge]`; hot_keys **13**; plane exactly **4
rows**, HALT rows **0** — re-measured AFTER this review's own suite runs;
PID 20469 == pidfile; live `/desk` max_trade 0.07 / max_deployed 2 /
max_daily_loss 0.5 == env (zero plane rows for the new keys); `/ui` served
== disk byte-identical (164,720 B); **0 `alch_`** in the live summary;
CR = 0 on all 8 touched files; worktree list clean; no secrets in the
diff. Diff vs Decisions: 8 files, all inside the 39e scope; the kill-switch
change HONORS the locked cache-∪-env fail-safe OR (renders execution
truth, never weakens it); no product invariant touched.

**Corrections to the 39f census (re-measured at this review; applied to
the operative prompt in place):**
1. "all five ARE plane keys" — **FALSE for POOL_DROP_PCT**: grep count of
   `"POOL_DROP_PCT"` in ConfigService.ts is **0**; it lives only in
   env.ts:74 (`z.string().default("30")`) + recipe exits (compile/schema/
   ingredients/ai). The other four ARE plane keys, **but each one's ONLY
   `configService` reader is a Telegram DISPLAY line**
   (TelegramAdminBot.ts:490/492/505/506) — every ENGINE consumer still
   reads the env getter directly: MAX_TRENDING/MAX_TOP at **construction
   time** (WatchlistService.ts:116-117, BirdeyeNewListingWatcher.ts:31) or
   per-call env (DexScreener Latest/Trending/Boosts/Profiles); SLIPPAGE +
   MAX_CONCURRENT are the only two with real per-call plane readers
   (TES:118/395/729, TES:703, WLS:1242). Wiring the others is a
   **REPOINT-first job (engine reader → plane, call-time) then an input**;
   an input alone would keep lying — the tg card would move while the
   engine ignores it (the 39a FAKE pattern, inverted).
2. **STALL_SEC defect sharper than recorded:** `.env:78` holds
   `STALL_SEC=0` (explicit OFF); EnvSchema has NO STALL_SEC field and zod
   **strips** unknown keys (env.ts:82 `EnvSchema.parse`), so
   `parseFloat(env.STALL_SEC)` = `parseFloat(undefined)` = NaN →
   getStallSec() falls through `raw === 0` to the **45s default**
   (env.ts:389-392). The operator's explicit off is **NOT in effect on the
   live desk today**; adding the field is a behavior change 45s → off, and
   the before half of the before/after is already measured.
3. 127.0.0.1 audit item armed: app.ts:76 comment says "Otherwise open on
   127.0.0.1 only"; index.ts:363 DEFAULTS `"127.0.0.1"`; the live operator
   process env carries `WEB_HOST=0.0.0.0` (read from /proc/20469/environ).
   Comment-vs-deployment mismatch confirmed — 39f item 3 owns the fix.
**New finding (thread, not scope):** the `POST /setup/connection` auth
exemption (app.ts:97) is **unconditional** — on a token-SET box any
networked client can rewrite RPC_HOST or SET WEB_TOKEN over an
unauthenticated POST. Tolerable only while adopting the FIRST token; the
39f auth-honesty audit (item 3) decides whether to gate it once a token
exists. Thread added to the parking lot.

## NEXT-PROMPT — 39f (CLOSED 2026-12-22 — kept verbatim for the architect
review diff; all 3 items + the pre-flight additions shipped; the "decide
or DEFER" clause resolved to ship-all-four — Deviation 39f (b))
(OPERATIVE at issue: 39e CLOSED green + architect review PASS 2026-12-13)

**Scope (regenerated at the 39e close from the knobs actually unwired at
close — 39a table re-read against the 39e tree, plus what 39e measured):**
1. **Finish the (b)-rows** — the remaining knobs with no web input:
   `SLIPPAGE_BPS`, `MAX_CONCURRENT_POSITIONS`, `POOL_DROP_PCT`,
   `MAX_TRENDING_TOKENS`, `MAX_TOP_TRADERS`. **39e-review census (measured,
   trust over recall):** SLIPPAGE + MAX_CONCURRENT are plane keys WITH real
   per-call plane readers (TES:118/395/729, TES:703, WLS:1242) — these two
   need an INPUT only; the 2026-12-22 pre-flight census found THREE more
   knobs in that same input-only class the prompt missed (verified: plane
   key + HOT per-call plane reader, zero web input, tg card only):
   `TRAILING_STOP_PCT` (PMS:194), `EXIT_ATR_K` (PMS:200),
   `STALE_POSITION_MINUTES` (PMS:93) — all three are 39a (b)-rows whose
   repoint half shipped in 39d-2 with only tp/stop/clock inputs; AND
   `POSITION_CHECK_INTERVAL_MS` (plane key, PMS:40 reads the cache at
   start(), reconciler already reschedules the loop via stop()/start() —
   the 39a row's "restart-required" verdict is STALE, its reschedule half
   shipped in 39d-3) — also input-only. Decide whether the four belong in
   this phase's UI slice or get an honest DEFER with reason; do NOT silently
   narrow the (b)-set again. MAX_TRENDING/MAX_TOP_TRADERS are plane keys whose
   only plane reader is the tg display card while the engine reads env
   getters — the review's "four of them at CONSTRUCTION time" conflates
   two classes, re-grepped at the 2026-12-22 architect pre-flight: THREE
   constructor-cached reads (WLS:116 `maxTokens`, WLS:117 `maxTraders`,
   BNLW:31 `maxTokens`) plus FOUR per-poll env reads (DexScreenerLatest:104,
   DexScreenerTrending:127, DexScreenerBoosts:85, DexScreenerProfiles:81).
   All seven authority sites read env; the plane row feeds only the tg card.
   REPOINT the engine readers to the plane (call-time, `getNumberSafe`
   shape) BEFORE wiring inputs, or the input lies; **POOL_DROP_PCT is NOT
   a plane key at all** (ConfigService hits 0; env.ts:74 default "30" +
   recipe exits + PMS env read :240) — decide plane-key-or-env-explicit
   honestly, do not assume. Plus **re-verify the 39a FAKE verdicts**
   (`MIN_LIQUIDITY_USD`, `JITO_TIP_LAMPORTS`): measured at review —
   MIN_LIQ plane reader = tg display only, engine floor reads
   `getMinLiquidityUsd()` (BetaContractEvaluator.ts:73); JITO plane reader
   = tg display, engine reads `getJitoTipLamports()` (TES:207 — re-grepped;
   the review's :204 was off by 3). Same
   REPOINT-first shape. One census pass, one patch pass, one fixture pass
   (the 39d-4 discipline: enumerate every authority before wiring
   anything).
2. **STALL_SEC** (39a DEFECT row; 39e-review measurement sharpens it):
   undeclared in EnvSchema, zod STRIPS it (env.ts:82), yet `getStallSec()`
   reads `env.STALL_SEC` (env.ts:390) — `.env:78` currently holds
   `STALL_SEC=0`, which parses to NaN, so the live desk runs the **45s
   fallback while the operator explicitly asked for OFF** (PMS:287-289).
   Adding the field CHANGES live behavior (45s → 0=off): decide + ship
   with an honest before/after boot measurement (before = 45s is measured
   above); it is its own decision, not an audit drive-by.
3. **Comment-vs-behavior + auth audit**: the app.ts:76 comment claims
   "open on 127.0.0.1 only" while index.ts:363 only DEFAULTS there and the
   live operator env sets `WEB_HOST=0.0.0.0` (measured from
   /proc/20469/environ) — fix the prose or the default, honestly and in
   one place; ALSO decide the unconditional `POST /setup/connection`
   exemption (app.ts:97 — new review finding: on a token-SET box an
   unauthenticated client could rewrite RPC_HOST or set WEB_TOKEN), and
   any other "the comment says X" load-bearing claim in app.ts/interlock.ts.
   Cheap, and this repo has been burned by stale prose twice. TWO more
   surfaces measured for this item at the 2026-12-22 architect pre-flight:
   (i) a SECOND, orphaned web entrypoint — `src/web/server.ts` (13 lines,
   zero importers under src/, reached only via the unused `bun run web`
   script) duplicates the bind with its own `WEB_HOST || "127.0.0.1"` and
   NO EnvSchema parse, so it skips the boot interlock entirely; delete it or
   make it the documented entry, don't leave two binds disagreeing. (ii)
   interlock.ts floors refuse-live on `env.MAX_TRADE_SIZE_SOL` while the
   engine honors the plane key (39e wired it): after a UI resize of that
   key, the NEXT boot's refuse-live decision reads stale env — same
   comment-vs-behavior class, decide honestly, and interlock prose names
   which source it reads.
**Bindings:** Deviations 39d-3 (a)-(i), 39d-4 (a)-(k), 39e (a)-(d).
**Baseline at open:** 305 pass / 0 fail (1,019 expects, 36 files);
`bun run build` 1,716,759 B byte-exact; plane 4 rows; journal HALT rows 0
— ALL four re-measured TRUE by the 39e architect review at HEAD `932d743`
(last-green CODE sha `4f5f8d7`; open check `git log -1 -- src`), AND re-measured
TRUE AGAIN at the 2026-12-22 architect pre-flight at HEAD `70468ee` ==
origin/master, `git log -1 -- src` still `4f5f8d7`, clean tree: 305/0 (1,019,
36) in 3.94s, `dist/index.js` exactly 1,716,759 B, plane exactly 4 rows,
HALT-signature journal rows 0 (10,665 total: PRUNED 10,483 + BUY_INTENT/
BUY_EXECUTED 91+91). **Live-desk identities MOVED: the box restarted
2026-12-19 and every "PID 20469" claim in the ledger is dead history —
desk = PID 7 (`bun --watch src/index.ts`), tape = PID 52, pidfile
`/tmp/ridsolbot.pid` holds 7 (match verified).** Boot quartet re-logged
2026-12-19T20:20:45 with identical posture (rows:4, PAPER, reconciler 13
hot keys, watchers [ds_boost, ds_profile, mig_edge], `web API listening on
0.0.0.0:3000`); `/proc/7/environ` confirms WEB_HOST=0.0.0.0 with STALL_SEC
absent. Item 2's before-half therefore still stands on the live desk.
**Flags:** anti-vacuity = throwaway worktree at the 39e code sha with
node_modules + `.env` symlinked, FINAL test files, report the broken-state
count at the FINAL tree, probe `CREATED_KEYS` derived from what the probe
ACTUALLY writes; deploy-proof = quartet marker timestamped AFTER the final
src edit (full timestamps, `find -printf '%TY-%Tm-%Td %TH:%TM:%TS'`);
plane restored to exactly 4 rows before commit; a fixture firing an
auditing engine path deletes its journal rows; never POST /dev/restart
from a fixture against the live desk.
**Close:** STATUS.md in the same commit, plane re-measured, worktrees
pruned, secrets grepped, commit `phase-39f: ...`, push, stop.

---

## 40a opening record (census scout, 2026-12-23; read-only, zero src/ edits)

All four census-first bindings re-measured at HEAD `39daab8` (`git log -1 --
src` = `d1899c0` == last-green; clean tree). Baselines all TRUE: bun test
322/0 (1,134 expects, 37 files, 4.85s); `dist/index.js` 1,719,167 B
byte-exact; operator plane (.eliza/watchlist.db — config_settings lives in
the WATCHLIST db, settings.db has no such table) exactly 4 rows; journal
HALT-signature rows 0 (10,731 total); desk PID 7 == pidfile, tape PID 52;
live /health {ok:true}, /desk dry_run caps 0.07/2/0.5.

**(1) State-machine authorities (enumerated before touching any):**
- `PENDING_ALPHA` is set by exactly ONE writer: `WatchlistService.addDiscoveredToken`
  (:387 INSERT; :299 is the column DEFAULT). Callers = 10 ingestion watchers
  (DSL:111, DST:134, DSBoost:177, DSProfiles:166, Trending:84, BirdeyeNew:134,
  Phantom:65, mig_edge :289 legacy-insert + :393 poll-insert; TopTrader is
  comment-only). Alpha tick is its ONLY reader (`getTokensForAlphaEvaluation`
  :407 -> AlphaNarrativeEvaluator:72).
- Transition writers: alpha verdict -> ALPHA_PASSED/ALPHA_FAILED (updateTokenAlphaVerdict
  :427, FAIL blocks Beta because Beta's queue = status='ALPHA_PASSED' :461);
  beta verdict -> BETA_PASSED/BETA_FAILED (:499); Gamma queue (:467) requires
  alpha_decision AND beta_decision non-null AND status IN (BETA_PASSED,
  ALPHA_PASSED); gamma itself writes GAMMA_EVALUATING/TRADED/BUY_FAILED/
  GAMMA_REJECTED/DEFERRED(deferToken)/GAMMA_ERROR.
- Alpha verdict DEFER path writes DEFERRED via deferToken (:138, alpha-only); the
  other deferToken caller is gamma (:193). Two schedulers own ticks: ConfigReconciler
  interval (beta then alpha, `runBeta`+`runAlpha` deps seam, INGESTION_INTERVAL_MS
  hot) + index.ts 30s gamma interval. `requestAlphaTick` also fired by 4 watchers
  (DSBoost:210, DSProfiles:196, Trending:106, BirdeyeNew:156).
- **Live backlog measured: 0 rows in PENDING_ALPHA** (terminal backlog: GAMMA_REJECTED
  10,548 / BETA_FAILED 5,518 / TRADED 282 / ALPHA_FAILED 8 / DEFERRED 1). Clean
  cutover; queues still accept legacy statuses for in-flight rows.
- **Phantom-default is live traffic (measured):** the gamma queue requires
  beta_decision NOT NULL, but beta_security_score is NULL on every BETA_PASSED
  row sampled (the `?? 0.5` defaults in synthesizeCommitteeSignals ARE the live
  path). "Renormalize over present scorers" kills this class per the locked decision.

**(2) Recipe schema delta vs the plan's assumption (recorded BEFORE patching):**
`src/recipes/{schema,compile,db}.ts` carry NO weights/threshold/beta/alpha fields
(plan line predates 37b — hypothesis check). **The host is the JSON blobs, not SQL
columns** (strategies cols = id,name,recipe_json,compiled_json,status,created_at,
updated_at,auto_start; measured). Deviation from the prompt's "must ADD the
columns": 40a adds a nested `plan` object to zod + compile (EvaluationPlan) +
hydrate defaulting (the 37A-2 recompile-fallback pattern) — zero ALTER on
recipes.db. Live recipes.db = 7 rows (3 enabled, 0 auto_start -> matcher dark);
all blobs lack `plan` -> hydrate must default them.

**(3) Watcher buy site vs no_strategy:** `MigrationEdgeWatcher.maybeBuy` (:432-527)
= the ONLY watcher executeBuy (:504). The `addDiscoveredToken` insert (:393) runs
BEFORE maybeBuy — mig_edge tokens ALREADY feed the committee path today (12,601
mig_edge-sourced rows in terminal statuses, measured). 40a keeps the insert, deletes
the buy: `no_strategy` stays an honest log (matches.length==0), the 38b/39f fixtures
keep their evaluateCandidate stubs, only the executeBuy assertions move.

**(4) Backtest coupling:** backtest.ts consumes CompiledRecipe + predicates.ts
already (37A-2 parity). It scores GATES + EXITS only — no conviction replay — so
plan weights/threshold have no replay consumer yet; replay-parity obligation for
them is 40b's sweep (recorded honestly; no second scorer is forked).

**Design (locked-decisions compliant, measured-enforced):**
- zod `plan` (all optional): {beta?: bool (default ON), alpha?: bool (default OFF =
  "alpha only if the recipe includes it"), weights?: {alpha, beta} (default
  0.45/0.55), buy_threshold?: number (default 0.72)}. compile.ts emits
  `EvaluationPlan` with defaults materialized; hydrateCompiled fills `plan` on
  pre-40a blobs. Defaults = EXACT current committee behavior (boot identity).
- Candidate carries its plan: PRAGMA-guarded additive `plan_json TEXT` on
  watched_tokens (the watchlist db — NOT recipes.db; the prompt's "recipes.db
cleanup" note applies to seeded recipe rows only). Watcher writes the FIRST passing
  match's plan at feed time; no-plan rows stay NULL and keep the committee_v1
  no-plan fallback (locked: "committee_v1 stays as the no-plan fallback until every
  path has one").
- Pipeline beta-first: entry status `PENDING_EVAL`; Beta queue = PENDING_EVAL(+legacy,
  +DEFERRED) minus plan-beta-OFF; Alpha queue = PENDING_EVAL(+legacy,+DEFERRED)
  minus plan-alpha-OFF; Gamma queue = (beta done OR plan-beta-off) AND (alpha done
  OR plan-alpha-off) AND beta_decision IN (PASS,DISSENT) when present AND status in
  the pending classes (BETA_FAILED stays terminal via that IN clause; ALPHA_FAILED
  is NO LONGER terminal — alpha FAIL is a score, not a gate; gamma sole arbiter).
- synthesizeCommitteeSignals consumes the plan: mint/freeze vetoes belong to the
  beta ingredient; organicity veto belongs to alpha; conviction weights renormalized
  over PRESENT components (no ?? 0.5 phantom); BUY threshold from plan (0.72
  default), DEFER floor = threshold * 2/3 (0.48 at default — identity); strategy_id
  = plan.strategy_id ?? COMMITTEE_STRATEGY_ID; size = plan.size_sol (conviction-scale
  param, same semantics 38b documented) ?? conviction.
- One plan-driven tick: ConfigReconciler's eval loop invokes one `runEval` seam
  (shipped beta+alpha order preserved inside it) instead of runBeta+runAlpha
  separately; gamma keeps its 30s interval (arbiter cadence, not a scorer tick).
- getDashboardMetrics pipeline block grows `pending_eval` (pending_alpha kept for
  legacy rows); TelegramDashboardFormatter line names both.

## NEXT-PROMPT — 40a (OPERATIVE — 39f CLOSED green 2026-12-22 + architect
review PASS 2026-12-22, that prompt stays above verbatim for the diff)

**Scope (from the plan's locked decision, 2026-12-09 "one entry door"):
Unify behind gamma.** `EvaluationPlan` in the compiler (fact gates, beta
toggle default-on, alpha ingredient on/off, conviction weights,
buy_threshold, size, exits); the plan-driven pipeline replaces the
`PENDING_ALPHA`-first state machine (`PENDING_EVAL`, beta-first, alpha
CONDITIONAL on the recipe, gamma sole arbiter with renormalized weights);
`mig_edge` watcher stops buying — feeds candidates; per-recipe
weights/threshold consumed. Recipe = policy, gamma = signature.

**Census-first bindings (non-negotiable — this phase's own lesson,
generalized):** enumerate EVERY authority before touching ANY. Specifically
re-measure at open, against HEAD, before drafting the patch: (1) the live
state-machine transitions (who sets/clears PENDING_ALPHA, PENDING_EVAL's
feasible home — MigrationEdgeWatcher fall-through path, RecipesEvaluator
gate order, AlphaNarrativeEvaluator tick, gamma evaluateBuy callers); (2)
the CURRENT shape of recipe rows (37b cut `rules` — weights/threshold do
NOT exist yet in schema/compile/db: 40a must ADD the columns + compiler
plumbing, or the "per-recipe weights consumed" clause has no host — check
`src/recipes/{schema,compile,db}.ts` against the plan's assumption and
record the delta in the opening record BEFORE patching); (3) the watcher's
buy site vs the `no_strategy` path (38b shipped buys-only-via-recipe —
confirm the candidate feed keeps that gate, not reintroduces the
fallback); (4) backtest's evaluator coupling (backtest + tape replay
MUST keep scoring identical policies — reuse the shipped `predicates.ts`
gate map, do not fork a second scorer). The plan line predates 37a-2/38a-
c/38b/39d — treat its file:line-era assumptions as hypotheses.

**Baseline at open (re-measure ALL four; mismatch = stale tree, stop and
report):** `bun test` **322 pass / 0 fail (1,134 expects, 37 files)**;
`bun run build` **1,719,167 B byte-exact**; operator plane exactly **4
rows** (DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS); journal
HALT-signature rows **0**. Live identities: desk PID **7** (`bun --watch
src/index.ts`, pidfile /tmp/ridsolbot.pid), tape PID 52 — box restarted
2026-12-19; re-verify pids at open. Boot posture: PAPER, watchers
[ds_boost, ds_profile, mig_edge], matcher DARK (live /desk
`matching.enabled:false` measured at this close; no RECIPES_ENABLED
plane row), reconciler 13 hot keys. `git log -1 -- src` must equal the
last-green sha this entry is pushed with (the close entry names it).
**Flags:** anti-vacuity = throwaway worktree at the 39f code sha with
node_modules + `.env` symlinked, FINAL test files, fixture `CREATED_KEYS`
derived from what the probe ACTUALLY writes (new 40a recipe columns mean
recipes.db cleanup too — a fixture that seeds recipes DELETES its recipe
rows and any journal rows the fired engine paths append); deploy-proof =
quartet marker timestamped AFTER the final src edit (full timestamps via
`find -printf '%TY-%Tm-%Td %TH:%TM:%TS'`); a live PAPER buy/defer through
the new pipeline is the phase's functional proof (dry-run default makes
this safe — NEVER /dev/restart from a fixture); plane restored to 4 rows
before commit; secrets never in diffs.
**Close:** STATUS.md in the same commit, plane re-measured, worktrees
pruned, secrets grepped, commit `phase-40a: ...`, push, stop.

## 40a close record (2026-12-23) — measured, this commit

**Shipped (all three prompt clauses):** (1) `EvaluationPlan` in the compiler
— zod `plan` block (beta default ON, alpha default OFF, weights 0.45/0.55,
buy_threshold 0.72, size_sol, exits ride the compiled exits), `compilePlan`
materializes defaults, `hydrateCompiled` recovers plans on pre-40a blobs
(recipe_json wins, corrupt blobs keyed to the row id), plan persists in
compiled_json (host = the blob, not a column — Deviation 40a (a)). (2)
plan-driven pipeline — entry `PENDING_EVAL` (the one watcher door INSERT),
beta-first ADMISSION (gamma selector gates on beta done-or-skipped AND alpha
done-or-skipped; beta-FAIL stays terminal via the IN clause), alpha
CONDITIONAL on the plan, `setCandidatePlan` freezes the first passing
match's plan at feed time, gamma sole arbiter with weights RENORMALIZED over
present scorers (the measured `?? 0.5` phantom class killed), per-ingredient
vetoes (mint/freeze gated by beta, organicity by alpha), threshold from the
plan with the 2/3 DEFER floor, strategy_id = plan ?? COMMITTEE anchor, size
= plan.size_sol ?? conviction. (3) `mig_edge` watcher stops buying — Path B
`executeBuy` deleted (the `tradeExecutionService` import is gone; only the
`"mig_edge candidate"` log remains); the watcher now feeds candidates +
freezes the plan; `no_strategy` stays an honest match-count-zero log; the
38b/39f evaluateCandidate stubs and pool-age forwarding survive untouched.

**Proofs:** bun test 355/0 (1,227 expects, 39 files); build 1,724,418 B (new
baseline); anti-vacuity fixture import-RED + behavioral probe 0/10 RED at
`d1899c0` → 10/10 GREEN phase tree (`/tmp/av40a` worktree, worktree-own
`.eliza`, pruned); deploy-proof quartet `03:15:51` causal, `boot_at_ms`
1797995751428 (03:15:51.428) ≥ newest src edit (03:15:51.2937, the
getCompleteTradeState PENDING_EVAL catch); functional proof = live PAPER
DEFER through the new pipeline (FeyC1kmxxz…, `DEFER (PA): bars 10 < 20`,
03:19:21) + post-door inserts traversing PENDING_EVAL → forensics →
gamma verdict; plane 4 rows (zero leaks), HALT rows 0 of 10,743, recipes.db
7 rows (roundtrip leak 0), probe residue cleaned (2 rows, verified 0); 0
secrets, 0 CRLF on 13 files. Deviations 40a (a)-(f) recorded above; open
threads carried (committee anchor not deleted — non-mig_edge sources still
plan-less; UI exposes no plan fields — 40b; tape strategy_id heterogeneity —
40b sweep PRAGMA-guard; live conviction distribution for 40b tuning).

**Cutover honesty (measured, not assumed):** the live desk (PID 7, `bun
--watch`) hot-reloaded the whole change set; the additive `plan_json`
migration ran on `.eliza/watchlist.db` under the running daemon (column
present, verified read-only at close); legacy terminal backlog (10,558
GAMMA_REJECTED / 5,532 BETA_FAILED / 282 TRADED) untouched (cutover by
INSERT, not UPDATE); boot registrations and 13 hot_keys unchanged; the
renormalization reason string appears in live arbiter passes.

## NEXT-PROMPT — 40b (OPERATIVE — 40a CLOSED green 2026-12-23 + architect
review PASS 2026-12-23, that prompt stays above verbatim for the diff.
REVIEW FINDINGS THE BUILDER MUST CONSUME: (a) census binding (1) is
PRE-VERIFIED: `src/tape/backtest.ts` + `backtest-worker.ts` carry ZERO
conviction/weights/threshold/alpha machinery (grep 0 hits at HEAD) — the
replay scorer is entirely greenfield, so the no-second-fork rule is the
phase's central risk: import or extract the shipped synthesize formula,
do NOT re-implement it. (b) The sweep's conviction-distribution anchor HAS
DRIFTED since the prompt's numbers: re-measured at review beta n=16,386
avg 0.2803, 810 rows ≥ 0.72 (≥0.72 count unchanged), narrative avg 0.1294
(was 0.1032) — re-measure again at open per the census rule. (c)
/swarm/status exposes NO pipeline object on the live desk (keys: ok,
process, matching, recipes_enabled, auto_start_count, dry_run) — the
pending_eval metric shipped in getCompleteTradeState + the tg formatter
but has no web surface; if 40b touches observability that gap is the
honest place. (d) The 40b anti-vacuity worktree inherits the 40a probe
file: its temp-db + stubbed-seam discipline is proven safe in the main
tree, but re-verify PROBE% journal rows == 0 after any run whose daemon
races — residue is journal-only and easy to miss.)

**Scope (plan table :1346, the 40a follow-through):** make the EvaluationPlan
tunable AND replay-auditable. (1) conviction-weight + buy-threshold param
sweep wired into backtest over the now-replayable path (25R/25S machinery) —
this is the first phase where plan weights/threshold gain a REPLAY consumer,
so the "no second scorer forked" rule binds: reuse `predicates.ts`, replay
MUST score identically to `synthesizeCommitteeSignals` (import it or
extract the pure formula; do NOT re-implement). (2) UI editor exposes the
plan — beta toggle, alpha toggle, weights, buy_threshold, size — as first-
class fields in the recipe editor at :3000 (measured at 40a close: index.html
has ZERO plan inputs; a :3000-authored recipe always compiles to
PLAN_DEFAULTS). web/ai.ts validate/suggest prompts must learn the plan block.
(3) retire `/swarm/*` vocabulary (open thread).

**Census-first bindings (re-measure against HEAD before patching):** (1) the
backtest scorer's current call shape + whether a pure conviction function is
extractable from `GammaConsensusEvaluator.synthesizeCommitteeSignals` (40a
shipped it reading `candidate.plan_json` + env PA getters — replay needs the
formula WITHOUT the env/desk stack, the predicates.ts log-callback pattern is
the precedent); (2) the tape corpus strategy_id heterogeneity (14/15 files
lack the column, both readers readonly, ALTER never heals — PRAGMA-guard
per file or scope attribution to 2026-12-09+, re-measured); (3) index.html's
current editor field arrays (the load/save plumbing 39f used for the 12
knob inputs is the reuse seam — do NOT add a parallel fetch path; the
deskFetch site-count pin moves from 45, re-derive it); (4) the live
conviction distribution measured at 40a open (beta avg 0.2802 n=10,832,
810 ≥ 0.72; alpha avg 0.1032) — sweep ranges MUST bracket the measured
spread, not schema [0,1], or every sweep point defers.

**Baseline at open (re-measure ALL four; mismatch = stale tree, stop and
report):** `bun test` **355 pass / 0 fail (1,227 expects, 39 files)**; `bun
run build` **1,724,418 B byte-exact**; operator plane exactly **4 rows**
(DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS); journal HALT rows
**0** (10,743 total); recipes.db **7 rows** (none committee_v1). Live
identities: desk PID **7** (`bun --watch src/index.ts`, pidfile
/tmp/ridsolbot.pid), tape PID 52 — re-verify pids at open. Boot posture
PAPER, matcher state per live /desk; `git log -1 -- src` must equal the sha
this entry is pushed with. **Flags:** anti-vacuity = throwaway worktree at
the **40a** code sha with node_modules + `.env` symlinked + worktree-own
`.eliza` (bind temp dbs — the 40a probe-leak thread); deploy-proof = quartet
marker timestamped AFTER the final src edit (full timestamps); a
UI-authored-plan round-trip (author at :3000 → compile → hydrate → gamma
consumes the authored weights, not defaults) is 40b's functional proof — a
live sweep run is optional; plane restored to 4 rows before commit; secrets
never in diffs. **Close:** STATUS.md in the same commit, plane re-measured,
worktrees pruned, secrets grepped, commit `phase-40b: ...`, push, stop.
## 40b opening record (census, 2026-12-23; measurements BEFORE patching)

Baselines re-measured at open, ALL TRUE: bun test 355/0 (1,227 expects, 39
files); build 1,724,418 B byte-exact; plane 4 rows; journal HALT rows 0
(10,757 rows — +14 live-desk drift since the review count, honest); recipes
.db 7 rows (none committee_v1, compiled blobs carry a plan key); desk PID 7
== pidfile, tape PID 52; DRY_RUN paper. Census corrections vs the prompt:
(a) CONFIRMED zero conviction machinery in backtest.ts/backtest-worker.ts
(grep 0 hits — the replay scorer was greenfield); (b) distribution anchors
re-measured: beta n=16,406 avg 0.2801, 810 rows >= 0.72 (stable), alpha_narr
ative_score avg 0.3578 (full population now — the review's 0.1294 measured a
different slice), gamma_last_conviction n=499 avg 0.4326 [0.203, 0.928], 91
rows >= 0.72 -> sweep range 0.30-0.90 brackets the ACTUAL synthesis spread;
strategy_id: tape decisions HAS the column on 15/16 files (12-09+, only
12-08 lacks it — the prompt's 14/15 was stale), migrations/market_ticks have
NO strategy_id anywhere (attribution comes from decisions only — PRAGMA-free
replay never touches those columns, no ALTER); replay corpus join (last 7
tapes): 3,774 clocks, 691 in-watchlist, 691 beta-scored -> the 82% with no
desk facts is the documented no_facts class, not a failure; gamma module:
only ONE src importer (index.ts evaluateGammaConsensus) — extraction blast
radius = tests + tape writers, all covered by re-export shim; /swarm/* auth:
NOT auth-exempt (only /ui/*, bare /ui, POST /setup/connection are) — the
rename had to preserve the gate; 4 pinned test files (16 occurrences) speak
/swarm/*; the UI's main panel ALREADY owns id/tab "desk" (Live Desk) — the
retired Swarm tab became **engine**, not desk (collision measured at patch
time).

## 40b close record (2026-12-23) — measured, this commit

**Shipped (all three prompt clauses + review finding (c)):** (1) ONE formula
home — `src/gamma/policy.ts` (293 lines) holds synthesizeCommitteeSignals +
resolvePlan + COMMITTEE_* + DEFER_FLOOR_RATIO + the NEW `PA_THRESHOLDS`
bundle (the 40a env-getter deps become an injected threshold bundle: replay
passes the declared env.ts defaults, the evaluator passes live getters;
fixture pins bundle == declared defaults byte-for-byte from env.ts source);
GammaConsensusEvaluator excised and RE-EXPORTS (same function object —
fixture pins `===`), so every pre-40b import site resolves unchanged. Replay
IMPORTS the home (no second fork — census-fence fixture greps definition
counts + the `alphaScore * alphaConf` tell-tale). backtest.ts: plan-
conditional arbiter (`arbitrate = runRecipe.plan != null`; the plan-less
ai.ts probe keeps pre-40b legacy scoring), `loadReplayFacts` (readonly,
WATCHLIST_DB_PATH seam, 400-mint chunks, gamma_last_pa_json snapshot parse),
`planWithOverrides` (pure; flat plan_* keys; 1/0 or bool; garbage leaves
fields alone; plan-less input passes through — never materializes {} which
would flip arbitrate on), ONLY BUY trades, arbiter counters ride the result
as `arbiter {buy,defer,prune,no_facts}` + progress line. Sweep wiring:
PLAN_OVERRIDE_KEYS (5) through the existing 25R/25S Cartesian machinery,
worker array-loop unchanged. (2) UI plan editor: Policy (Plan) section (beta
select, alpha select, w-alpha, w-beta, buy_threshold; blank emits NOTHING,
`delete currentRecipe.plan`), renderPlanEditor at all 5 editor-load sites,
backtest panel sweep inputs (bt-plan-w-alpha/beta/threshold, comma lists),
`renderPlanEditor` + plan build in `updateRecipeFromForm`; ai.ts system
prompt learned the plan block (fields + renormalized-conviction semantics +
the 2/3 floor) and validate_recipe returns `plan: compiled.plan`; size rode
40a (the schema has no size_sol — prompt clause predates the 40a cut, see
Deviation 40b (b)). (3) /swarm/* retired: five handlers named (one
definition each), canonical /desk/status + /desk/dryrun + /desk/match/{start
,stop,restart}, /swarm/* stays as compat aliases registered with THE SAME
handler objects (fixture pins both names + single definitions); UI speaks
engine/desk vocabulary (0 occurrences of the retired word, the word ban is
absolute — even the explanatory comment avoids it); index.ts banners now
say "Trading desk" (the 39a-riding vocabulary thread is CLOSED). Review
finding (c): `pending_eval` on the status body (readonly count of the 40a
entry door, null-on-failure) + the engine status line — the honest
observability gap closed; fixture pins body == store count.

**Proofs:** bun test 380/0 (1,353 expects, 40 files; delta +25 tests/+126
expects/+1 file == tests/plan-sweep-40b.test.ts standalone 25/126); build
1,734,431 B (new baseline; 40a's 1,724,418 + policy extraction + arbiter).
Anti-vacuity at the 40a code sha `cc46b46` (/tmp/av40b worktree, node_modules
+ tape symlinked, own .env, WATCHLIST_DB_PATH -> main store readonly):
fixture import-RED (0 pass / 1 error — module absent); behavioral probe
0/2 RED there (arbiter undefined; P2+P3 fail — at 40a threshold changed
NOTHING, both runs traded 131). Phase tree: fixture 25/0 (126) + probe 2/0
(11 expects, 131s) — P2+P3: threshold 0.99 -> buy 0 / n 0, threshold 0.2 ->
buy > 0 / n == arbiter.buy on identical 3,653-clock tape. Probe THROWAWAY
(lives /tmp, never committed; deleted from tests/ after each run). Live
worker sweep (paper, optional clause): 0.72 -> buy 0 defer 44 prune 42;
0.2 -> buy 16 n 16; beta:false -> buy 0 prune 58 (renormalization visible
in arbiter counts live); UI round-trip: POST /strategies with authored plan
(weights 0.6/0.4, threshold 0.3) -> GET returns the EXACT plan object (row
deleted after; 7 rows restored). Deploy-proof: newest .ts app.ts 16:55:15.358
<= live boot_at_ms 1798044915493 = 16:55:15.493 (bun --watch re-exec
carried the pending_eval edit; measured via /setup/summary); final
index.html edit 16:55:47.922 is served fresh from disk (html is not in the
boot module graph — served-UI grep pending_eval x2); the earlier
15:31/16:29/16:31 boot markers cover the bulk edits; full-timestamp rule
measured via find -printf.
Plane 4 rows before commit; HALT 0; PROBE% journal rows 1 == the documented
pre-40b desk row (id 18525, 2026-12-21, untouched); recipes 7 rows; 0
secrets; 0 CRLF; worktree pruned. Live desk: PID 48228 (bun --watch
src/index.ts, pidfile) — DEVIATION: PID identity changed from 7 today (the
shipped /dev/restart quartet exercise came up bare per its own degraded:true
self-report; restored to the documented --watch + swarm.log.1 posture by
hand, health + desk + served UI verified after restore).

**Deviations from plan — 40b:** (a) `/swarm/*` kept as COMPAT ALIASES, not
deleted: the 4 pinned fixtures (39d-1/39d-3/39d-4, 16 occurrences) assert
the auth contract AT that literal path; deleting the routes would have
meant editing 4 closed-phase fixtures — the shim (same handler object,
fixture-pinned parity) keeps those contracts honest without re-opening
them. The UI + banners no longer speak the retired word anywhere. (b) The
prompt's "size" plan field does not exist: `size_sol` is a TOP-LEVEL recipe
field (compiled 40a, editor input since 39f) — the schema's plan block is
{beta, alpha, weights, buy_threshold} only; nothing was invented. (c) The
sweep override keys are flat (`plan_w_alpha` etc.) because the 25R/25S
override shape is flat by precedent — nested plan objects would have forked
the override grammar; PLAN_OVERRIDE_KEYS is pinned to exactly the five.
(d) `arbitrate` is plan-conditional (see Shipped (1)) — the census showed
the ai.ts probe shape has NO authored policy; requiring desk facts for it
would silently zero every sample_tape run. A compiled recipe ALWAYS has a
plan, so live-authored strategies always replay arbitrated. (e) PA
thresholds arrive as an explicit `paT` bundle with env-live DEFAULTS as the
last positional arg (evaluator call sites unchanged in behavior); replay
passes PA_THRESHOLDS. The 40a "reads env getters" note is superseded.

**Open threads carried into 40c:** (1) /swarm/* alias removal is a real
cutover — needs a deprecation window + the 4 fixture renames in ONE commit
(owners: those tests' phase contracts); today they are behavior-identical
twins. (2) tape corpus: 82% of clocks have no watchlist facts (no_facts
class) — replay conviction coverage is ~18%; a backfill pass (re-score
tape mints offline through the SAME policy module) is the honest fix and
the natural 40c sweep-depth item. (3) `auto_start_count` + `pending_eval`
now both live on /desk/status — the header pill and engine panel still
render them from two fetches; one merged status render would tidy it (UI
cosmetic, no pin). (4) committee anchor `recipe:committee_v1` still not
deleted (40a thread; non-mig_edge sources still plan-less in practice). 40b
REVIEW CORRECTION to that census claim: "all 7 operator recipes carry
compiled plans" is FALSE at the blob level — json_extract(compiled_json,
'$.plan') + instr(compiled_json,'plan')==0 measured at HEAD: only 2/7
(test_holders_high, test_liq_range) carry a plan block; the other 5 hydrate
to a recovered/default plan at runtime (40a deviation (a)), which is a
different thing. And the COMMITTEE fallback is not boot-identity-only: live
non-mig_edge candidates insert with plan_json NULL -> resolvePlan ->
COMMITTEE_FALLBACK_PLAN on every ds_profile/ds_boost/birdeye row (the 40a
counts stand). Deletion needs BOTH: blob plans everywhere AND non-mig_edge
sources freezing plans, or attribution rows change meaning. (5) `web/app.ts` /strategies list
still open-codes better-sqlite3 instead of recipes/db helpers (~L271,
pre-existing thread). (6) PROJECT_SPEC.MD L18 tense fix still pending
(38b-era thread). (7) disk: data/tape ~32G+, prune window 14d — check df
before any 40c backfill sweep. (8) the live sweep ran with the OPERATOR
watchlist (691 scored mints / 7d); a fixture-grade sweep reproduction needs
a temp-db facts corpus, not the operator store (operator-db discipline).

## NEXT-PROMPT — 40c (CLOSED green 2026-12-24 — kept verbatim for the
architect review diff; the close record + deviations follow the body below)

**Scope candidates (from 40b open threads, ranked):** (1) tape-facts
backfill — replay conviction coverage is 18%; offline re-score pass through
`src/gamma/policy.ts` (the ONE home) writing replay facts the arbiter can
join, PRAGMA-guarded, temp-db tested; makes every sweep point meaningful on
full-corpus tape. (2) /swarm/* cutover: remove aliases + rename the 4 pinned
fixtures in one commit (deprecation note in /desk/status response body).
(3) committee_v1 anchor deletion now that all operator recipes carry compiled
plans. (4) UI: merged single status fetch (header pill + engine panel).
**Baseline at open (re-measure ALL four):** bun test **380 pass / 0 fail
(1,353 expects, 40 files)**; build **1,734,431 B byte-exact**; plane 4 rows
(DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS); HALT rows 0 (journal
~10,757, drift +14/interval is live-desk normal; measured 10,805 at the 40b
review); recipes.db 7 rows; PROBE check = 1 row on the SYMBOL column
(symbol='PROBE', id 18525, mint 6QSs…pump, 2026-12-21 — NEVER count 0);
40b REVIEW FIX: `mint_address like 'PROBE%'` counts 0 — the close and this
baseline both omitted the column qualifier; use the symbol-column query. Live identities: desk PID **48228** (`bun --watch src/index.ts`,
pidfile /tmp/ridsolbot.pid), tape PID 52, boot posture PAPER, matcher DARK,
/desk/status keys (ok, process, matching, recipes_enabled, auto_start_count,
pending_eval, dry_run); `git log -1 -- src` must equal the sha this entry is
pushed with. **Flags:** anti-vacuity worktree = 40b code sha, throwaway
probe in /tmp NEVER committed (40b precedent: P1/P2+P3 timeouts 300_000/
600_000 — the tape corpus runs >5s default); deploy-proof quartet with full
timestamps; plane restored before commit; secrets never in diffs.

**Shipped — 40c:** the ONE-home rule extended from the conviction formula to
the INGREDIENTS. `src/tape/replayFacts.ts` (deriveReplayFacts = beta ladder
+ shipped alpha + PA-null); `src/alpha/heuristic.ts` (37c scorer, verbatim
extraction + evaluator re-export); `src/services/priceAction/dexPairMetrics.ts`
(11a3 mapper, verbatim extraction + service re-export); backtest.ts
desk>derived>no_facts provenance + additive `derived` counter. The prompt's
"PRAGMA-guarded facts table" branch was NOT taken: recompute-on-read is zero
schema, zero storage (disk thread (7)), and the payload+tick are already in
hand at gate time — zero extra IO. Nothing was invented: every component is
the shipped desk function or its verbatim-transcribed ladder.

**Deviations from plan — 40c:** (a) beta is a VERBATIM TRANSCRIPTION of
BetaContractEvaluator's three branches, not an import — the verdict lives
inside a 172-line async network loop (fetch + war-room + watchlist writes)
with no pure seam; mid-phase refactoring of a desk hot-path evaluator is the
36a gamma-buyer class of risk. The transcription is pinned to the source
literals by a drift test (confidenceRatio 0.95 / rugcheckScore/2000 /
securityScore 0.0 / 0.60+0.40 / conf 1.0 / top10>25) — drift fails the
fixture. The proper seam (extract the ladder like 40b did for gamma) is an
open thread. (b) the 8C social-unknown mirror keys on payload
twitter/telegram/website fields + the .pump suffix, NOT on `!twitterQueried`
— replay cannot know whether a bearer was dark when the desk ran; the
queried-zero-quiet encoding is the honest alternative to crediting 0.50
dark-neutral chatter the tape cannot observe. botLikelihoodScore /
cashtagSpamRatio enter as the service's own neutral init (0.0/0.0), never
invented values. (c) the beta liquidity floor = declared MIN_LIQUIDITY_USD
default 10000 (operator .env measures the same value), hardcoded — pulling
the desk config stack into the tape process is what the 40b paT-bundle
pattern exists to avoid. (d) derived rows replay in PA-UNAVAILABLE mode
(pa=null): feeding the dex-mapped snapshot made EVERY derived clock
terminate in `HARD VETO (PA): no bars` (source=dex + bundle vetoNoBars=true /
birdeyeOhlcv=false = strict live posture) — measured 119/119 derived PRUNE
in the 6h window. The tape has no OHLCV bars source; tick->candle assembly
is its own phase (thread (1) into 40d). The B/S signal still enters via the
alpha buy-pressure term, so verdicts discriminate plans (proven: 0.2 -> 126
buys, 0.99 -> 0, toggles-off -> 0, w 1/0 -> 0). deriveReplayPA stays
exported and pinned for the follow-up. (e) the prompt's "PRAGMA-guarded
facts table the arbiter can join" branch was NOT taken — recompute-on-read
(payload + entry tick already in hand at gate time, zero extra IO, zero
schema, zero disk; thread (7) pressure-free). The join IS the in-memory
factsMap; the table would be cache, not truth.

**Open threads carried into 40d:** (1) PA bar-assembly — derive 5m/1m OHLCV
from market_ticks and feed the REAL bars path (or a documented decision to
keep derived rows gate-light); until then derived verdicts lack PA vetoes
and desk-facts rows keep their frozen gamma_last_pa_json advantage. (2)
beta pure seam: extract the ladder from BetaContractEvaluator into an
importable pure module (40b pattern), replace the transcription, delete the
drift pin. (3) desk-process dynamic import: ai.ts sample_tape caches
backtest.ts after first call — replay behavior changes need a desk re-exec
to take effect in-process (worker spawn always runs current); consider an
explicit reload or a restart badge. (4) /swarm/* alias removal (unchanged
from 40b threads: one commit + 4 fixture renames + deprecation note).
(5) committee_v1 anchor deletion — STILL blocked per the 40b review
correction (blob plans 2/7 + non-mig_edge sources resolve COMMITTEE fallback
at runtime). (6) UI: merged single status fetch (header pill + engine panel
cosmetic). (7) disk 25G free, prune window 14d — recompute-on-read keeps
backfill storage-free, but sweeps still IO the corpus: re-check df before
long-window sweeps. (8) the 40c end-to-end test binds
WATCHLIST_DB_PATH to a MISSING path for determinism — a temp-db desk-facts
corpus fixture (rows that DO exist) would also pin the desk>derived
precedence end-to-end; the precedence is source-pinned meanwhile (factsMap
lookup first, fallback only on undefined).

## NEXT-PROMPT — 40d (CLOSED green 2026-12-24 — kept verbatim for the
architect review diff; option (b) shipped, decision record + measurements
in the 40d close record and in src/tape/replayFacts.ts. Original body
below.)

**Scope candidates (from 40c open threads, ranked):** (1) PA bar-assembly —
options: (a) aggregate market_ticks into bars offline in replayFacts and run
the SHIPPED `metricsFromBars` (import from its pure home if one exists; if
not, extraction with re-export per the 40c pattern, NOT a fork) so derived
rows get real EMA/peak/VWAP gates; or (b) the documented decision to keep
derived rows gate-light + a coverage audit line (derived verdicts marked
with their weaker input set in the audit object). Decide with measurements:
re-score the 6h window BOTH ways and compare verdict drift (buy/defer/prune
splits) before picking. (2) beta pure seam (thread 2): extract the three
ladder branches out of BetaContractEvaluator.ts (the network loop keeps
fetch/report assembly; the verdict becomes an imported pure function),
replace the transcription in replayFacts, retarget the drift pin to an
equality pin. Touches a desk hot-path evaluator: boot smoke + deploy-proof
MANDATORY. (3) /swarm/* cutover (one commit: remove aliases, rename the 4
pinned fixtures, deprecation note in /desk/status body). (4) UI merged
status fetch (cosmetic; bundle-size note: index.html edits need the
served==disk proof, not the boot quartet).
**Baseline at open (re-measure ALL):** `bun test` **401 pass / 0 fail (1,426
expects, 41 files)**; `bun run build` **1,738,541 B byte-exact**; plane 4
rows (DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS); HALT rows 0;
journal ~10,818 (drift +/interval is live-desk normal); recipes.db 7 rows;
PROBE check = 1 row on the SYMBOL column (symbol='PROBE' — NEVER the mint
prefix, NEVER count 0); deskFetch pin 45. Live identities: desk PID **48228**
(`bun --watch src/index.ts`, pidfile /tmp/ridsolbot.pid — re-verify PID ==
pidfile at open, it has changed once), tape PID 52, boot posture PAPER,
matcher DARK, hot_keys 13, boot_at_ms marker on /setup/summary;
`git log -1 -- src` must equal **this entry's pushed sha**.
**Flags:** anti-vacuity worktree = the 40c CODE sha; replayFacts probe runs
must use worktree-own `.eliza/` copies made with `sqlite3 .backup` (naive cp
drops WAL content -> phantom 'recipe not found'); throwaway probes in /tmp
NEVER committed; tape-corpus runs need generous timeouts (300_000+);
operator store READONLY only (the RW-open census lesson: any import that
constructs WatchlistService in the tape process is a finding); deploy-proof
quartet with full timestamps for boot-graph touches, served==disk for
html-only; plane restored before commit; secrets never in diffs.

## 40d opening record (census + decision measurement, 2026-12-24;
measurements BEFORE patching, all READONLY)

Baselines re-measured at open, ALL TRUE: bun test 401/0 (1,426, 41); build
1,738,541 B byte-exact; plane 4 rows (config_settings — the table lives in
watchlist.db, settings.db holds only 3 legacy rows; first census step found
the baseline's "plane 4" claim true via the right table); journal 10,861
HALT 0 PROBE-on-symbol 1; recipes 7; desk PID 48228 == pidfile, tape PID 52,
PAPER/DARK, boot_at_ms 1798070291053; disk 20G free / 96%. Census vs the
prompt: (a) metricsFromBars confirmed homeless (PriceActionService:540,
module-level RW watchlist import at :5) and carries exactly ONE env read
(getPaVwapDeferRatio) — an extraction would need the paT-bundle treatment
too; candleFeatures.ts is pure/zero-import (deadTrim/lastBarFeatures/ema
importable clean). (b) Tick density: cadence median 20.6s; 147/157 post-gate
windows carry 61+ ticks; 148/157 reach >= 21 distinct 1m buckets — BUT ONLY
POST-ENTRY (getTicksForMint returns ticks strictly after entry; migrations
pair_address is NULL for every 6h clock — findClosestPumpswapPair heals, 75
clocks have no pumpswap pair at all, 10 have no entry). (c) THE DECISIVE
MEASUREMENT — honest window only (bars must end at the entry moment): the
pre-entry span is exactly the entry delay (5m), yielding 0/156 clocks with
>= 21 bars (107 <= 5, 49 <= 10) and ALL 156 firing min-bars DEFER first;
no real EMA/peak/VWAP gate ever reached. Lookahead arm (post-entry bars):
0 BUY / 33 DEFER / 124 PRUNE; status quo (pa=null): 2 BUY / 155 PRUNE.
(d) Desk-facts pa snapshots classify bars(birdeye/gmgn) vs snapshot(dex) vs
none(null) — the audit dimension exists in data already. Decision per the
prompt's measured rule: SHIP OPTION (b). deskFetch pin re-measured 46
(the 45 in the 40d baseline was stale; pin corrected in the close entry).

## 40d close record (2026-12-24) — measured, this commit

**Shipped:** (1) `classifyPaMode` in src/tape/backtest.ts — the ONE home
(source-pinned sole `export function` in src; takes pa, returns
"bars"|"snapshot"|"none" via policy.ts's SHIPPED isBarsSource, so audit
class can never drift from the gate predicate; unknown/null source -> "none"
= gate-equivalent to PA-unavailable, pinned). (2) `arbiter.pa_modes
{bars,snapshot,none}` additive on ALL THREE return shapes + verbose
`pa_coverage ... (verdicts=N)` line; classification happens in the ARBITER
loop after facts resolve (desk OR derived), never in the facts producer
(fixture pins replayFacts.ts contains no classifyPaMode use, no pa_mode key
in deriveReplayFacts output). (3) The 40D DECISION RECORD lives in
replayFacts.ts: the a-vs-b numbers, the lookahead rejection, the live-
behavior rationale (fresh pairs genuinely lack bars at clock+5m; live
survives via DEFER->retry that single-shot replay cannot model), and the
re-open condition (entry delay > ~21 bar-periods — sweepable today — or
multi-pass replay). NO bar aggregator shipped (option (a) rejected by
measurement; metricsFromBars stays unextracted — 726 B of bundle delta is
the audit alone).

**Proofs:** bun test 410/0 (1,458, 42; delta +9 tests/+32 expects/+1 file
== pa-coverage-40d standalone 9/28 + the +4 net from the ONE edited 40c
contract — 1 toEqual replaced by 5 field expects); build 1,739,267 B NEW
BASELINE (+726 B). Anti-vacuity (/tmp/av40d at 52a09cf, symlinks + own
.env + .eliza via .backup): fixture import-RED (0 pass/1 fail/1 error,
classifyPaMode absent); throwaway probe pre-fix 0/2 RED (arbiter object
carries NO pa_modes: {buy:27,defer:0,prune:0,no_facts:0,derived:27}) vs
phase tree 4/0 GREEN (shape + conservation + derived-only all-none). Probe
lives /tmp only; worktree pruned at close. Functional proof LIVE (operator
tape + store, worker spawn = current code): test_holders_high 6h
plan_buy_threshold=0.2 -> buy=135 defer=6 prune=17 no_facts=0 derived=134,
`pa_coverage bars=13 snapshot=3 none=142 (verdicts=158)` conservation EXACT;
the split proves the audit discriminates across provenance (16 desk rows
classified bars/snapshot; all 134 derived rows none). Deploy-proof: touched
src is NOT boot-graph — re-verified this phase: ZERO static imports of
tape/backtest or tape/replayFacts outside src/tape/ (every grep hit outside
is a comment); the only in-desk edge is ai.ts:185 dynamic import (fresh at
call) + worker spawn (always current). Desk post-edit: PID 48228==pidfile,
fd1->swarm.log.1, /health ok, /desk/status PAPER+DARK unchanged.
Operator dbs: plane 4, journal 10,865 (drift +4, zero leak events from the
readonly worker/fixture runs), HALT 0, PROBE-on-symbol 1, recipes 7. 0
secrets; 0 CRLF; 4 files (2 src + 1 edited test + 1 new test).

**Deviations from plan — 40d:** (a) option (b) shipped, NOT (a) — the
prompt's "decide with measurements: re-score the 6h window BOTH ways"
clause was executed literally and the measurement chose (b); the (a)
implementer's hidden trap (pre-entry bars never reach min-bars for fresh
pairs) was invisible until measured. (b) the coverage audit landed in the
ARBITER as a pa_modes partition (conservation-auditable, producer-honest)
rather than "derived verdicts marked in the audit object" as the prompt
phrased it — strictly stronger: desk rows can be PA-blind too (pa=null
desk rows classify none), so provenance is the wrong axis for THIS audit;
desk>derived coverage already lives in `derived`. (c) one closed-phase
fixture line edited (the 40c full-shape toEqual): additive audit fields
evolve that pin; it was narrowed to its own 40c fields and the full-shape
pin moved into the 40d fixture — precedent: 40a's edited watcher contracts.

**Open threads carried into 40e:** (1) beta pure seam (from 40c thread 2,
unclaimed): extract BetaContractEvaluator's three ladder branches into an
importable pure module (40b pattern), replace the replayFacts transcription,
retarget the drift pin to an equality pin — touches a desk hot-path
evaluator: boot smoke + deploy-proof MANDATORY. (2) /swarm/* alias removal
(one commit + 4 fixture renames + deprecation note — unchanged since 40b).
(3) committee_v1 anchor deletion — still blocked (40b review: blob plans
2/7 + non-mig_edge COMMITTEE fallback at runtime). (4) UI merged status
fetch (cosmetic; served==disk proof, deskFetch pin is the await-prefixed 45 — 40d REVIEW correction; merged fetch will move it, re-derive). (5) desk-process
dynamic-import staleness (ai.ts caches backtest.ts; worker always current) —
consider reload or restart badge. (6) disk 20G/96%, ~1.4G/day tape — prune
window 14d; re-measure df before long sweeps. (7) entry_delay_sec sweep
beyond ~105m would make bar-assembly (option a) worth re-opening per the
40d decision record; nobody should ship it before such a sweep exists.
(8) if replay ever grows a multi-pass DEFER->retry loop, the 40d rejection
of (a) must be re-measured (the retry loop is exactly what makes live bar
gates reachable for fresh pairs).

## NEXT-PROMPT — 40e (OPERATIVE — 40d CLOSED green 2026-12-24 + architect
review PASS 2026-12-25. Review findings to consume at open: (i) the deskFetch
pin is the AWAIT-prefixed count = **45** (the 40d close's '46' conflated the
raw grep that counts the function declaration; re-derive with
`grep -c "await deskFetch("` when UI work moves the number); (ii) ANY phase
touching index.html MUST parse-check the inline script after editing —
extract the <script> block and `node --check` it — the 12-day dead-UI
incident (unescaped apostrophe, landed 39d-4, fixed at this review) proved a
green suite coexists with a dead UI and the grep-pin cannot catch syntax;
(iii) last-green CODE sha is the 40d REVIEW commit itself (one-char html fix
shipped there; suite+build re-verified on top). Drafted at the 40d close,
corrected at the review.)

**Scope candidates (from 40d open threads, ranked):** (1) BETA PURE SEAM
(40c thread 2, queued by the 40c review as "40d-2"): extract the three
ladder branches out of BetaContractEvaluator.ts into an importable pure
module (the 40b policy.ts pattern: verdict math out, network loop stays),
replace the VERBATIM TRANSCRIPTION in src/tape/replayFacts.ts with an
import, retarget the BETA_LADDER drift pin to an equality pin, delete the
transcription. Touches a desk hot-path evaluator: boot smoke + deploy-proof
MANDATORY (this is the first 40x phase whose edits ARE boot-graph — the
quartet + full-timestamp rule applies, unlike 40c/40d). (2) /swarm/* cutover
(one commit: remove aliases, rename the 4 pinned fixtures 39d-1/39d-3/39d-4
+ strategy-attribution, deprecation note in /desk/status body). (3) UI merged
status fetch (cosmetic; served==disk proof; deskFetch pin is the await-prefixed
45, review-corrected — and add the inline-script parse-check to the change
proof; the merge will REDUCE the count, re-derive it).
(4) backtest.ts dynamic-import staleness in the desk process (worker always
current; consider explicit reload or a restart badge).
**Baseline at open (re-measure ALL):** `bun test` **413 pass / 0 fail (1,464
expects, 43 files)** — the 40d-review FIX session added `tests/ui-script-parse.test.ts`
(3 tests / 6 expects; suite delta 410/1,458/42 -> 413/1,464/43 EXACT); `bun run
build` **1,739,267 B byte-exact** (UNCHANGED — tests are not boot-graph);
**new required proof: the UI parse-guard must be green in the suite** (see
tests/ui-script-parse.test.ts, added at the 40d-review FIX session 2026-12-26
on operator request: the 12-day dead-UI incident had NO test coverage — this
fixture makes a syntax-broken index.html RED at test time: it node-checks
every inline <script> block, pins the desk's escaped-apostrophe fix, and
forbids absolute localhost URLs in the page); plane 4
rows (DRY_RUN_MODE, LLM_BASE_URL, LLM_MODEL, SLIPPAGE_BPS — table
config_settings in watchlist.db); HALT rows 0; journal ~10,865 (drift
+/interval is live-desk normal; 10,874 measured at the 40d review); recipes.db 7 rows; PROBE check = 1 row on
the SYMBOL column (NEVER the mint prefix); deskFetch pin **45** (`await deskFetch(` — 40d REVIEW correction: the close's 46 was the RAW grep incl. the function declaration; the pinned fixture counts await-prefixed sites and is green at 45).
Live identities: desk PID **48228** (`bun --watch src/index.ts`, pidfile
/tmp/ridsolbot.pid — re-verify PID == pidfile, it has changed once before),
tape PID 52, boot posture PAPER, matcher DARK, hot_keys 13, boot_at_ms
marker on /setup/summary; `git log -1 -- src` must equal **this entry's
pushed sha**. **Flags:** anti-vacuity worktree = the 40d CODE sha;
worktree-own `.eliza/` via `sqlite3 .backup` (WAL lesson); throwaway probes
/tmp only; generous timeouts for tape-corpus runs (300_000+); operator store
READONLY only; boot-graph deploy-proof quartet with full timestamps for the
BetaContractEvaluator edit (boot-graph THIS time), served==disk for html
PLUS the inline-script `node --check` parse-proof (40d review finding (ii));
plane restored before commit; secrets never in diffs. **If (1) ships:** the
beta confidence/security-score literals must stay byte-identical through
the extraction — prove it the way 40c proved the alpha extraction
(whitespace-normalized function compare at the review), and keep the
end-to-end replay verdict distribution stable (same 6h window buy/defer/
prune counts before vs after the seam — replayFacts must return the same
triples it returns today).

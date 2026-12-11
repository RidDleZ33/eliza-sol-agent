import { watchlistService } from "../WatchlistService.ts";
import { configService } from "../ConfigService.ts";
import { logger } from "../LoggerService.ts";
import { getSetting } from "../SettingsService.ts";
import { IngestionWatcher } from "./IngestionWatcher.ts";
// 39d-1: isDryRun() dropped — the buy-path mode check reads the persisted
// DRY_RUN_MODE cache (single source), like every other consumer.
// 39d-3: `getGmgnApiKey` left this import list — the GMGN key is now
// resolved per poll via configService.effectiveSecret("GMGN_API_KEY").
import { getIngestionInterval } from "../../utils/env.ts";
import { tradeExecutionService } from "../TradeExecutionService.ts";
import { recipesEvaluator, type CandidateFacts } from "../RecipesEvaluator.ts";

const SOURCE = "mig_edge";
const ENDPOINT = "https://openapi.gmgn.ai/v1/trenches";
const COOLDOWN_MS = 5 * 60 * 1000;
const DEFAULT_REBUY_COOLDOWN_SEC = 1800;
// 38B: the fallback's `tradeSize = 0.75` const died with the fall-through
// (locked decision "fallback death" — see maybeBuy). MIN_LIQUIDITY/
// MAX_LIQUIDITY/MIN_HOLDERS SURVIVE: measured readers are the LEGACY
// watchlist-insert filters in poll() + recheckPending(), not the buy path.
// Removing them means removing the legacy insert filter, which gates what
// feeds the watchlist (-> committee path) while matcher is OFF (the live
// state). 40a deletes them when the watcher becomes a plan-driven candidate
// emitter. Their numbers are mirrored in the mig-edge-v1 seed so the enabled
// recipe path reproduces the old filter when recipes are turned on.
const MIN_LIQUIDITY = 25000;
const MAX_LIQUIDITY = 100000;
const MIN_HOLDERS = 500;

// Phase 18A/24G: Majority-migration edge.
// Legacy filter (insert-side only since 38b): top 10 and creator status
// present, liquidity $25k-$100k, 500+ holders.
// Inserted into watchlist; buys ONLY through a matching enabled recipe
// (38b: no strategy, no buy — the 30a hardcoded fall-through is dead).

interface PendingItem {
  mint: string;
  symbol: string;
  // Migration event clock (ms). 37A-3: this IS the pool clock — see
  // poolCreatedAtMsFromItem's replacement note below.
  completeTimestamp: number;
  top10Rate?: number;
  creatorStatus?: string;
  liquidity?: number;
  holderCount?: number;
}

// 37A-3 (replaces 37A-2's poolCreatedAtMsFromItem, deleted): the live pool
// fact is pool_created_at_ms := completeMs (item.complete_timestamp * 1000).
// complete_timestamp is the MIGRATION event clock, and tape's own convention
// is pair_created_at_ms = complete_ts * 1000 — measured identical (n=400:
// median gap 0.0s, 100% within 60s), so live == replay parity holds by
// construction. Do NOT use the payload's created_timestamp: it is the TOKEN
// clock, not the pool clock (n=900: token-vs-pool median gap 6.4min, p90
// 31.6h, 27% > 1h). The 37A-2 sec/ms unit heuristic is gone — the payload
// sends seconds and completeMs already scales it correctly. Do NOT map
// nuke_ratio/vol_1h here: the trenches payload carries neither (measured
// 0/660 nuke, no 1h volume window — 37a-1 census).

export class MigrationEdgeWatcher implements IngestionWatcher {
  public name = "migration_edge";
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private backoffMs = 1000;
  private maxBackoffMs = 60000;
  // Items seen early; re-check next poll once the 5-min cool-off passes.
  private pending: Map<string, PendingItem> = new Map();

  start() {
    logger.info("INGESTION", this.name, "Starting");
    this.poll();
    this.scheduleNext();
  }

  private scheduleNext() {
    if (this.intervalId) clearInterval(this.intervalId);
    // 39d-2 (carries 39b-6): cadence unified on the config plane — this
    // reschedules per cycle, so the cached value is HOT here (was the
    // boot-cold env snapshot; /set moved only the other half of watchers).
    const intervalMs = configService.getNumberSafe("INGESTION_INTERVAL_MS", getIngestionInterval());
    logger.debug("INGESTION", this.name, "Next poll scheduled", { intervalMs });
    this.intervalId = setInterval(() => this.poll(), intervalMs);
  }

  /** 39d-3: reconciler cadence-push seam — re-arms the poll timer at the
   * CURRENT cached INGESTION_INTERVAL_MS without firing an extra immediate
   * poll (the change event, not a fetch, is the reason to reschedule). */
  restart(): void {
    this.scheduleNext();
  }

  stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    logger.info("INGESTION", this.name, "Stopped");
  }

  private async poll() {
    try {
      logger.debug("INGESTION", this.name, "Polling");

      // Re-check items that were too early last poll.
      await this.recheckPending();

      // 39d-3: per-poll effective read (plane wins once the wizard owns
      // it, env bootstrap fallback) — a wizard key save works on the next
      // poll instead of the next launch.
      const gmgnApiKey = configService.effectiveSecret("GMGN_API_KEY") || undefined;
      if (!gmgnApiKey) {
        logger.warn("INGESTION", this.name, "GMGN key missing, skipping poll");
        return;
      }

      const timestampSecs = Math.floor(Date.now() / 1000);
      const clientId = `${Math.random().toString(36).slice(2, 14)}-${Math.random().toString(36).slice(2, 10)}`;

      const url = new URL(ENDPOINT);
      url.searchParams.set("timestamp", String(timestampSecs));
      url.searchParams.set("client_id", clientId);
      url.searchParams.set("chain", "sol");

      const body = {
        version: "v2",
        completed: {
          filters: ["offchain", "onchain"],
          launchpad_platform_v2: true,
          launchpad_platform: ["Pump.fun"],
          quote_address_type: [4, 5, 3, 1, 13, 0],
          limit: 50,
        },
      };

      const resp = await fetch(url.toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-APIKEY": gmgnApiKey,
        },
        body: JSON.stringify(body),
      });

      if (resp.status === 429) {
        logger.warn("INGESTION", this.name, "Rate limited, backing off");
        this.backoffMs = Math.min(this.backoffMs * 2, this.maxBackoffMs);
        return;
      }

      if (!resp.ok) {
        let snippet = "";
        try {
          const text = await resp.text();
          snippet = text.slice(0, 200).replace(/\n/g, " ").trim();
        } catch {
          // ignore
        }
        logger.error("INGESTION", this.name, "Trenches call failed", { status: resp.status, body: snippet });
        this.backoffMs = Math.min(this.backoffMs * 2, this.maxBackoffMs);
        return;
      }

      let json: any;
      try {
        json = await resp.json();
      } catch (e: any) {
        logger.error("INGESTION", this.name, "Parse failed", { error: e.message });
        return;
      }

      const list = json?.data?.completed;
      if (!Array.isArray(list)) {
        logger.error("INGESTION", this.name, "No completed array", { keys: json ? Object.keys(json) : null });
        return;
      }

      logger.info("INGESTION", this.name, "Poll complete", { candidates: list.length });

      const now = Date.now();
      let inserted = 0;

      for (const item of list) {
        const mint = item?.address;
        if (!mint) continue;

        if (typeof item.complete_timestamp !== "number") {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "no_complete_ts" });
          continue;
        }

        const completeMs = item.complete_timestamp * 1000;
        const elapsed = now - completeMs;
        const symbol = item.symbol || mint.slice(0, 6);

        // PHASE 31A: On recipe path, emit immediately with source clock.
        // The recipe's entry_delay_sec (enforced in RecipesEvaluator) replaces
        // the hardcoded watcher cool-off. Legacy path keeps the old behavior.
        if (elapsed < COOLDOWN_MS) {
          const recipePath = recipesEvaluator.isMatching() && recipesEvaluator.getEnabledCount() > 0;
          if (!recipePath) {
            // Legacy path: still wait for cool-off
            let liq = typeof item.liquidity === "number" ? item.liquidity : parseFloat(item.liquidity);
            if (isNaN(liq)) liq = undefined;
            this.pending.set(mint, {
              mint,
              symbol,
              completeTimestamp: completeMs,
              top10Rate: typeof item.top_10_holder_rate === "number" ? item.top_10_holder_rate : undefined,
              creatorStatus: item.creator_token_status,
              liquidity: liq,
              holderCount: typeof item.holder_count === "number" ? item.holder_count : undefined,
            });
            logger.info("INGESTION", this.name, "skip", { mint, reason: "cooloff", elapsedSec: Math.floor(elapsed / 1000) });
            continue;
          }
          // Recipe path: fall through, emit immediately with source_clock_ms
        }

        // PHASE 30B: When recipes are matching, bypass hardcoded liq/holders/top10/creator
        // skips — the recipe gates are the only filter. Build facts from whatever fields
        // are present; missing fields become undefined. Old path remains when recipes are off.
        let facts: any | undefined;
        if (recipesEvaluator.isMatching() && recipesEvaluator.getEnabledCount() > 0) {
          // Recipe path: no hardcoded skips, build best-effort facts
          const liq = typeof item.liquidity === "number" ? item.liquidity : parseFloat(item.liquidity);
          facts = {
            mint,
            symbol,
            source: SOURCE,
            liq_usd: isNaN(liq) ? undefined : liq,
            holders: typeof item.holder_count === "number" ? item.holder_count : undefined,
            top10_rate: typeof item.top_10_holder_rate === "number" ? item.top_10_holder_rate : undefined,
            creator_status: item.creator_token_status,
            source_clock_ms: completeMs,
            // 37A-3 WIRE-LIVE gate input (poll path): migration clock ==
            // pool clock == tape pair_created_at_ms (parity by construction).
            pool_created_at_ms: completeMs,
          };
          // Log which facts are present for traceability
          const present: string[] = [];
          if (facts.liq_usd !== undefined) present.push("liq");
          if (facts.holders !== undefined) present.push("holders");
          if (facts.top10_rate !== undefined) present.push("top10");
          if (facts.creator_status !== undefined) present.push("creator");
          logger.info("INGESTION", this.name, "recipe_eval", { mint, facts_present: present.join(",") });
        } else {
          // Legacy path: keep all hardcoded skips
          if (typeof item.top_10_holder_rate !== "number") {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "no_top10" });
            continue;
          }
          if (!item.creator_token_status) {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "no_creator" });
            continue;
          }
          const liq = typeof item.liquidity === "number" ? item.liquidity : parseFloat(item.liquidity);
          if (isNaN(liq)) {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "no_liq" });
            continue;
          }
          if (liq < MIN_LIQUIDITY) {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "thin_liq", liq });
            continue;
          }
          if (liq >= MAX_LIQUIDITY) {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "fat_liq", liq });
            continue;
          }
          if (typeof item.holder_count !== "number") {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "low_holders" });
            continue;
          }
          if (item.holder_count < MIN_HOLDERS) {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "low_holders", count: item.holder_count });
            continue;
          }
          facts = {
            mint,
            symbol,
            source: SOURCE,
            liq_usd: liq,
            holders: item.holder_count,
            top10_rate: item.top_10_holder_rate,
            creator_status: item.creator_token_status,
          };
        }

        if (facts) {
          const ok = await watchlistService.addDiscoveredToken(mint, symbol, 0, SOURCE);
          if (ok) {
            inserted++;
            logger.info("INGESTION", this.name, "insert", { mint, symbol, liq: facts.liq_usd, top10: facts.top10_rate });
          }
          // PHASE 30BN: On recipe path, evaluate regardless of whether already tracked.
          // Legacy path still only buys on fresh insert.
          const recipePath = recipesEvaluator.isMatching() && recipesEvaluator.getEnabledCount() > 0;
          if (recipePath || ok) {
            this.maybeBuy(mint, symbol, facts);
          }
        }
      }

      this.backoffMs = 1000;
      logger.info("INGESTION", this.name, "Poll done", { inserted });
    } catch (e: any) {
      logger.error("INGESTION", this.name, "Error polling", { error: e.message });
      this.backoffMs = Math.min(this.backoffMs * 2, this.maxBackoffMs);
    }
  }

  private async recheckPending() {
    const now = Date.now();
    const toDrop: string[] = [];

    for (const [mint, item] of this.pending.entries()) {
      if (now - item.completeTimestamp < COOLDOWN_MS) continue;

      let facts: any | undefined;

      if (recipesEvaluator.isMatching() && recipesEvaluator.getEnabledCount() > 0) {
        // PHASE 30B: Recipe path — no hardcoded skips, build best-effort facts
        facts = {
          mint,
          symbol: item.symbol,
          source: SOURCE,
          liq_usd: item.liquidity,
          holders: item.holderCount,
          top10_rate: item.top10Rate,
          creator_status: item.creatorStatus,
          // 37A-3 WIRE-LIVE gate input (recheckPending path): the pending
          // item's migration clock doubles as the pool clock.
          pool_created_at_ms: item.completeTimestamp,
          // 37A-3 (fixture-found): poll path carries the source clock but
          // recheck omitted it — entry_delay was inert on this path.
          source_clock_ms: item.completeTimestamp,
        };
        const present: string[] = [];
        if (facts.liq_usd !== undefined) present.push("liq");
        if (facts.holders !== undefined) present.push("holders");
        if (facts.top10_rate !== undefined) present.push("top10");
        if (facts.creator_status !== undefined) present.push("creator");
        logger.info("INGESTION", this.name, "recipe_eval", { mint, facts_present: present.join(",") });
      } else {
        // Legacy path: keep all hardcoded skips
        if (item.top10Rate === undefined) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "no_top10" });
          toDrop.push(mint);
          continue;
        }
        if (!item.creatorStatus) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "no_creator" });
          toDrop.push(mint);
          continue;
        }
        if (item.liquidity === undefined) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "no_liq" });
          toDrop.push(mint);
          continue;
        }
        if (item.liquidity < MIN_LIQUIDITY) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "thin_liq", liq: item.liquidity });
          toDrop.push(mint);
          continue;
        }
        if (item.liquidity >= MAX_LIQUIDITY) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "fat_liq", liq: item.liquidity });
          toDrop.push(mint);
          continue;
        }
        if (item.holderCount === undefined) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "low_holders" });
          toDrop.push(mint);
          continue;
        }
        if (item.holderCount < MIN_HOLDERS) {
          logger.info("INGESTION", this.name, "skip", { mint, reason: "low_holders", count: item.holderCount });
          toDrop.push(mint);
          continue;
        }

        facts = {
          mint,
          symbol: item.symbol,
          source: SOURCE,
          liq_usd: item.liquidity,
          holders: item.holderCount,
          top10_rate: item.top10Rate,
          creator_status: item.creatorStatus,
        };
      }

      if (facts) {
        const ok = await watchlistService.addDiscoveredToken(mint, item.symbol, 0, SOURCE);
        if (ok) {
          logger.info("INGESTION", this.name, "insert", { mint, symbol: item.symbol, liq: facts.liq_usd, top10: facts.top10_rate });
        }
        // PHASE 30BN: On recipe path, evaluate regardless of whether already tracked.
        // Legacy path still only buys on fresh insert.
        const recipePath = recipesEvaluator.isMatching() && recipesEvaluator.getEnabledCount() > 0;
        if (recipePath || ok) {
          this.maybeBuy(mint, item.symbol, facts);
        }
      }
      toDrop.push(mint);
    }

    for (const mint of toDrop) {
      this.pending.delete(mint);
    }
  }

  private async maybeBuy(mint: string, symbol: string, facts?: any) {
    logger.info("INGESTION", this.name, "mig_edge buy", { mint, symbol });

    // PHASE 32E: recipe path rebuy gates
    const recipePath = recipesEvaluator.isMatching() && recipesEvaluator.getEnabledCount() > 0;
    if (recipePath) {
      // Gate 1: open position
      // 39d-1: mode comes from the persisted cache (single source), so the
      // duplicate-position check matches what execution actually does.
      if (await watchlistService.hasPosition(mint, configService.getBoolean("DRY_RUN_MODE"))) {
        logger.info("INGESTION", this.name, "skip", { mint, reason: "open" });
        return;
      }
      // Gate 2: recent trade within cooldown
      const raw = getSetting("rebuy_cooldown_sec");
      let cooldownSec = DEFAULT_REBUY_COOLDOWN_SEC;
      if (raw !== null) {
        const parsed = parseInt(raw, 10);
        if (!isNaN(parsed)) cooldownSec = parsed;
      }
      if (cooldownSec > 0) {
        const recent = watchlistService.getMostRecentTradeForMint(mint);
        if (recent) {
          const elapsed = Date.now() - recent.created_at;
          if (elapsed < cooldownSec * 1000) {
            logger.info("INGESTION", this.name, "skip", { mint, reason: "recent", elapsedSec: Math.floor(elapsed / 1000), cooldownSec });
            return;
          }
        }
      }
    }

    // PHASE 38B (locked decision "fallback death"): the PHASE 30A hardcoded
    // fall-through is DEAD. It bought 0.75-SOL-labeled positions with no
    // strategy whenever the recipe path was inactive (facts absent, matcher
    // off, or zero enabled recipes). "No strategy, no buy" now holds on
    // every path: log the reason and return. Consequence (measured at 38a
    // review and recorded in STATUS.md): with recipes OFF live, this source
    // buys NOTHING — dark-by-design until RECIPES_ENABLED=1 at the launcher
    // AND an auto_start/enabled recipe imports (mig-edge-v1 seed).
    // The `hardcoded:30a-fallback` sentinel's ONLY writer died here; the
    // string stays in fixtures + ledger because historic position rows
    // reference it (append-only attribution).
    //
    // The evaluateCandidate call is hoisted out of the old
    // `facts && isMatching() && enabledCount > 0` nesting — same inputs,
    // same result shape (evaluateCandidate gates on matching itself).
    const candidate: CandidateFacts = {
      mint,
      symbol,
      source: SOURCE,
      liq_usd: facts?.liq_usd,
      holders: facts?.holders,
      top10_rate: facts?.top10_rate,
      creator_status: facts?.creator_status,
      nuke_ratio: facts?.nuke_ratio,
      // 37A-2: forward the pool-age fields or the WIRE-LIVE gate dies
      // at this whitelist before evaluateCandidate ever sees them.
      pool_created_at_ms: facts?.pool_created_at_ms,
      pool_age_sec: facts?.pool_age_sec,
      vol_1h: facts?.vol_1h,
      source_clock_ms: facts?.source_clock_ms,
    };

    const matches = recipesEvaluator.evaluateCandidate(candidate);
    const passing = matches.filter(m => m.pass);

    if (passing.length === 0) {
      // Two dead paths collapse here: matcher off / zero enabled recipes ->
      // matches == [] (evaluateCandidate's own gates) -> reason=no_strategy;
      // recipes on but nothing matches -> fails carry per-recipe reasons.
      if (matches.length === 0) {
        logger.info("INGESTION", this.name, "skip", { mint, reason: "no_strategy" });
      } else {
        const failReasons = matches.map(m => m.reasons.join(";")).join("|");
        logger.info("RECIPES", "maybeBuy", "no recipe match", { mint, symbol, reasons: failReasons });
      }
      return;
    }

    const strategyId = passing[0].recipeId;
    // NOTE (measured 38b): executeBuy's 3rd parameter is a CONVICTION score,
    // not a SOL amount — size = MAX_TRADE_SIZE_SOL * clamp(0.5, 1.25,
    // conviction) (TradeExecutionService.ts:700-706). The dead fallback
    // passed 0.75 there (=> 0.0525 SOL at .env MAX_TRADE_SIZE_SOL=0.07, NOT
    // 0.75 SOL). A recipe's size_sol therefore scales the same conviction
    // formula; it does not pin a SOL amount. Unchanged semantics, recorded
    // so the seed's 0.75 is not mistaken for SOL.
    const tradeSize = passing[0].sizeSol !== undefined ? passing[0].sizeSol : 0.75;
    logger.info("RECIPES", "maybeBuy", "candidate matched recipe", { mint, symbol, strategyId, size: tradeSize });

    try {
      const result = await tradeExecutionService.executeBuy(
        mint,
        symbol,
        tradeSize,
        "mig_edge",
        undefined,
        strategyId
      );
      if (result.success) {
        logger.info("INGESTION", this.name, "buy ok", { mint, symbol, strategyId });
      } else {
        logger.warn("INGESTION", this.name, "buy failed", { mint, symbol, error: result.error });
      }
    } catch (e: any) {
      logger.error("INGESTION", this.name, "buy error", { mint, symbol, error: e.message });
    }
  }
}

export const migrationEdgeSource = {
  flag: "INGEST_MIGRATION_EDGE",
  source: SOURCE,
  defaults: { INGEST_MIGRATION_EDGE: "false" },
  create: () => new MigrationEdgeWatcher(),
};

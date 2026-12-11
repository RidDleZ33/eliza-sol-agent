import { IngestionWatcher } from "./IngestionWatcher.ts";
import { getIngestionInterval, getDexscreenerTrendingPeriod, isTruthyFlag } from "../../utils/env.ts";
import { configService } from "../ConfigService.ts";
import { logger } from "../LoggerService.ts";
import { birdeyeNewListingSource } from "./BirdeyeNewListingWatcher.ts";
import { dexScreenerLatestSource } from "./DexScreenerLatestWatcher.ts";
import { dexScreenerTrendingSource } from "./DexScreenerTrendingWatcher.ts";
import { birdeyeTrendingSource } from "./TrendingTokenWatcher.ts";
import { birdeyeTopTradersSource } from "./TopTraderWatcher.ts";
import { phantomTrendingSource } from "./PhantomTrendingWatcher.ts";
import { dexScreenerBoostsSource } from "./DexScreenerBoostsWatcher.ts";
import { dexScreenerProfilesSource } from "./DexScreenerProfilesWatcher.ts";
import { migrationEdgeSource } from "./MigrationEdgeWatcher.ts";

// Phase 12A: ingestion source registry.
// Each watcher file exports a spec; this list is the single place that
// enables a feed. Adding a new feed = one watcher file + one spec export
// + one line here + one .env.example row.
const SOURCE_REGISTRY = [
  birdeyeNewListingSource,
  dexScreenerLatestSource,
  dexScreenerTrendingSource,
  birdeyeTrendingSource,
  birdeyeTopTradersSource,
  phantomTrendingSource,
  dexScreenerBoostsSource,
  dexScreenerProfilesSource,
  migrationEdgeSource,
];

export class IngestionManager {
  private watchers: Map<string, IngestionWatcher> = new Map();
  private intervalMs: number;

  constructor() {
    // 39d-2 (carries 39b-6): the boot banner must report the cadence the
    // watchers will actually run (cache wins; env fallback).
    this.intervalMs = configService.getNumberSafe("INGESTION_INTERVAL_MS", getIngestionInterval());

    for (const spec of SOURCE_REGISTRY) {
      const enabled = isTruthyFlag(process.env[spec.flag] ?? spec.defaults[spec.flag]);
      logger.info("INGESTION", "IngestionManager", `${spec.flag}=${enabled} for ${spec.source}`);
      if (enabled) {
        // 39d-3: key by spec.source (canonical id; see registerWatcher).
        this.registerWatcher(spec.create(), spec.source);
      }
    }
  }

  public registerWatcher(watcher: IngestionWatcher, key?: string): void {
    // 39d-3: registration KEY is the registry's canonical source id when
    // provided (boot path passes spec.source). Three watchers' `name`
    // disagreed with their spec.source (birdeye_new_listing vs birdeye_new,
    // migration_edge vs mig_edge, PhantomTrendingWatcher vs
    // phantom_trending/TopTraderWatcher vs birdeye_top_traders) — the
    // reconciler syncs registration by spec.source, so the one convention
    // is the spec's. Default (no key) preserves the pre-39d-3 name-keying
    // for any other caller.
    const k = key ?? watcher.name;
    if (this.watchers.has(k)) {
      logger.warn("INGESTION", "IngestionManager", `Watcher '${k}' already registered. Overwriting.`);
    }
    this.watchers.set(k, watcher);
    logger.info("INGESTION", "IngestionManager", `Registered watcher: ${k}`);
  }

  // ---- 39d-3: reconciler introspection surface (the registration →
  // start → stop → re-register lifecycle contract the phase names) ----

  public hasWatcher(key: string): boolean {
    return this.watchers.has(key);
  }

  public getWatcher(key: string): IngestionWatcher | undefined {
    return this.watchers.get(key);
  }

  public unregisterWatcher(key: string): boolean {
    return this.watchers.delete(key);
  }

  public watcherNames(): string[] {
    return Array.from(this.watchers.keys());
  }

  /** The registry itself — the reconciler re-reads enabled specs without
   * the manager having to cache them. */
  public sourceRegistry(): typeof SOURCE_REGISTRY {
    return SOURCE_REGISTRY;
  }

  start() {
    const enabledWatchers = Array.from(this.watchers.keys());
    logger.info("INGESTION", "IngestionManager", "Starting ingestion services", { enabledWatchers });
    logger.info("INGESTION", "IngestionManager", "Trending period", { period: getDexscreenerTrendingPeriod() });
    logger.info("INGESTION", "IngestionManager", "Polling base interval", { intervalMs: this.intervalMs });

    for (const watcher of this.watchers.values()) {
      try {
        watcher.start();
        logger.info("INGESTION", "IngestionManager", `Started watcher: ${watcher.name}`);
      } catch (e: any) {
        logger.error("INGESTION", "IngestionManager", `Failed to start watcher ${watcher.name}`, { error: e.message });
      }
    }

    logger.info("INGESTION", "IngestionManager", "All ingestion services started successfully");
  }

  stop() {
    logger.info("INGESTION", "IngestionManager", "Stopping all ingestion services...");

    for (const watcher of this.watchers.values()) {
      try {
        watcher.stop();
        logger.info("INGESTION", "IngestionManager", `Stopped watcher: ${watcher.name}`);
      } catch (e: any) {
        logger.error("INGESTION", "IngestionManager", `Error stopping watcher ${watcher.name}`, { error: e.message });
      }
    }

    logger.info("INGESTION", "IngestionManager", "All ingestion services stopped");
  }
}

export const ingestionManager = new IngestionManager();
export default ingestionManager;

import { env, getKillSwitch, seedDryRunMode } from "../utils/env.ts";
import { getHouseKeypair } from "../utils/wallet.ts";
import { configService } from "../services/ConfigService.ts";

export interface InterlockResult {
  mode: "DRY_RUN" | "LIVE";
  rpcHost: string;
  dryRun: boolean;
  maxSol: number;
  elizaBoot: number;
}

function getRpcHost(url: string): string {
  try {
    const u = new URL(url);
    return u.host;
  } catch {
    return url;
  }
}

export function runInterlock(): InterlockResult {
  // 39d-1: the boot interlock honors the SAME single source as execution
  // (persisted DRY_RUN_MODE cache — init() has already loaded it when this
  // runs from index.ts). getBooleanSafe keeps the interlock fail-closed:
  // if the cache read ever throws, the env seed expression decides, and
  // any unparsable posture there means PAPER.
  const dryRun = configService.getBooleanSafe(
    "DRY_RUN_MODE",
    seedDryRunMode(process.env.DRY_RUN, process.env.DRY_RUN_MODE)
  );
  const mode = dryRun ? "DRY_RUN" : "LIVE";
  const rpcUrl = process.env.SOLANA_RPC_URL || env.RPC_URL;
  const rpcHost = getRpcHost(rpcUrl);
  // 39f item 3 (comment-vs-behavior): the refuse-live floor now reads the
  // SAME source the engine honors — the plane cache (init() has already
  // loaded it when runInterlock() runs from index.ts), env snapshot as the
  // fail-safe fallback. Pre-fix this read env.MAX_TRADE_SIZE_SOL while the
  // engine followed the plane: a UI resize made the NEXT boot's live-floor
  // decision read stale env (the 39e review finding).
  const maxSol = configService.getNumberSafe("MAX_TRADE_SIZE_SOL", parseFloat(env.MAX_TRADE_SIZE_SOL));
  const elizaBoot = process.env.ELIZA_BOOT === "1" ? 1 : 0;

  // 39d-1 (carries 39b-3): an env kill switch also forces the DRY_RUN boot
  // label — the hot cache flip halts buys at checkBuyRisk; the env posture
  // additionally refuses a live boot outright (fail-safe OR, same direction
  // as killSwitchOn()).
  if (!dryRun && (configService.getBooleanSafe("KILL_SWITCH", getKillSwitch()) || getKillSwitch())) {
    console.error("[boot] REFUSE LIVE: KILL_SWITCH is on. Flip it off from the UI/Telegram or boot paper.");
    process.exit(1);
  }

  console.log(`[boot] mode=${mode} rpc=${rpcHost} dry_run=${dryRun} max_sol=${maxSol} eliza_boot=${elizaBoot}`);

  if (mode === "DRY_RUN") {
    if (rpcHost === "api.mainnet-beta.solana.com") {
      console.warn("[boot] WARNING: DRY_RUN but RPC is public mainnet default");
    }
    return { mode, rpcHost, dryRun, maxSol, elizaBoot };
  }

  // LIVE refuse checks
  const keypair = getHouseKeypair();
  if (!keypair) {
    console.error("[boot] REFUSE LIVE: no house keypair. Set SOLANA_PRIVATE_KEY or GAMMA_PRIVATE_KEY.");
    process.exit(1);
  }

  if (rpcHost === "api.mainnet-beta.solana.com") {
    console.error("[boot] REFUSE LIVE: RPC is public mainnet default. Use a paid/private RPC.");
    process.exit(1);
  }

  if (!Number.isFinite(maxSol) || maxSol <= 0) {
    console.error(`[boot] REFUSE LIVE: MAX_TRADE_SIZE_SOL invalid (effective=${maxSol}, env=${env.MAX_TRADE_SIZE_SOL}).`);
    process.exit(1);
  }

  const tgChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;
  if (!tgChatId) {
    console.error("[boot] REFUSE LIVE: TELEGRAM_ADMIN_CHAT_ID not set.");
    process.exit(1);
  }

  return { mode, rpcHost, dryRun, maxSol, elizaBoot };
}

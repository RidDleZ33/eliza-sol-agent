// Phase 1C: Live fill via Jupiter HTTP API + direct Solana RPC.
// Sells can use Jito bundle when JITO_SELL=true (phase 24B); buys always public.
// Dry-run: quote only, never builds swap tx or sends.

import {
  Connection,
  Keypair,
  PublicKey,
  VersionedTransaction,
} from "@solana/web3.js";
import { watchlistService } from "./WatchlistService.ts";
import { priceActionService } from "./PriceActionService.ts";
import { getJitoSell, getJitoTipLamports } from "../utils/env.ts";
import { getHouseKeypair } from "../utils/wallet.ts";
import { configService } from "./ConfigService.ts";
import { logger } from "./LoggerService.ts";
import { telegramAdminBot } from "./TelegramAdminBot.ts";
import { jupiterQuote, jupiterBuildSwap, SOL_MINT } from "../execution/jupiterApi.ts";
import { sendJitoSellBundle } from "../execution/jito.ts";
import {
  checkBuyRisk,
  maxTradeSizeSol,
  jupiterBreakerOpen,
  tripJupiterBreaker,
  resetJupiterBreaker,
  rpcBreakerOpen,
  tripRpcBreaker,
  resetRpcBreaker,
  addSessionPnl,
} from "../execution/risk.ts";

export interface TradeExecutionResult {
  success: boolean;
  txSignature?: string;
  error?: string;
  dryRun?: boolean;
}

export class TradeExecutionService {
  runtime: any;

  constructor(runtime: any) {
    this.runtime = runtime;
  }

  private getConnection(): Connection {
    // 39d-3: per-call builder already — now reads the EFFECTIVE URL (plane
    // wins, .env fallback) so an RPC write lands on the next execution.
    return new Connection(configService.effectiveSolRpcUrl(), "confirmed");
  }

  /**
   * 39d-1: THE paper/live gate expression, in one place. Persisted
   * DRY_RUN_MODE cache is the single source (env seeded it at first boot;
   * it is no longer an OR ceiling — the 39a table measured the one-way
   * toggle that ceiling produced). Fixtures assert the shipped routes
   * agree with exactly this expression.
   */
  paperMode(): boolean {
    return configService.getBoolean("DRY_RUN_MODE");
  }

  /**
   * Phase 24I: Read the actual tx fee in SOL from a confirmed transaction.
   * Returns null on any failure or if meta is missing.
   */
  private async txFeeSol(connection: Connection, signature: string): Promise<number | null> {
    try {
      const tx = await connection.getTransaction(signature, {
        commitment: "confirmed",
        maxSupportedTransactionVersion: 0,
      });
      if (!tx?.meta?.fee) return null;
      return tx.meta.fee / 1e9;
    } catch {
      return null;
    }
  }

  /**
   * Phase 24C: One-shot check if a sent signature actually landed after a confirm timeout.
   * Never retries the send. "unknown" means we can't tell yet — treat as failed.
   */
  private async signatureLanded(
    connection: Connection,
    signature: string
  ): Promise<"ok" | "err" | "unknown"> {
    try {
      const result = await connection.getSignatureStatuses([signature], {
        searchTransactionHistory: true,
      });
      const entry = result.value?.[0];
      if (!entry) return "unknown";
      if (entry.err) return "err";
      if (entry.confirmationStatus === "confirmed" || entry.confirmationStatus === "finalized") {
        return "ok";
      }
      return "unknown";
    } catch {
      return "unknown";
    }
  }

  /**
   * Phase 1B: Live sell with simulate-send-confirm.
   */
  private async executeLiveSell(
    mintAddress: string,
    symbol: string,
    reason: string
  ): Promise<TradeExecutionResult> {
    const connection = this.getConnection();
    const keypair = getHouseKeypair();
    if (!keypair) {
      return { success: false, error: "House keypair missing (set SOLANA_PRIVATE_KEY or GAMMA_PRIVATE_KEY)" };
    }

    const slippageBps = configService.getNumber("SLIPPAGE_BPS");

    try {
      // 1. Get raw token balance from chain (both Token and Token-2022)
      const tokenBalance = await this.getTokenBalance(connection, keypair.publicKey, mintAddress);
      if (!tokenBalance) {
        return { success: false, error: "Could not determine token balance for sell" };
      }
      if (tokenBalance === 0) {
        return { success: false, error: "Token balance is 0; nothing to sell" };
      }

      logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL quoting", {
        symbol,
        mint: mintAddress,
        amount: tokenBalance,
      });

      // 2. Quote (token -> SOL) with Jupiter breaker
      if (jupiterBreakerOpen()) {
        logger.warn("EXECUTION", "TradeExecution", "[breaker] jupiter OPEN", { symbol });
        return { success: false, error: "Jupiter circuit breaker is open" };
      }
      const quoteResult = await jupiterQuote(mintAddress, SOL_MINT, tokenBalance, slippageBps);
      if (!quoteResult) {
        tripJupiterBreaker();
        return { success: false, error: "Failed to get sell quote" };
      }
      resetJupiterBreaker();

      logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL quoted", {
        symbol,
        in: quoteResult.slim.inAmount,
        out: quoteResult.slim.outAmount,
      });

      // 3. Build swap tx via /swap/v1/swap
      const swapB64 = await jupiterBuildSwap(quoteResult.raw, keypair.publicKey.toBase58());
      if (!swapB64) {
        return { success: false, error: "Swap transaction build failed" };
      }

      // 4. Deserialize
      let decoded: VersionedTransaction;
      try {
        const buffer = Buffer.from(swapB64, "base64");
        decoded = VersionedTransaction.deserialize(buffer);
      } catch (e: any) {
        // Legacy fallback
        try {
          const { Transaction } = require("@solana/web3.js");
          const buffer = Buffer.from(swapB64, "base64");
          decoded = Transaction.deserialize(buffer);
        } catch (e2: any) {
          return { success: false, error: `Transaction deserialize failed: ${e2.message}` };
        }
      }

      // 5. Simulate
      const simResult = await connection.simulateTransaction(decoded, {
        replaceRecentBlockhash: true,
      });
      if (simResult.value.err) {
        const logs = simResult.value.logs || [];
        logger.warn("EXECUTION", "TradeExecution", "[LIVE] SELL simulation failed", {
          symbol,
          err: simResult.value.err.toString(),
          logs: logs.slice(-5),
        });
        return {
          success: false,
          error: `Simulation failed: ${simResult.value.err}`,
        };
      }

      // 6. Sign
      decoded.sign([keypair]);

      // 6b. Capture blockhash BEFORE send (phase 2A: reuse in confirm, no second fetch)
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");

      // Phase 24B: Jito bundle path for sells when JITO_SELL is on
      if (getJitoSell()) {
        const jitoSig = await sendJitoSellBundle(
          decoded,
          keypair,
          // 39f item 1 (repair of the 39e review census: TES:204, not :207):
          // the tip followed the env snapshot; the plane row fed only the tg
          // risk card. Call-time plane read (HOT), env fail-safe.
          configService.getNumberSafe("JITO_TIP_LAMPORTS", getJitoTipLamports())
        );
        if (jitoSig) {
          logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL sent via jito", {
            symbol,
            signature: jitoSig,
          });
          // Proceed to confirm with jito signature
          let sellConfirmError: string | null = null;
          try {
            const status = await connection.confirmTransaction(
              { signature: jitoSig, blockhash, lastValidBlockHeight },
              "confirmed"
            );
            if (status.value.err) {
              sellConfirmError = `Transaction failed: ${status.value.err.toString()}`;
            }
          } catch (e: any) {
            sellConfirmError = `confirmTransaction failed: ${e.message}`;
          }

          if (sellConfirmError) {
            // Phase 24C: confirm timed out but tx may have landed late
            const landResult = await this.signatureLanded(connection, jitoSig);
            if (landResult === "ok") {
              logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL late land", { symbol, signature: jitoSig });
            } else {
              sellConfirmError = `${sellConfirmError} (late=${landResult})`;
              await watchlistService.logTradeRow({
                clientOrderId: `sell-live:${mintAddress}:${jitoSig}`,
                mint: mintAddress,
                symbol,
                side: "SELL",
                mode: "LIVE",
                txSig: jitoSig,
                status: "FAILED",
                reason: sellConfirmError,
              });
              telegramAdminBot.notifyTrade({ side: "SELL", symbol, status: "FAILED", mint: mintAddress, txSig: jitoSig, reason: sellConfirmError }).catch(() => {});
              return { success: false, txSignature: jitoSig, error: sellConfirmError };
            }
          }

          await watchlistService.closePosition(mintAddress, jitoSig);

          logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL completed", {
            symbol,
            signature: jitoSig,
            reason,
          });

          // Phase 24I: fee from jito sell success
          const jitoFee = await this.txFeeSol(connection, jitoSig);
          await watchlistService.logTradeRow({
            clientOrderId: `sell-live:${mintAddress}:${jitoSig}`,
            mint: mintAddress,
            symbol,
            side: "SELL",
            mode: "LIVE",
            solOut: Number(quoteResult.slim.outAmount) / 1e9,
            txSig: jitoSig,
            status: "FILLED",
            reason: reason,
            ...(jitoFee !== null ? { feeSol: jitoFee } : {}),
          });
          telegramAdminBot.notifyTrade({ side: "SELL", symbol, status: "FILLED", mode: "LIVE", solOut: Number(quoteResult.slim.outAmount) / 1e9, mint: mintAddress, txSig: jitoSig, reason }).catch(() => {});

          return { success: true, txSignature: jitoSig };
        }
        // Jito returned null — fall through to public send
        logger.warn("EXECUTION", "TradeExecution", "[jito] bundle failed, falling back to public send", {
          symbol,
        });
      }

      // 7. Send with preflight (RPC breaker)
      if (rpcBreakerOpen()) {
        logger.warn("EXECUTION", "TradeExecution", "[breaker] rpc OPEN", { symbol });
        return { success: false, error: "RPC circuit breaker is open" };
      }
      let signature: string;
      try {
        signature = await connection.sendRawTransaction(decoded.serialize(), {
          skipPreflight: false,
          preflightCommitment: "confirmed",
          maxRetries: 3,
        });
        resetRpcBreaker();
      } catch (e: any) {
        tripRpcBreaker();
        return { success: false, error: `sendRawTransaction failed: ${e.message}` };
      }

      logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL sent", {
        symbol,
        signature,
      });

      // 8. Confirm using the SAME blockhash captured before send
      let sellConfirmError: string | null = null;
      try {
        const status = await connection.confirmTransaction(
          { signature, blockhash, lastValidBlockHeight },
          "confirmed"
        );
        if (status.value.err) {
          sellConfirmError = `Transaction failed: ${status.value.err.toString()}`;
        }
      } catch (e: any) {
        sellConfirmError = `confirmTransaction failed: ${e.message}`;
      }

      if (sellConfirmError) {
        // Phase 24C: confirm timed out but tx may have landed late
        const landResult = await this.signatureLanded(connection, signature);
        if (landResult === "ok") {
          logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL late land", { symbol, signature });
        } else {
          sellConfirmError = `${sellConfirmError} (late=${landResult})`;
          await watchlistService.logTradeRow({
            clientOrderId: `sell-live:${mintAddress}:${signature}`,
            mint: mintAddress,
            symbol,
            side: "SELL",
            mode: "LIVE",
            txSig: signature,
            status: "FAILED",
            reason: sellConfirmError,
          });
          telegramAdminBot.notifyTrade({ side: "SELL", symbol, status: "FAILED", mint: mintAddress, txSig: signature, reason: sellConfirmError }).catch(() => {});
          return {
            success: false,
            txSignature: signature,
            error: sellConfirmError,
          };
        }
      }

      // 9. Close position in watchlist
      await watchlistService.closePosition(mintAddress, signature);

      logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL completed", {
        symbol,
        signature,
        reason,
      });

      // Phase 24I: fee from sell success
      const sellFee = await this.txFeeSol(connection, signature);
      // Phase 2A: FILLED journal row
      await watchlistService.logTradeRow({
        clientOrderId: `sell-live:${mintAddress}:${signature}`,
        mint: mintAddress,
        symbol,
        side: "SELL",
        mode: "LIVE",
        solOut: Number(quoteResult.slim.outAmount) / 1e9,
        txSig: signature,
        status: "FILLED",
        reason: reason,
        ...(sellFee !== null ? { feeSol: sellFee } : {}),
      });
      telegramAdminBot.notifyTrade({ side: "SELL", symbol, status: "FILLED", mode: "LIVE", solOut: Number(quoteResult.slim.outAmount) / 1e9, mint: mintAddress, txSig: signature, reason }).catch(() => {});

      return { success: true, txSignature: signature };
    } catch (e: any) {
      logger.error("EXECUTION", "TradeExecution", "[LIVE] SELL error", {
        symbol,
        error: e.message,
      });
      return { success: false, error: e.message || "Unknown error" };
    }
  }

  /**
   * Phase 1B: Live buy with simulate-send-confirm.
   */
  private async executeLiveBuy(
    mintAddress: string,
    symbol: string,
    convictionScore: number,
    tradeSize: number,
    triggerType: string,
    buyReason?: string
  ): Promise<TradeExecutionResult> {
    const connection = this.getConnection();
    const keypair = getHouseKeypair();
    if (!keypair) {
      return { success: false, error: "House keypair missing (set SOLANA_PRIVATE_KEY or GAMMA_PRIVATE_KEY)" };
    }

    const slippageBps = configService.getNumber("SLIPPAGE_BPS");
    const inAmount = Math.round(tradeSize * 1e9);

    try {
      // 1. Quote (SOL -> token)
      logger.info("EXECUTION", "TradeExecution", "[LIVE] BUY quoting", {
        symbol,
        sol: tradeSize,
      });

      const quoteResult = await jupiterQuote(SOL_MINT, mintAddress, inAmount, slippageBps);
      if (!quoteResult) {
        tripJupiterBreaker();
        return { success: false, error: "Failed to get buy quote" };
      }
      resetJupiterBreaker();

      logger.info("EXECUTION", "TradeExecution", "[LIVE] BUY quoted", {
        symbol,
        in: quoteResult.slim.inAmount,
        out: quoteResult.slim.outAmount,
      });

      // 2. Build swap tx via /swap/v1/swap
      const swapB64 = await jupiterBuildSwap(quoteResult.raw, keypair.publicKey.toBase58());
      if (!swapB64) {
        return { success: false, error: "Swap transaction build failed" };
      }

      // 3. Deserialize
      let decoded: VersionedTransaction;
      try {
        const buffer = Buffer.from(swapB64, "base64");
        decoded = VersionedTransaction.deserialize(buffer);
      } catch (e: any) {
        try {
          const { Transaction } = require("@solana/web3.js");
          const buffer = Buffer.from(swapB64, "base64");
          decoded = Transaction.deserialize(buffer);
        } catch (e2: any) {
          return { success: false, error: `Transaction deserialize failed: ${e2.message}` };
        }
      }

      // 4. Simulate
      const simResult = await connection.simulateTransaction(decoded, {
        replaceRecentBlockhash: true,
      });
      if (simResult.value.err) {
        const logs = simResult.value.logs || [];
        logger.warn("EXECUTION", "TradeExecution", "[LIVE] BUY simulation failed", {
          symbol,
          err: simResult.value.err.toString(),
          logs: logs.slice(-5),
        });
        return {
          success: false,
          error: `Simulation failed: ${simResult.value.err}`,
        };
      }

      // 5. Sign
      decoded.sign([keypair]);

      // 6. Capture blockhash BEFORE send (phase 2A: reuse in confirm, no second fetch)
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash("confirmed");

      // 7. Send with preflight (RPC breaker)
      if (rpcBreakerOpen()) {
        logger.warn("EXECUTION", "TradeExecution", "[breaker] rpc OPEN", { symbol });
        return { success: false, error: "RPC circuit breaker is open" };
      }
      let signature: string;
      try {
        signature = await connection.sendRawTransaction(decoded.serialize(), {
          skipPreflight: false,
          preflightCommitment: "confirmed",
          maxRetries: 3,
        });
        resetRpcBreaker();
      } catch (e: any) {
        tripRpcBreaker();
        return { success: false, error: `sendRawTransaction failed: ${e.message}` };
      }

      logger.info("EXECUTION", "TradeExecution", "[LIVE] BUY sent", {
        symbol,
        signature,
      });

      // 8. Confirm using the SAME blockhash captured before send
      let confirmError: string | null = null;
      try {
        const status = await connection.confirmTransaction(
          { signature, blockhash, lastValidBlockHeight },
          "confirmed"
        );
        if (status.value.err) {
          confirmError = `Transaction failed: ${status.value.err.toString()}`;
        }
      } catch (e: any) {
        confirmError = `confirmTransaction failed: ${e.message}`;
      }

      if (confirmError) {
        // Phase 24C: confirm timed out but tx may have landed late
        const landResult = await this.signatureLanded(connection, signature);
        if (landResult === "ok") {
          logger.info("EXECUTION", "TradeExecution", "[LIVE] BUY late land", { symbol, signature });
          // Phase 24I: fee from late-land success
          const fee = await this.txFeeSol(connection, signature);
          await watchlistService.logTradeRow({
            clientOrderId: `buy-live:${mintAddress}:${signature}`,
            mint: mintAddress,
            symbol,
            side: "BUY",
            mode: "LIVE",
            solIn: tradeSize,
            solOut: 0,
            txSig: signature,
            status: "FILLED",
            reason: buyReason,
            ...(fee !== null ? { feeSol: fee } : {}),
          });
        } else {
          confirmError = `${confirmError} (late=${landResult})`;
          await watchlistService.logTradeRow({
            clientOrderId: `buy-live:${mintAddress}:${signature}`,
            mint: mintAddress,
            symbol,
            side: "BUY",
            mode: "LIVE",
            solIn: tradeSize,
            txSig: signature,
            status: "FAILED",
            reason: confirmError,
          });
          telegramAdminBot.notifyTrade({ side: "BUY", symbol, status: "FAILED", mode: "LIVE", solIn: tradeSize, mint: mintAddress, txSig: signature, reason: confirmError }).catch(() => {});
          return {
            success: false,
            txSignature: signature,
            error: confirmError,
          };
        }
      }

      // Phase 24I: fee from normal success
      const buyFee = await this.txFeeSol(connection, signature);
      // Phase 2A: FILLED journal row
      await watchlistService.logTradeRow({
        clientOrderId: `buy-live:${mintAddress}:${signature}`,
        mint: mintAddress,
        symbol,
        side: "BUY",
        mode: "LIVE",
        solIn: tradeSize,
        solOut: 0,
        txSig: signature,
        status: "FILLED",
        reason: buyReason,
        ...(buyFee !== null ? { feeSol: buyFee } : {}),
      });
      telegramAdminBot.notifyTrade({ side: "BUY", symbol, status: "FILLED", mode: "LIVE", solIn: tradeSize, mint: mintAddress, txSig: signature }).catch(() => {});

      // 9. Reconcile ATA balance after confirmed buy
      try {
        const ataBalance = await this.getTokenBalance(connection, keypair.publicKey, mintAddress);
        if (ataBalance === null || ataBalance === 0) {
          logger.warn("EXECUTION", "TradeExecution", "RECONCILE_NEEDED", {
            symbol,
            mint: mintAddress,
            signature,
          });
        }
      } catch (e: any) {
        logger.warn("EXECUTION", "TradeExecution", "Post-buy balance check failed", {
          symbol,
          error: e.message,
        });
      }

      // 9. Open position in watchlist
      const entryPrice = await this.getTokenPrice(connection, mintAddress);
      // Derive price from quote if API returns 0
      let effectivePrice = entryPrice;
      if (entryPrice <= 0) {
        // SOL per token = inAmount (lamports) / outAmount (raw tokens)
        // Convert to SOL: divide lamports by 1e9
        const solSpent = Number(quoteResult.slim.inAmount) / 1e9;
        const tokensReceived = Number(quoteResult.slim.outAmount);
        if (tokensReceived > 0) {
          effectivePrice = solSpent / tokensReceived;
          logger.info("EXECUTION", "TradeExecution", "Derived entry price from quote", {
            symbol,
            solSpent,
            tokensReceived,
            derivedPrice: effectivePrice,
          });
        }
      }

      await watchlistService.addPosition(
        mintAddress,
        symbol,
        signature,
        effectivePrice,
        tradeSize,
        strategyId
      );

      logger.info("EXECUTION", "TradeExecution", "[LIVE] BUY completed", {
        symbol,
        signature,
        convictionScore,
        triggerType,
      });

      return { success: true, txSignature: signature };
    } catch (e: any) {
      logger.error("EXECUTION", "TradeExecution", "[LIVE] BUY error", {
        symbol,
        error: e.message,
      });
      return { success: false, error: e.message || "Unknown error" };
    }
  }

  /**
   * Phase 1B: Token balance check for both Token and Token-2022 programs.
   */
  private async getTokenBalance(
    connection: Connection,
    owner: PublicKey,
    mint: string
  ): Promise<number | null> {
    const mintPubkey = new PublicKey(mint);

    // Use parsed accounts for both Token and Token-2022 to get raw amount (string integer)
    try {
      const tokenAccounts = await connection.getParsedTokenAccountsByOwner(owner, { mint: mintPubkey });
      if (tokenAccounts.value.length > 0) {
        const account = tokenAccounts.value[0];
        const tokenAmount = account.account.data.parsed.info.tokenAmount;
        // tokenAmount.amount is the raw integer amount as a string
        return Number(tokenAmount.amount);
      }
    } catch (e: any) {
      logger.warn("EXECUTION", "TradeExecution", "Token balance check failed", {
        mint,
        error: e.message,
      });
    }

    return null;
  }

  /**
   * Get token price from Jupiter Price API or DexScreener fallback.
   */
  private async getTokenPrice(connection: Connection, mint: string): Promise<number> {
    logger.info("EXECUTION", "TradeExecution", "Fetching token price", { mint });

    try {
      // Try Jupiter Price API
      const jupiterService = this.runtime?.getService?.("JUPITER_SERVICE");
      if (jupiterService && jupiterService.getTokenPrice) {
        const price = await jupiterService.getTokenPrice(mint);
        if (price > 0) return price;
      }

      // Fallback to DexScreener
      const url = `https://api.dexscreener.com/latest/dex/tokens/${mint}`;
      const response = await fetch(url);
      if (response.ok) {
        const data = await response.json();
        const pair = data?.pairs?.[0];
        if (pair && pair.priceUsd) {
          return parseFloat(pair.priceUsd);
        }
      }
    } catch (e: any) {
      logger.error("EXECUTION", "TradeExecution", "Error fetching token price", {
        mint,
        error: e.message,
      });
    }

    logger.warn("EXECUTION", "TradeExecution", "Could not determine price, returning 0", { mint });
    return 0;
  }

  async executeBuy(
    mintAddress: string,
    symbol: string,
    convictionScore: number = 0.75,
    triggerType: string = "Committee Consensus",
    deskReason?: string,
    strategyId?: string
  ): Promise<TradeExecutionResult> {
    logger.info("EXECUTION", "TradeExecution", "Starting conviction-backed buy execution", {
      symbol,
      mintAddress,
      convictionScore,
      triggerType,
    });

    try {
      const positionsCount = watchlistService.getActivePositionsCount(this.paperMode());
      const maxPositions = configService.getNumber("MAX_CONCURRENT_POSITIONS");
      if (positionsCount >= maxPositions) {
        return { success: false, error: `Max position limit reached (${positionsCount}/${maxPositions})` };
      }

      if (await watchlistService.hasPosition(mintAddress, this.paperMode())) {
        return { success: false, error: `Already in open position for ${symbol}` };
      }

      // Dynamic Position Sizing based on Conviction Score
      const baseTradeSize = configService.getNumber("MAX_TRADE_SIZE_SOL");
      const cap = maxTradeSizeSol();
      const dynamicMultiplier = Math.min(1.25, Math.max(0.5, convictionScore));
      let tradeSize = parseFloat((baseTradeSize * dynamicMultiplier).toFixed(4));
      // Clamp to cap so no 1.25x overshoot
      if (tradeSize > cap) {
        tradeSize = cap;
      }

      // Risk cap checks
      const riskCheck = await checkBuyRisk(tradeSize);
      if (!riskCheck.ok) {
        logger.warn("EXECUTION", "TradeExecution", "Risk check failed", { symbol, reason: riskCheck.reason });
        return { success: false, error: `Risk check failed: ${riskCheck.reason}` };
      }

      const slippageBps = configService.getNumber("SLIPPAGE_BPS");
      // 39d-1: single source — the persisted DRY_RUN_MODE cache is the mode.
      // (Phase 0F's "env DRY_RUN=true prevents live even when ConfigService
      // is toggled" ceiling is DEAD: env is the fail-closed first-run seed
      // only, user-locked 2026-12-11; that ceiling was the measured one-way
      // toggle bug — the UI could never go live.)
      const dryRun = this.paperMode();

      if (dryRun) {
        // DRY-RUN: quote only. Never build swap tx, never send.
        const now = new Date();
        const clientOrderId = `buy:${mintAddress}:${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}${String(now.getUTCDate()).padStart(2,'0')}${String(now.getUTCHours()).padStart(2,'0')}${String(now.getUTCMinutes()).padStart(2,'0')}`;
        logger.info("EXECUTION", "TradeExecution", "[DRY_RUN] BUY starting", {
          symbol,
          convictionScore,
          tradeSize,
          clientOrderId,
        });

        // Jupiter breaker open? Refuse.
        if (jupiterBreakerOpen()) {
          logger.warn("EXECUTION", "TradeExecution", "[DRY_RUN] [breaker] jupiter OPEN", { symbol });
          return { success: false, error: "Jupiter circuit breaker is open", dryRun: true };
        }

        // Fetch real Jupiter quote (read-only)
        const inAmount = Math.round(tradeSize * 1e9);
        const quoteResult = await jupiterQuote(SOL_MINT, mintAddress, inAmount, slippageBps);
        if (!quoteResult) {
          tripJupiterBreaker();
          logger.warn("EXECUTION", "TradeExecution", "[DRY_RUN] BUY quote failed, not opening position", { symbol });
          return { success: false, error: "quote failed", dryRun: true };
        }
        resetJupiterBreaker();

        logger.info("EXECUTION", "TradeExecution", "[DRY_RUN] BUY quoted", {
          symbol,
          in: quoteResult.slim.inAmount,
          out: quoteResult.slim.outAmount,
          priceImpact: quoteResult.slim.priceImpactPct,
        });

        const entryPrice = await this.getTokenPrice(this.getConnection(), mintAddress);
        // Derive price from quote if needed
        let effectivePrice = entryPrice;
        if (entryPrice <= 0) {
          const solSpent = Number(quoteResult.slim.inAmount) / 1e9;
          const tokensReceived = Number(quoteResult.slim.outAmount);
          if (tokensReceived > 0) {
            effectivePrice = solSpent / tokensReceived;
          }
        }

        const txSignature = "DRY_RUN_BUY_" + Date.now();
        await watchlistService.addPosition(mintAddress, symbol, txSignature, effectivePrice, tradeSize, strategyId);
        logger.info("EXECUTION", "TradeExecution", "[DRY_RUN] BUY position opened (no tx sent)", {
          symbol,
          signature: txSignature,
        });

        // Phase 10C: include conviction and Gamma committee reasons on the desk tape
        let buyReason = deskReason
          ? `BUY conv=${convictionScore.toFixed(2)} | ${deskReason.slice(0, 160)}`
          : `BUY conv=${convictionScore.toFixed(2)}`;

        // Phase 23C: stamp PA source onto buy reason so the book can classify it
        const paSource = priceActionService.getCachedSource(mintAddress);
        if (paSource) {
          buyReason = buyReason + ` src=${paSource}`;
        }

        // Phase 2A: PAPER BUY journal row (sol_in = tradeSize; sol_out = 0)
        await watchlistService.logTradeRow({
          clientOrderId: clientOrderId,
          mint: mintAddress,
          symbol,
          side: "BUY",
          mode: "DRY_RUN",
          solIn: tradeSize,
          solOut: 0,
          pxQuote: effectivePrice,
          txSig: txSignature,
          status: "PAPER",
          reason: buyReason,
        });
        telegramAdminBot.notifyTrade({ side: "BUY", symbol, status: "PAPER", mode: "DRY_RUN", solIn: tradeSize, mint: mintAddress, txSig: txSignature, reason: buyReason }).catch(() => {});

        return { success: true, txSignature, dryRun: true };
      }

      // LIVE path
      logger.info("EXECUTION", "TradeExecution", "[LIVE] BUY executing", {
        symbol,
        convictionScore,
        tradeSize,
      });

      if (jupiterBreakerOpen()) {
        logger.warn("EXECUTION", "TradeExecution", "[LIVE] [breaker] jupiter OPEN", { symbol });
        return { success: false, error: "Jupiter circuit breaker is open" };
      }

      // Phase 23C: stamp PA source onto buy reason so the book can classify it
      let liveBuyReason = `BUY conv=${convictionScore.toFixed(2)} | ${triggerType}`;
      const paSource = priceActionService.getCachedSource(mintAddress);
      if (paSource) {
        liveBuyReason = liveBuyReason + ` src=${paSource}`;
      }

      const result = await this.executeLiveBuy(mintAddress, symbol, convictionScore, tradeSize, triggerType, liveBuyReason);
      return result;
    } catch (e: any) {
      logger.error("EXECUTION", "TradeExecution", "Buy Execution Error", { symbol, error: e.message });
      return { success: false, error: e.message || "Unknown execution error" };
    }
  }

  async executeSell(
    mintAddress: string,
    symbol: string,
    reason: string = "EXIT"
  ): Promise<TradeExecutionResult> {
    logger.info("EXECUTION", "TradeExecution", "Executing sell order", { symbol, reason });

    try {
      // 39d-1: single source (see paperMode()); the Phase-0F env ceiling is
      // dead — env DRY_RUN seeds the first run only.
      const dryRun = this.paperMode();

      if (dryRun) {
        logger.info("EXECUTION", "TradeExecution", "[DRY_RUN] SELL starting", { symbol, reason });

        // Look up open position to compute paper sol_out and session PnL
        let solIn = 0;
        let solOut = 0;
        let entry = 0;
        let exit = 0;
        let found = false;
        try {
          const openPositions = await watchlistService.getOpenPositions(true);
          const pos = openPositions.find(p => p.mint_address === mintAddress);
          if (pos) {
            found = true;
            solIn = pos.amount_sol;
            entry = pos.entry_price_usd || 0;
          }
        } catch (e: any) {
          logger.warn("EXECUTION", "TradeExecution", "[DRY_RUN] SELL position lookup failed", {
            symbol, error: e.message,
          });
        }

        // Best-effort exit price: token mark or Jupiter quote SOL back
        try {
          exit = await this.getTokenPrice(this.getConnection(), mintAddress);
          if (exit <= 0) {
            const quote = await jupiterQuote(mintAddress, "0", SOL_MINT);
            if (quote && quote.outAmount) {
              exit = Number(quote.outAmount) / 1e9;
            }
          }
        } catch (e: any) {
          logger.warn("EXECUTION", "TradeExecution", "[DRY_RUN] SELL exit price failed", {
            symbol, error: e.message,
          });
        }

        if (!found) {
          logger.info("EXECUTION", "TradeExecution", "paper sell no open position", { symbol });
          const txSignature = "DRY_RUN_SELL_" + Date.now();
          await watchlistService.logTradeRow({
            clientOrderId: `sell:${mintAddress}:${txSignature}`,
            mint: mintAddress,
            symbol,
            side: "SELL",
            mode: "DRY_RUN",
            txSig: txSignature,
            status: "FAILED",
            reason: "dry-run sell no open position",
          });
          return { success: false, txSignature, dryRun: true };
        }

        // Phase 10A: compute paper sol_out via price ratio, then session PnL
        if (entry > 0 && exit > 0) {
          solOut = solIn * (exit / entry);
        } else if (solIn > 0) {
          solOut = solIn;
        }
        const pnlSol = solOut - solIn;

        addSessionPnl(pnlSol);

        const txSignature = "DRY_RUN_SELL_" + Date.now();
        await watchlistService.updatePositionStatus(
          mintAddress,
          "CLOSED",
          exit,
          pnlSol,
          txSignature
        );

        logger.info("EXECUTION", "TradeExecution", "paper sell",
          { symbol, sol_in: solIn.toFixed(4), sol_out: solOut.toFixed(4), pnl_sol: pnlSol.toFixed(4) });

        const sellReason = `pnl_sol=${pnlSol.toFixed(4)} (${reason})`;
        await watchlistService.logTradeRow({
          clientOrderId: `sell:${mintAddress}:${txSignature}`,
          mint: mintAddress,
          symbol,
          side: "SELL",
          mode: "DRY_RUN",
          solIn,
          solOut,
          pxQuote: exit,
          txSig: txSignature,
          status: "PAPER",
          reason: sellReason,
        });
        telegramAdminBot.notifyTrade({
          side: "SELL",
          symbol,
          status: "PAPER",
          mode: "DRY_RUN",
          solOut: Number(solOut.toFixed(4)),
          mint: mintAddress,
          txSig: txSignature,
          reason: sellReason,
        }).catch(() => {});

        return { success: true, txSignature, dryRun: true };
      }

      // LIVE path
      logger.info("EXECUTION", "TradeExecution", "[LIVE] SELL executing", { symbol, reason });
      return await this.executeLiveSell(mintAddress, symbol, reason);
    } catch (e: any) {
      logger.error("EXECUTION", "TradeExecution", "Sell execution failed", { symbol, error: e.message });
      return { success: false, error: e.message };
    }
  }
}

export const tradeExecutionService = new TradeExecutionService(null);
export default tradeExecutionService;

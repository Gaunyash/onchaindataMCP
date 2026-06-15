import { createPublicClient, decodeEventLog, erc20Abi, http, parseAbiItem, type PublicClient } from "viem";
import { bsc, bscTestnet } from "viem/chains";
import type { AppConfig } from "../config.js";
import type { AppStore } from "../storage/store.js";
import type { PaymentProof, PaymentQuote, PaymentRequirement } from "../types.js";
import { sameAddress } from "../utils/address.js";
import { rawToFormatted, usdToRawAmount } from "../utils/format.js";
import { isPaidTool } from "./policy.js";

const transferEvent = parseAbiItem("event Transfer(address indexed from, address indexed to, uint256 value)");

export class PaymentRequiredError extends Error {
  constructor(readonly requirement: PaymentRequirement) {
    super("Payment required");
  }
}

export class PaymentService {
  private readonly client: PublicClient;

  constructor(
    private readonly config: AppConfig,
    private readonly store: AppStore,
    client?: PublicClient
  ) {
    this.client =
      client ??
      createPublicClient({
        chain: config.chainId === 56 ? bsc : bscTestnet,
        transport: http(config.rpcUrl)
      });
  }

  createQuote(toolName: string): PaymentQuote {
    const amountRaw = usdToRawAmount(this.config.paymentPriceUsd, this.config.settlementTokenDecimals);
    const expiresAt = new Date(Date.now() + this.config.paymentExpirySeconds * 1000).toISOString();
    return {
      quoteId: `quote_${toolName}_${Date.now()}_${crypto.randomUUID()}`,
      toolName,
      amountRaw,
      amountFormatted: rawToFormatted(amountRaw, this.config.settlementTokenDecimals),
      currency: this.config.paymentTokenSymbol,
      chainId: this.config.chainId,
      tokenAddress: this.config.settlementTokenAddress,
      recipient: this.config.settlementRecipient,
      expiresAt
    };
  }

  paymentRequirement(toolName: string): PaymentRequirement {
    const quote = this.createQuote(toolName);
    return {
      status: "payment_required",
      ...quote,
      instructions: `Send at least ${quote.amountFormatted} ${quote.currency} to ${quote.recipient} on BNB Chain ${quote.chainId}, then retry with payment.txHash and payment.quoteId.`
    };
  }

  async requirePayment(toolName: string, payment?: PaymentProof): Promise<void> {
    if (!isPaidTool(toolName)) {
      return;
    }

    if (!payment) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    await this.verifyPayment(toolName, payment);
  }

  async verifyPayment(toolName: string, payment: PaymentProof): Promise<void> {
    if (!payment.quoteId.includes(`quote_${toolName}_`)) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    if (this.isExpiredQuote(payment.quoteId)) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    if (this.store.hasConsumedPayment(payment.txHash)) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    const receipt = await this.client.getTransactionReceipt({ hash: payment.txHash as `0x${string}` });
    if (receipt.status !== "success") {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    const currentBlock = await this.client.getBlockNumber();
    const confirmations = currentBlock >= receipt.blockNumber ? currentBlock - receipt.blockNumber + 1n : 0n;
    if (confirmations < BigInt(this.config.paymentMinConfirmations)) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    const transfer = receipt.logs
      .filter((log) => sameAddress(log.address, this.config.settlementTokenAddress))
      .map((log) => {
        try {
          return decodeEventLog({
            abi: [transferEvent],
            data: log.data,
            topics: log.topics
          });
        } catch {
          return null;
        }
      })
      .find((decoded) => {
        if (!decoded || decoded.eventName !== "Transfer") {
          return false;
        }

        const args = decoded.args as { from: `0x${string}`; to: `0x${string}`; value: bigint };
        return sameAddress(args.to, this.config.settlementRecipient);
      });

    if (!transfer || transfer.eventName !== "Transfer") {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    const args = transfer.args as { from: `0x${string}`; to: `0x${string}`; value: bigint };
    const expectedAmount = await this.minimumAmountRaw();
    if (args.value < expectedAmount) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    if (payment.payer && !sameAddress(args.from, payment.payer)) {
      throw new PaymentRequiredError(this.paymentRequirement(toolName));
    }

    this.store.markPaymentConsumed(payment.txHash, payment.quoteId, toolName);
  }

  private isExpiredQuote(quoteId: string): boolean {
    const parts = quoteId.split("_");
    const createdAt = Number(parts.at(-2));
    if (!Number.isFinite(createdAt)) {
      return true;
    }

    return Date.now() - createdAt > this.config.paymentExpirySeconds * 1000;
  }

  private async minimumAmountRaw(): Promise<bigint> {
    if (this.config.settlementTokenDecimals >= 0) {
      return BigInt(usdToRawAmount(this.config.paymentPriceUsd, this.config.settlementTokenDecimals));
    }

    const decimals = await this.client.readContract({
      address: this.config.settlementTokenAddress,
      abi: erc20Abi,
      functionName: "decimals"
    });
    return BigInt(usdToRawAmount(this.config.paymentPriceUsd, decimals));
  }
}

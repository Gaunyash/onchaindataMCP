import { describe, expect, it, vi } from "vitest";
import { encodeEventTopics, encodeAbiParameters, parseAbiParameters } from "viem";
import { loadConfig } from "../src/config.js";
import { PaymentRequiredError, PaymentService } from "../src/payments/service.js";
import { MemoryStore } from "../src/storage/store.js";

const token = "0x55d398326f99059ff775485246999027b3197955";
const recipient = "0x0000000000000000000000000000000000000001";
const payer = "0x0000000000000000000000000000000000000002";
const txHash = "0xaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

describe("PaymentService", () => {
  it("returns a payment requirement when paid tool proof is missing", async () => {
    const service = new PaymentService(testConfig(), new MemoryStore(), fakeClient());

    await expect(service.requirePayment("get_wallet_summary")).rejects.toBeInstanceOf(PaymentRequiredError);
  });

  it("bypasses free tools", async () => {
    const service = new PaymentService(testConfig(), new MemoryStore(), fakeClient());

    await expect(service.requirePayment("get_supported_chains")).resolves.toBeUndefined();
  });

  it("verifies a valid token transfer payment and prevents replay", async () => {
    const store = new MemoryStore();
    const service = new PaymentService(testConfig(), store, fakeClient());
    const quote = service.createQuote("get_wallet_summary");

    await expect(
      service.requirePayment("get_wallet_summary", {
        txHash,
        quoteId: quote.quoteId,
        payer
      })
    ).resolves.toBeUndefined();

    await expect(
      service.requirePayment("get_wallet_summary", {
        txHash,
        quoteId: quote.quoteId,
        payer
      })
    ).rejects.toBeInstanceOf(PaymentRequiredError);
  });
});

function testConfig() {
  return loadConfig({
    SETTLEMENT_TOKEN_ADDRESS: token,
    SETTLEMENT_TOKEN_DECIMALS: "18",
    SETTLEMENT_RECIPIENT: recipient,
    PAYMENT_PRICE_USD: "0.01",
    PAYMENT_MIN_CONFIRMATIONS: "1"
  });
}

function fakeClient() {
  const transferEvent = {
    type: "event",
    name: "Transfer",
    inputs: [
      { type: "address", name: "from", indexed: true },
      { type: "address", name: "to", indexed: true },
      { type: "uint256", name: "value", indexed: false }
    ]
  } as const;

  const topics = encodeEventTopics({
    abi: [transferEvent],
    eventName: "Transfer",
    args: {
      from: payer,
      to: recipient
    }
  });

  return {
    getTransactionReceipt: vi.fn(async () => ({
      status: "success",
      blockNumber: 100n,
      chainId: 56,
      logs: [
        {
          address: token,
          topics,
          data: encodeAbiParameters(parseAbiParameters("uint256"), [10_000_000_000_000_000n])
        }
      ]
    })),
    getBlockNumber: vi.fn(async () => 101n),
    decodeEventLog: vi.fn((args) => {
      if (args.topics[0] !== topics[0]) {
        throw new Error("unknown event");
      }

      return {
        eventName: "Transfer",
        args: {
          from: payer,
          to: recipient,
          value: 10_000_000_000_000_000n
        }
      };
    }),
    readContract: vi.fn()
  } as never;
}

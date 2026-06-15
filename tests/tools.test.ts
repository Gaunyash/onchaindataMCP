import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";
import { MockBnbDataProvider } from "../src/data/mockProvider.js";
import { PaymentService } from "../src/payments/service.js";
import { MemoryStore } from "../src/storage/store.js";
import { getSupportedChains, getWalletSummary, type ToolContext } from "../src/tools.js";

const address = "0x0000000000000000000000000000000000000003";

describe("tools", () => {
  it("returns supported chains without payment", () => {
    const response = getSupportedChains(context());
    const body = JSON.parse(response.content[0].text);

    expect(body.chains).toHaveLength(2);
    expect(body.chains[0].chainId).toBe(56);
  });

  it("returns payment requirement for a paid summary without proof", async () => {
    const response = await getWalletSummary(context(), { address });
    const body = JSON.parse(response.content[0].text);

    expect(body.status).toBe("payment_required");
    expect(body.toolName).toBe("get_wallet_summary");
  });
});

function context(): ToolContext {
  const config = loadConfig({});
  const store = new MemoryStore();

  return {
    config,
    dataProvider: new MockBnbDataProvider(),
    payments: new PaymentService(config, store, {
      getTransactionReceipt: async () => {
        throw new Error("not used");
      },
      getBlockNumber: async () => 0n,
      decodeEventLog: () => {
        throw new Error("not used");
      },
      readContract: async () => 18
    } as never)
  };
}

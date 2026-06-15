import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("loads BNB defaults", () => {
    const config = loadConfig({});
    expect(config.chainId).toBe(56);
    expect(config.dataProvider).toBe("mock");
    expect(config.paymentPriceUsd).toBe(0.01);
  });

  it("rejects unsupported chain IDs", () => {
    expect(() => loadConfig({ BNB_CHAIN_ID: "1" })).toThrow("BNB_CHAIN_ID must be 56 or 97");
  });

  it("requires Moralis API key for Moralis mode", () => {
    expect(() => loadConfig({ BNB_DATA_PROVIDER: "moralis" })).toThrow("MORALIS_API_KEY is required");
  });
});

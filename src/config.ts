import { z } from "zod";
import { normalizeAddress } from "./utils/address.js";
import type { SupportedChainId } from "./types.js";

const envSchema = z.object({
  BNB_CHAIN_ID: z.coerce.number().default(56),
  BNB_RPC_URL: z.string().url().default("https://bsc-dataseed.binance.org"),
  BNB_DATA_PROVIDER: z.enum(["mock", "moralis"]).default("mock"),
  MORALIS_API_KEY: z.string().optional(),
  SETTLEMENT_TOKEN_ADDRESS: z.string().default("0x0000000000000000000000000000000000000000"),
  SETTLEMENT_TOKEN_DECIMALS: z.coerce.number().int().min(0).max(36).default(18),
  SETTLEMENT_RECIPIENT: z.string().default("0x0000000000000000000000000000000000000000"),
  PAYMENT_MIN_CONFIRMATIONS: z.coerce.number().int().min(0).default(3),
  PAYMENT_PRICE_USD: z.coerce.number().positive().default(0.01),
  PAYMENT_EXPIRY_SECONDS: z.coerce.number().int().positive().default(900),
  PAYMENT_TOKEN_SYMBOL: z.string().default("USDT"),
  X402_HTTP_PORT: z.coerce.number().int().positive().default(4020),
  X402_FACILITATOR_PRIVATE_KEY: z.string().optional(),
  MAX_TEST_PAYMENT_USD: z.coerce.number().positive().default(0.01),
  PAYER_PRIVATE_KEY: z.string().optional(),
  SQLITE_PATH: z.string().default(".onchaindata.sqlite"),
  CACHE_TTL_BALANCES_SECONDS: z.coerce.number().int().positive().default(60),
  CACHE_TTL_TRANSFERS_SECONDS: z.coerce.number().int().positive().default(300),
  CACHE_TTL_NFTS_SECONDS: z.coerce.number().int().positive().default(900)
});

export interface AppConfig {
  chainId: SupportedChainId;
  rpcUrl: string;
  dataProvider: "mock" | "moralis";
  moralisApiKey?: string;
  settlementTokenAddress: `0x${string}`;
  settlementTokenDecimals: number;
  settlementRecipient: `0x${string}`;
  paymentMinConfirmations: number;
  paymentPriceUsd: number;
  paymentExpirySeconds: number;
  paymentTokenSymbol: string;
  x402HttpPort: number;
  x402FacilitatorPrivateKey?: `0x${string}`;
  maxTestPaymentUsd: number;
  payerPrivateKey?: `0x${string}`;
  sqlitePath: string;
  cacheTtls: {
    balancesSeconds: number;
    transfersSeconds: number;
    nftsSeconds: number;
  };
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.parse(env);
  if (parsed.BNB_CHAIN_ID !== 56 && parsed.BNB_CHAIN_ID !== 97) {
    throw new Error("BNB_CHAIN_ID must be 56 or 97");
  }

  if (parsed.BNB_DATA_PROVIDER === "moralis" && !parsed.MORALIS_API_KEY) {
    throw new Error("MORALIS_API_KEY is required when BNB_DATA_PROVIDER=moralis");
  }

  return {
    chainId: parsed.BNB_CHAIN_ID,
    rpcUrl: parsed.BNB_RPC_URL,
    dataProvider: parsed.BNB_DATA_PROVIDER,
    moralisApiKey: parsed.MORALIS_API_KEY,
    settlementTokenAddress: normalizeAddress(parsed.SETTLEMENT_TOKEN_ADDRESS),
    settlementTokenDecimals: parsed.SETTLEMENT_TOKEN_DECIMALS,
    settlementRecipient: normalizeAddress(parsed.SETTLEMENT_RECIPIENT),
    paymentMinConfirmations: parsed.PAYMENT_MIN_CONFIRMATIONS,
    paymentPriceUsd: parsed.PAYMENT_PRICE_USD,
    paymentExpirySeconds: parsed.PAYMENT_EXPIRY_SECONDS,
    paymentTokenSymbol: parsed.PAYMENT_TOKEN_SYMBOL,
    x402HttpPort: parsed.X402_HTTP_PORT,
    x402FacilitatorPrivateKey: parseOptionalPrivateKey(parsed.X402_FACILITATOR_PRIVATE_KEY),
    maxTestPaymentUsd: parsed.MAX_TEST_PAYMENT_USD,
    payerPrivateKey: parseOptionalPrivateKey(parsed.PAYER_PRIVATE_KEY),
    sqlitePath: parsed.SQLITE_PATH,
    cacheTtls: {
      balancesSeconds: parsed.CACHE_TTL_BALANCES_SECONDS,
      transfersSeconds: parsed.CACHE_TTL_TRANSFERS_SECONDS,
      nftsSeconds: parsed.CACHE_TTL_NFTS_SECONDS
    }
  };
}

function parseOptionalPrivateKey(value: string | undefined): `0x${string}` | undefined {
  if (!value) {
    return undefined;
  }

  if (!/^0x[a-fA-F0-9]{64}$/.test(value)) {
    throw new Error("Private keys must be 32-byte hex strings with 0x prefix");
  }

  return value as `0x${string}`;
}

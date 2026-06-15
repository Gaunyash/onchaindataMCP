import "dotenv/config";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import {
  createPublicClient,
  createWalletClient,
  erc20Abi,
  formatEther,
  formatUnits,
  http,
  parseUnits
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc, bscTestnet } from "viem/chains";
import { loadConfig } from "../src/config.js";
import { normalizeAddress } from "../src/utils/address.js";

interface QuoteBody {
  quoteId: string;
  toolName: string;
  amountRaw: string;
  amountFormatted: string;
  currency: string;
  chainId: number;
  tokenAddress: string;
  recipient: string;
  expiresAt: string;
}

const sendEnabled = process.argv.includes("--send");
const config = loadConfig();
const privateKey = process.env.PAYER_PRIVATE_KEY;

if (!privateKey?.startsWith("0x")) {
  throw new Error("Set PAYER_PRIVATE_KEY in .env before running the full E2E test.");
}

const account = privateKeyToAccount(privateKey as `0x${string}`);
const targetWallet = normalizeAddress(getArg("--address") ?? account.address);
const maxPaymentUsd = Number(process.env.MAX_TEST_PAYMENT_USD ?? "0.01");
const maxPaymentRaw = parseUnits(maxPaymentUsd.toFixed(6), config.settlementTokenDecimals);
const chain = config.chainId === 56 ? bsc : bscTestnet;
const transport = http(config.rpcUrl);
const publicClient = createPublicClient({ chain, transport });
const walletClient = createWalletClient({ account, chain, transport });

const client = new Client({
  name: "onchaindata-full-e2e",
  version: "0.1.0"
});

const mcpTransport = new StdioClientTransport({
  command: "npm",
  args: ["run", "dev"],
  cwd: process.cwd(),
  stderr: "pipe",
  env: process.env as Record<string, string>
});

mcpTransport.stderr?.on("data", (chunk) => {
  process.stderr.write(chunk);
});

await client.connect(mcpTransport);

try {
  const quoteResult = await client.callTool({
    name: "get_payment_quote",
    arguments: { toolName: "get_wallet_summary" }
  });
  const quote = requireQuote(parseText(quoteResult));

  assertSameAddress(quote.tokenAddress, config.settlementTokenAddress, "quote token");
  assertSameAddress(quote.recipient, config.settlementRecipient, "quote recipient");
  if (quote.chainId !== config.chainId) {
    throw new Error(`Quote chain ${quote.chainId} does not match configured chain ${config.chainId}.`);
  }

  const amountRaw = BigInt(quote.amountRaw);
  if (amountRaw > maxPaymentRaw) {
    throw new Error(`Refusing to pay ${quote.amountFormatted} ${quote.currency}; MAX_TEST_PAYMENT_USD is ${maxPaymentUsd}.`);
  }

  const [bnbBalance, tokenBalance] = await Promise.all([
    publicClient.getBalance({ address: account.address }),
    publicClient.readContract({
      address: config.settlementTokenAddress,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [account.address]
    })
  ]);

  console.log("payer:", account.address);
  console.log("target_wallet:", targetWallet);
  console.log("bnb_balance:", formatEther(bnbBalance));
  console.log(`${quote.currency.toLowerCase()}_balance:`, formatUnits(tokenBalance, config.settlementTokenDecimals));
  console.log("quote:", {
    quoteId: quote.quoteId,
    amount: `${quote.amountFormatted} ${quote.currency}`,
    token: quote.tokenAddress,
    recipient: quote.recipient,
    expiresAt: quote.expiresAt
  });

  if (tokenBalance < amountRaw) {
    throw new Error(`Insufficient ${quote.currency}; need ${quote.amountFormatted}.`);
  }

  if (!sendEnabled) {
    console.log("dry_run: pass --send to broadcast the payment and complete the paid MCP call.");
    process.exitCode = 0;
  } else {
    const hash = await walletClient.writeContract({
      address: config.settlementTokenAddress,
      abi: erc20Abi,
      functionName: "transfer",
      args: [config.settlementRecipient, amountRaw]
    });
    console.log("payment_tx:", hash);

    const receipt = await publicClient.waitForTransactionReceipt({
      hash,
      confirmations: config.paymentMinConfirmations
    });
    console.log("payment_receipt:", {
      status: receipt.status,
      blockNumber: receipt.blockNumber.toString()
    });

    const summaryResult = await client.callTool({
      name: "get_wallet_summary",
      arguments: {
        address: targetWallet,
        payment: {
          txHash: hash,
          quoteId: quote.quoteId,
          payer: account.address
        }
      }
    });
    console.log("paid_wallet_summary:", parseText(summaryResult));
  }
} finally {
  await client.close();
}

function getArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

function parseText(result: unknown): unknown {
  const content =
    typeof result === "object" && result !== null && "content" in result
      ? (result as { content?: Array<{ type: string; text?: string }> }).content
      : undefined;
  const text = content?.find((item) => item.type === "text")?.text;
  if (!text) {
    return result;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function requireQuote(value: unknown): QuoteBody {
  if (
    typeof value !== "object" ||
    value === null ||
    !("quoteId" in value) ||
    !("amountRaw" in value) ||
    !("tokenAddress" in value) ||
    !("recipient" in value)
  ) {
    throw new Error("MCP server did not return a usable payment quote.");
  }

  return value as QuoteBody;
}

function assertSameAddress(actual: string, expected: string, label: string): void {
  if (normalizeAddress(actual).toLowerCase() !== normalizeAddress(expected).toLowerCase()) {
    throw new Error(`${label} mismatch: ${actual} != ${expected}`);
  }
}

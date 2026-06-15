import "dotenv/config";
import { spawn } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { decodePaymentRequiredHeader } from "@x402/core/http";
import { toClientEvmSigner } from "@x402/evm";
import {
  createPermit2ApprovalTx,
  getPermit2AllowanceReadParams,
  registerExactEvmScheme
} from "@x402/evm/exact/client";
import {
  createPublicClient,
  createWalletClient,
  formatEther,
  formatUnits,
  http,
  parseUnits,
  publicActions
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc, bscTestnet } from "viem/chains";
import { loadConfig } from "../src/config.js";

const sendEnabled = process.argv.includes("--send");
const config = loadConfig();

if (!config.payerPrivateKey) {
  throw new Error("PAYER_PRIVATE_KEY is required for x402 HTTP E2E.");
}

if (!config.x402FacilitatorPrivateKey) {
  throw new Error("X402_FACILITATOR_PRIVATE_KEY is required for x402 HTTP E2E.");
}

const chain = config.chainId === 56 ? bsc : bscTestnet;
const account = privateKeyToAccount(config.payerPrivateKey);
const publicClient = createPublicClient({ chain, transport: http(config.rpcUrl) });
const walletClient = createWalletClient({
  account,
  chain,
  transport: http(config.rpcUrl)
}).extend(publicActions);
const maxPaymentRaw = parseUnits(config.maxTestPaymentUsd.toFixed(6), config.settlementTokenDecimals);
const targetAddress = getArg("--address") ?? account.address;
const baseUrl = `http://127.0.0.1:${config.x402HttpPort}`;
const resourceUrl = `${baseUrl}/x402/wallet-summary?address=${targetAddress}`;

const server = spawn(process.execPath, [
  "--require",
  "./node_modules/tsx/dist/preflight.cjs",
  "--import",
  "./node_modules/tsx/dist/loader.mjs",
  "src/http.ts"
], {
  cwd: process.cwd(),
  env: process.env,
  stdio: ["ignore", "pipe", "pipe"],
  detached: true
});

server.stdout.on("data", (chunk) => process.stdout.write(chunk));
server.stderr.on("data", (chunk) => process.stderr.write(chunk));

try {
  await waitForHealth(`${baseUrl}/health`);
  const first = await fetch(resourceUrl);
  console.log("initial_status:", first.status);
  if (first.status !== 402) {
    throw new Error(`Expected initial 402 response, got ${first.status}.`);
  }

  const paymentRequiredHeader = first.headers.get("payment-required") ?? first.headers.get("x-payment-required");
  if (!paymentRequiredHeader) {
    throw new Error("Missing x402 payment-required header.");
  }

  const paymentRequired = decodePaymentRequiredHeader(paymentRequiredHeader);
  const selected = paymentRequired.accepts[0];
  const amountRaw = BigInt(selected.amount);
  console.log("payment_required:", {
    x402Version: paymentRequired.x402Version,
    scheme: selected.scheme,
    network: selected.network,
    amount: selected.amount,
    asset: selected.asset,
    payTo: selected.payTo
  });

  if (amountRaw > maxPaymentRaw) {
    throw new Error(`Refusing x402 payment above MAX_TEST_PAYMENT_USD=${config.maxTestPaymentUsd}.`);
  }

  const [bnbBalance, tokenBalance, allowance] = await Promise.all([
    publicClient.getBalance({ address: account.address }),
    publicClient.readContract({
      address: config.settlementTokenAddress,
      abi: [
        {
          type: "function",
          name: "balanceOf",
          stateMutability: "view",
          inputs: [{ name: "account", type: "address" }],
          outputs: [{ name: "", type: "uint256" }]
        }
      ],
      functionName: "balanceOf",
      args: [account.address]
    }),
    publicClient.readContract(
      getPermit2AllowanceReadParams({
        tokenAddress: config.settlementTokenAddress,
        ownerAddress: account.address
      })
    )
  ]);

  console.log("payer:", account.address);
  console.log("bnb_balance:", formatEther(bnbBalance));
  console.log(`${config.paymentTokenSymbol.toLowerCase()}_balance:`, formatUnits(tokenBalance, config.settlementTokenDecimals));
  console.log("permit2_allowance:", formatUnits(allowance, config.settlementTokenDecimals));

  if (tokenBalance < amountRaw) {
    throw new Error(`Insufficient ${config.paymentTokenSymbol}; need ${formatUnits(amountRaw, config.settlementTokenDecimals)}.`);
  }

  if (!sendEnabled) {
    console.log("dry_run: pass --send to approve Permit2 if needed, sign official x402 payload, settle, and fetch paid data.");
    process.exitCode = 0;
  } else {
    if (allowance < amountRaw) {
      const approval = createPermit2ApprovalTx(config.settlementTokenAddress);
      const approvalHash = await walletClient.sendTransaction({
        account,
        chain,
        to: approval.to,
        data: approval.data
      });
      console.log("permit2_approval_tx:", approvalHash);
      const approvalReceipt = await publicClient.waitForTransactionReceipt({
        hash: approvalHash,
        confirmations: config.paymentMinConfirmations
      });
      console.log("permit2_approval_receipt:", {
        status: approvalReceipt.status,
        blockNumber: approvalReceipt.blockNumber.toString()
      });
    }

    const client = new x402Client();
    registerExactEvmScheme(client, {
      signer: toClientEvmSigner(account, publicClient),
      networks: [`eip155:${config.chainId}`],
      schemeOptions: {
        [config.chainId]: {
          rpcUrl: config.rpcUrl
        }
      }
    });
    const httpClient = new x402HTTPClient(client);
    const paymentPayload = await httpClient.createPaymentPayload(paymentRequired);
    const headers = httpClient.encodePaymentSignatureHeader(paymentPayload);
    const paidResponse = await fetch(resourceUrl, { headers });
    const parsed = await httpClient.processResponse(paidResponse);

    console.log("paid_status:", paidResponse.status);
    console.log("payment_status:", parsed.paymentStatus);
    console.log("payment_header:", parsed.header);
    console.log("paid_body:", parsed.body);

    if (paidResponse.status !== 200 || parsed.paymentStatus !== "settled") {
      throw new Error("Official x402 payment did not settle successfully.");
    }
  }
} finally {
  if (server.pid) {
    try {
      process.kill(-server.pid, "SIGTERM");
    } catch {
      server.kill("SIGTERM");
    }
  }
  await sleep(500);
}

function getArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
}

async function waitForHealth(url: string): Promise<void> {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) {
        console.log("health:", await response.json());
        return;
      }
    } catch {
      // Wait for the server to bind.
    }

    await sleep(500);
  }

  throw new Error("Timed out waiting for x402 HTTP server health endpoint.");
}

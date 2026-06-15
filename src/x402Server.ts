import cors from "cors";
import express from "express";
import { x402Facilitator } from "@x402/core/facilitator";
import type { SupportedResponse } from "@x402/core/types";
import type { FacilitatorClient } from "@x402/core/server";
import { paymentMiddlewareFromConfig } from "@x402/express";
import { registerExactEvmScheme as registerExactEvmFacilitatorScheme } from "@x402/evm/exact/facilitator";
import { ExactEvmScheme as ExactEvmResourceScheme } from "@x402/evm/exact/server";
import { createWalletClient, http, publicActions, walletActions } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { bsc, bscTestnet } from "viem/chains";
import type { AppConfig } from "./config.js";
import { createWalletDataProvider } from "./data/index.js";
import type { AppStore } from "./storage/store.js";
import { normalizeAddress } from "./utils/address.js";
import { usdToRawAmount } from "./utils/format.js";

function x402Network(config: AppConfig): `eip155:${number}` {
  return `eip155:${config.chainId}`;
}

export function createX402HttpApp(config: AppConfig, store: AppStore) {
  if (!config.x402FacilitatorPrivateKey) {
    throw new Error("X402_FACILITATOR_PRIVATE_KEY is required for the self-hosted x402 HTTP server.");
  }

  const app = express();
  app.use(cors());
  app.use(express.json());

  const chain = config.chainId === 56 ? bsc : bscTestnet;
  const network = x402Network(config);
  const facilitatorAccount = privateKeyToAccount(config.x402FacilitatorPrivateKey);
  const facilitatorClient = createWalletClient({
    account: facilitatorAccount,
    chain,
    transport: http(config.rpcUrl)
  })
    .extend(publicActions)
    .extend(walletActions);
  const facilitatorSigner = {
    address: facilitatorAccount.address,
    getAddresses: () => [facilitatorAccount.address] as const,
    readContract: (args: Parameters<typeof facilitatorClient.readContract>[0]) => facilitatorClient.readContract(args),
    verifyTypedData: (args: Parameters<typeof facilitatorClient.verifyTypedData>[0]) =>
      facilitatorClient.verifyTypedData(args),
    writeContract: (args: Parameters<typeof facilitatorClient.writeContract>[0]) =>
      facilitatorClient.writeContract(args),
    sendTransaction: (args: Parameters<typeof facilitatorClient.sendTransaction>[0]) =>
      facilitatorClient.sendTransaction(args),
    waitForTransactionReceipt: (args: Parameters<typeof facilitatorClient.waitForTransactionReceipt>[0]) =>
      facilitatorClient.waitForTransactionReceipt(args),
    getCode: (args: Parameters<typeof facilitatorClient.getCode>[0]) => facilitatorClient.getCode(args)
  };
  const facilitator = registerExactEvmFacilitatorScheme(new x402Facilitator(), {
    signer: facilitatorSigner as never,
    networks: network
  });
  const facilitatorClientAdapter: FacilitatorClient = {
    verify: (paymentPayload: Parameters<typeof facilitator.verify>[0], requirements: Parameters<typeof facilitator.verify>[1]) =>
      facilitator.verify(paymentPayload, requirements),
    settle: (paymentPayload: Parameters<typeof facilitator.settle>[0], requirements: Parameters<typeof facilitator.settle>[1]) =>
      facilitator.settle(paymentPayload, requirements),
    getSupported: async () => facilitator.getSupported() as SupportedResponse
  };

  const amountRaw = usdToRawAmount(config.paymentPriceUsd, config.settlementTokenDecimals);
  const resourceScheme = new ExactEvmResourceScheme();
  const dataProvider = createWalletDataProvider(config, store);
  const middleware = paymentMiddlewareFromConfig(
    {
      "/x402/wallet-summary": {
        accepts: {
          scheme: "exact",
          network,
          payTo: config.settlementRecipient,
          price: {
            amount: amountRaw,
            asset: config.settlementTokenAddress,
            extra: {
              assetTransferMethod: "permit2"
            }
          },
          maxTimeoutSeconds: config.paymentExpirySeconds,
          extra: {
            assetTransferMethod: "permit2"
          }
        },
        description: "Paid BNB Chain wallet summary",
        mimeType: "application/json",
        serviceName: "OnchainData MCP",
        unpaidResponseBody: () => ({
          contentType: "application/json",
          body: {
            error: "x402 payment required",
            network,
            amountRaw,
            amountFormatted: config.paymentPriceUsd.toFixed(2),
            tokenAddress: config.settlementTokenAddress,
            recipient: config.settlementRecipient
          }
        }),
        settlementFailedResponseBody: (_context, settleResult) => ({
          contentType: "application/json",
          body: {
            error: "x402 settlement failed",
            reason: settleResult.errorReason,
            message: settleResult.errorMessage
          }
        })
      }
    },
    facilitatorClientAdapter,
    [{ network, server: resourceScheme }],
    undefined,
    undefined,
    true
  );

  app.get("/health", (_req, res) => {
    res.json({
      status: "ok",
      chainId: config.chainId,
      network,
      settlementToken: config.settlementTokenAddress,
      settlementRecipient: config.settlementRecipient,
      facilitator: facilitatorAccount.address
    });
  });

  app.get("/x402/supported", (_req, res) => {
    res.json(facilitator.getSupported());
  });

  app.get("/x402/wallet-summary", middleware, async (req, res, next) => {
    try {
      const address = normalizeAddress(String(req.query.address ?? ""));
      const [balances, transfers, nfts] = await Promise.all([
        dataProvider.getBalances(address, config.chainId),
        dataProvider.getTokenTransfers(address, config.chainId, 10),
        dataProvider.getNftHoldings(address, config.chainId, 5)
      ]);
      const nftCollectionCount = new Set(nfts.map((nft) => nft.contractAddress.toLowerCase())).size;

      res.type("application/json").send(JSON.stringify({
        address,
        chainId: config.chainId,
        totalValueUsd: balances.totalValueUsd,
        native: balances.native,
        topAssets: [...balances.tokens]
          .sort((left, right) => (right.valueUsd ?? 0) - (left.valueUsd ?? 0))
          .slice(0, 10),
        recentTransfers: transfers,
        nftCollectionCount,
        nftSamples: nfts,
        defiPositions: [],
        governanceActivity: [],
        updatedAt: new Date().toISOString()
      }, jsonReplacer));
    } catch (error) {
      next(error);
    }
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const message = error instanceof Error ? error.message : String(error);
    res.status(500).json({ error: message });
  });

  return app;
}

function jsonReplacer(_key: string, value: unknown) {
  return typeof value === "bigint" ? value.toString() : value;
}

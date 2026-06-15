import type { AppConfig } from "./config.js";
import type { WalletDataProvider } from "./data/provider.js";
import type { PaymentService } from "./payments/service.js";
import { PaymentRequiredError } from "./payments/service.js";
import type { PaymentProof, SupportedChainId, WalletSummary } from "./types.js";
import { normalizeAddress } from "./utils/address.js";

export interface ToolContext {
  config: AppConfig;
  dataProvider: WalletDataProvider;
  payments: PaymentService;
}

export function toolResponse(value: unknown) {
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify(value, bigintJsonReplacer, 2)
      }
    ]
  };
}

export async function withPayment<T>(
  context: ToolContext,
  toolName: string,
  payment: PaymentProof | undefined,
  handler: () => Promise<T>
) {
  try {
    await context.payments.requirePayment(toolName, payment);
    return toolResponse(await handler());
  } catch (error) {
    if (error instanceof PaymentRequiredError) {
      return toolResponse(error.requirement);
    }

    throw error;
  }
}

export function getSupportedChains(context: ToolContext) {
  return toolResponse({
    chains: [
      {
        chainId: 56,
        name: "BNB Smart Chain Mainnet",
        nativeCurrency: "BNB",
        active: context.config.chainId === 56
      },
      {
        chainId: 97,
        name: "BNB Smart Chain Testnet",
        nativeCurrency: "tBNB",
        active: context.config.chainId === 97
      }
    ]
  });
}

export function getPaymentQuote(context: ToolContext, toolName: string) {
  return toolResponse(context.payments.createQuote(toolName));
}

export async function getWalletBalances(
  context: ToolContext,
  args: { address: string; chainId?: SupportedChainId; payment?: PaymentProof }
) {
  const toolName = "get_wallet_balances";
  return withPayment(context, toolName, args.payment, async () =>
    context.dataProvider.getBalances(normalizeAddress(args.address), args.chainId ?? context.config.chainId)
  );
}

export async function getTokenTransfers(
  context: ToolContext,
  args: { address: string; chainId?: SupportedChainId; limit?: number; payment?: PaymentProof }
) {
  const toolName = "get_token_transfers";
  return withPayment(context, toolName, args.payment, async () =>
    context.dataProvider.getTokenTransfers(
      normalizeAddress(args.address),
      args.chainId ?? context.config.chainId,
      args.limit ?? 25
    )
  );
}

export async function getNftHoldings(
  context: ToolContext,
  args: { address: string; chainId?: SupportedChainId; limit?: number; payment?: PaymentProof }
) {
  const toolName = "get_nft_holdings";
  return withPayment(context, toolName, args.payment, async () =>
    context.dataProvider.getNftHoldings(
      normalizeAddress(args.address),
      args.chainId ?? context.config.chainId,
      args.limit ?? 25
    )
  );
}

export async function getWalletSummary(
  context: ToolContext,
  args: {
    address: string;
    chainId?: SupportedChainId;
    transferLimit?: number;
    nftSampleLimit?: number;
    payment?: PaymentProof;
  }
) {
  const toolName = "get_wallet_summary";
  return withPayment(context, toolName, args.payment, async (): Promise<WalletSummary> => {
    const address = normalizeAddress(args.address);
    const chainId = args.chainId ?? context.config.chainId;
    const [balances, transfers, nfts] = await Promise.all([
      context.dataProvider.getBalances(address, chainId),
      context.dataProvider.getTokenTransfers(address, chainId, args.transferLimit ?? 10),
      context.dataProvider.getNftHoldings(address, chainId, args.nftSampleLimit ?? 5)
    ]);

    const collectionCount = new Set(nfts.map((nft) => nft.contractAddress.toLowerCase())).size;

    return {
      address,
      chainId,
      totalValueUsd: balances.totalValueUsd,
      native: balances.native,
      topAssets: [...balances.tokens]
        .sort((left, right) => (right.valueUsd ?? 0) - (left.valueUsd ?? 0))
        .slice(0, 10),
      recentTransfers: transfers,
      nftCollectionCount: collectionCount,
      nftSamples: nfts,
      defiPositions: [],
      governanceActivity: [],
      updatedAt: new Date().toISOString()
    };
  });
}

function bigintJsonReplacer(_key: string, value: unknown) {
  return typeof value === "bigint" ? value.toString() : value;
}

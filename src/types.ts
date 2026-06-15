export type SupportedChainId = 56 | 97;

export type PaymentStatus = "free" | "required" | "verified";

export interface PaymentProof {
  txHash: string;
  quoteId: string;
  payer?: string;
}

export interface PaymentRequirement {
  status: "payment_required";
  quoteId: string;
  toolName: string;
  amountRaw: string;
  amountFormatted: string;
  currency: string;
  chainId: SupportedChainId;
  tokenAddress: `0x${string}`;
  recipient: `0x${string}`;
  expiresAt: string;
  instructions: string;
}

export interface NativeBalance {
  chainId: SupportedChainId;
  symbol: "BNB";
  balanceRaw: string;
  balanceFormatted: string;
  priceUsd: number | null;
  valueUsd: number | null;
}

export interface TokenBalance {
  chainId: SupportedChainId;
  contractAddress: `0x${string}`;
  symbol: string;
  name: string;
  decimals: number;
  balanceRaw: string;
  balanceFormatted: string;
  priceUsd: number | null;
  valueUsd: number | null;
}

export interface WalletBalances {
  address: `0x${string}`;
  chainId: SupportedChainId;
  native: NativeBalance;
  tokens: TokenBalance[];
  totalValueUsd: number | null;
  updatedAt: string;
}

export interface TokenTransfer {
  chainId: SupportedChainId;
  txHash: `0x${string}`;
  blockNumber: bigint;
  timestamp: string | null;
  from: `0x${string}`;
  to: `0x${string}`;
  direction: "in" | "out" | "self" | "unknown";
  asset: {
    contractAddress: `0x${string}`;
    symbol: string;
    name: string;
    decimals: number;
  };
  amountRaw: string;
  amountFormatted: string;
  valueUsd: number | null;
}

export interface NftHolding {
  chainId: SupportedChainId;
  contractAddress: `0x${string}`;
  tokenId: string;
  standard: "ERC721" | "ERC1155" | "unknown";
  collectionName: string | null;
  name: string | null;
  imageUrl: string | null;
  metadataUrl: string | null;
}

export interface WalletSummary {
  address: `0x${string}`;
  chainId: SupportedChainId;
  totalValueUsd: number | null;
  native: NativeBalance;
  topAssets: TokenBalance[];
  recentTransfers: TokenTransfer[];
  nftCollectionCount: number;
  nftSamples: NftHolding[];
  defiPositions: [];
  governanceActivity: [];
  updatedAt: string;
}

export interface PaymentQuote {
  quoteId: string;
  toolName: string;
  amountRaw: string;
  amountFormatted: string;
  currency: string;
  chainId: SupportedChainId;
  tokenAddress: `0x${string}`;
  recipient: `0x${string}`;
  expiresAt: string;
}

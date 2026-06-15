import type { NftHolding, SupportedChainId, TokenTransfer, WalletBalances } from "../types.js";
import { normalizeAddress } from "../utils/address.js";

const sampleToken = normalizeAddress("0x55d398326f99059ff775485246999027b3197955");
const sampleNft = normalizeAddress("0x0e09fabb73bd3ade0a17ecc321fd13a19e81ce82");

export class MockBnbDataProvider {
  async getBalances(address: `0x${string}`, chainId: SupportedChainId): Promise<WalletBalances> {
    return {
      address,
      chainId,
      native: {
        chainId,
        symbol: "BNB",
        balanceRaw: "2500000000000000000",
        balanceFormatted: "2.5",
        priceUsd: 600,
        valueUsd: 1500
      },
      tokens: [
        {
          chainId,
          contractAddress: sampleToken,
          symbol: "USDT",
          name: "Tether USD",
          decimals: 18,
          balanceRaw: "1250000000000000000000",
          balanceFormatted: "1250",
          priceUsd: 1,
          valueUsd: 1250
        }
      ],
      totalValueUsd: 2750,
      updatedAt: new Date().toISOString()
    };
  }

  async getTokenTransfers(
    address: `0x${string}`,
    chainId: SupportedChainId,
    limit: number
  ): Promise<TokenTransfer[]> {
    const normalized = normalizeAddress(address);
    const transfers: TokenTransfer[] = [
      {
        chainId,
        txHash: "0x1111111111111111111111111111111111111111111111111111111111111111",
        blockNumber: 41234567n,
        timestamp: new Date(Date.now() - 60_000).toISOString(),
        from: normalizeAddress("0x000000000000000000000000000000000000dEaD"),
        to: normalized,
        direction: "in",
        asset: {
          contractAddress: sampleToken,
          symbol: "USDT",
          name: "Tether USD",
          decimals: 18
        },
        amountRaw: "100000000000000000000",
        amountFormatted: "100",
        valueUsd: 100
      }
    ];

    return transfers.slice(0, limit);
  }

  async getNftHoldings(
    address: `0x${string}`,
    chainId: SupportedChainId,
    limit: number
  ): Promise<NftHolding[]> {
    const holdings: NftHolding[] = [
      {
        chainId,
        contractAddress: sampleNft,
        tokenId: "1",
        standard: "ERC721",
        collectionName: "Mock BNB Collection",
        name: "Mock NFT #1",
        imageUrl: "https://example.com/mock-nft.png",
        metadataUrl: "https://example.com/mock-nft.json"
      }
    ];

    return holdings.slice(0, limit);
  }
}

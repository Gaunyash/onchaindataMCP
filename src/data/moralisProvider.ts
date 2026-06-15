import type { NftHolding, SupportedChainId, TokenBalance, TokenTransfer, WalletBalances } from "../types.js";
import { normalizeAddress } from "../utils/address.js";
import { rawToFormatted, sumNullable } from "../utils/format.js";

interface MoralisOptions {
  apiKey: string;
}

function moralisChain(chainId: SupportedChainId): "bsc" | "bsc testnet" {
  return chainId === 56 ? "bsc" : "bsc testnet";
}

export class MoralisBnbDataProvider {
  constructor(private readonly options: MoralisOptions) {}

  async getBalances(address: `0x${string}`, chainId: SupportedChainId): Promise<WalletBalances> {
    const [native, tokens] = await Promise.all([
      this.request<{ balance: string }>(`/${address}/balance`, { chain: moralisChain(chainId) }),
      this.request<MoralisTokenBalance[]>(`/${address}/erc20`, { chain: moralisChain(chainId) })
    ]);

    const nativeBalanceFormatted = rawToFormatted(native.balance ?? "0", 18);
    const tokenBalances = tokens.map((token): TokenBalance => {
      const decimals = Number(token.decimals ?? 18);
      const balanceFormatted = rawToFormatted(token.balance ?? "0", decimals);
      const priceUsd = nullableNumber(token.usd_price);
      const valueUsd = nullableNumber(token.usd_value);

      return {
        chainId,
        contractAddress: normalizeAddress(token.token_address),
        symbol: token.symbol ?? "UNKNOWN",
        name: token.name ?? "Unknown Token",
        decimals,
        balanceRaw: token.balance ?? "0",
        balanceFormatted,
        priceUsd,
        valueUsd
      };
    });

    return {
      address,
      chainId,
      native: {
        chainId,
        symbol: "BNB",
        balanceRaw: native.balance ?? "0",
        balanceFormatted: nativeBalanceFormatted,
        priceUsd: null,
        valueUsd: null
      },
      tokens: tokenBalances,
      totalValueUsd: sumNullable(tokenBalances.map((token) => token.valueUsd)),
      updatedAt: new Date().toISOString()
    };
  }

  async getTokenTransfers(
    address: `0x${string}`,
    chainId: SupportedChainId,
    limit: number
  ): Promise<TokenTransfer[]> {
    const response = await this.request<MoralisTransferResponse>(`/${address}/erc20/transfers`, {
      chain: moralisChain(chainId),
      limit: String(limit)
    });

    return response.result.map((transfer): TokenTransfer => {
      const from = normalizeAddress(transfer.from_address);
      const to = normalizeAddress(transfer.to_address);
      const direction =
        from.toLowerCase() === address.toLowerCase() && to.toLowerCase() === address.toLowerCase()
          ? "self"
          : from.toLowerCase() === address.toLowerCase()
            ? "out"
            : to.toLowerCase() === address.toLowerCase()
              ? "in"
              : "unknown";
      const decimals = Number(transfer.token_decimals ?? 18);

      return {
        chainId,
        txHash: transfer.transaction_hash as `0x${string}`,
        blockNumber: BigInt(transfer.block_number),
        timestamp: transfer.block_timestamp ?? null,
        from,
        to,
        direction,
        asset: {
          contractAddress: normalizeAddress(transfer.address),
          symbol: transfer.token_symbol ?? "UNKNOWN",
          name: transfer.token_name ?? "Unknown Token",
          decimals
        },
        amountRaw: transfer.value,
        amountFormatted: rawToFormatted(transfer.value, decimals),
        valueUsd: nullableNumber(transfer.value_decimal_usd)
      };
    });
  }

  async getNftHoldings(
    address: `0x${string}`,
    chainId: SupportedChainId,
    limit: number
  ): Promise<NftHolding[]> {
    const response = await this.request<MoralisNftResponse>(`/${address}/nft`, {
      chain: moralisChain(chainId),
      limit: String(limit),
      normalizeMetadata: "true",
      media_items: "false"
    });

    return response.result.map((nft): NftHolding => ({
      chainId,
      contractAddress: normalizeAddress(nft.token_address),
      tokenId: nft.token_id,
      standard: normalizeNftStandard(nft.contract_type),
      collectionName: nft.name ?? null,
      name: nft.normalized_metadata?.name ?? nft.name ?? null,
      imageUrl: nft.normalized_metadata?.image ?? null,
      metadataUrl: nft.token_uri ?? null
    }));
  }

  private async request<T>(path: string, query: Record<string, string>): Promise<T> {
    const url = new URL(`https://deep-index.moralis.io/api/v2.2${path}`);
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, value);
    }

    const response = await fetch(url, {
      headers: {
        accept: "application/json",
        "X-API-Key": this.options.apiKey
      }
    });

    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Moralis request failed: ${response.status} ${body}`);
    }

    return (await response.json()) as T;
  }
}

interface MoralisTokenBalance {
  token_address: string;
  symbol?: string;
  name?: string;
  decimals?: string | number;
  balance?: string;
  usd_price?: string | number | null;
  usd_value?: string | number | null;
}

interface MoralisTransferResponse {
  result: Array<{
    transaction_hash: string;
    address: string;
    block_number: string | number;
    block_timestamp?: string;
    from_address: string;
    to_address: string;
    value: string;
    token_name?: string;
    token_symbol?: string;
    token_decimals?: string | number;
    value_decimal_usd?: string | number | null;
  }>;
}

interface MoralisNftResponse {
  result: Array<{
    token_address: string;
    token_id: string;
    contract_type?: string;
    name?: string;
    token_uri?: string;
    normalized_metadata?: {
      name?: string;
      image?: string;
    };
  }>;
}

function nullableNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeNftStandard(value: string | undefined): "ERC721" | "ERC1155" | "unknown" {
  if (value === "ERC721" || value === "ERC1155") {
    return value;
  }

  return "unknown";
}

import type { AppConfig } from "../config.js";
import type { AppStore } from "../storage/store.js";
import type { NftHolding, SupportedChainId, TokenTransfer, WalletBalances } from "../types.js";
import type { WalletDataProvider } from "./provider.js";

export class CachedWalletDataProvider implements WalletDataProvider {
  constructor(
    private readonly provider: WalletDataProvider,
    private readonly store: AppStore,
    private readonly config: AppConfig
  ) {}

  async getBalances(address: `0x${string}`, chainId: SupportedChainId): Promise<WalletBalances> {
    const key = `balances:${chainId}:${address.toLowerCase()}`;
    const cached = this.store.getCache<WalletBalances>(key);
    if (cached) {
      return cached;
    }

    const value = await this.provider.getBalances(address, chainId);
    this.store.setCache(key, value, this.config.cacheTtls.balancesSeconds);
    return value;
  }

  async getTokenTransfers(
    address: `0x${string}`,
    chainId: SupportedChainId,
    limit: number
  ): Promise<TokenTransfer[]> {
    const key = `transfers:${chainId}:${address.toLowerCase()}:${limit}`;
    const cached = this.store.getCache<TokenTransfer[]>(key);
    if (cached) {
      return cached.map((transfer) => ({ ...transfer, blockNumber: BigInt(transfer.blockNumber) }));
    }

    const value = await this.provider.getTokenTransfers(address, chainId, limit);
    this.store.setCache(
      key,
      value.map((transfer) => ({ ...transfer, blockNumber: transfer.blockNumber.toString() })),
      this.config.cacheTtls.transfersSeconds
    );
    return value;
  }

  async getNftHoldings(address: `0x${string}`, chainId: SupportedChainId, limit: number): Promise<NftHolding[]> {
    const key = `nfts:${chainId}:${address.toLowerCase()}:${limit}`;
    const cached = this.store.getCache<NftHolding[]>(key);
    if (cached) {
      return cached;
    }

    const value = await this.provider.getNftHoldings(address, chainId, limit);
    this.store.setCache(key, value, this.config.cacheTtls.nftsSeconds);
    return value;
  }
}

import type { NftHolding, SupportedChainId, TokenTransfer, WalletBalances } from "../types.js";

export interface WalletDataProvider {
  getBalances(address: `0x${string}`, chainId: SupportedChainId): Promise<WalletBalances>;
  getTokenTransfers(
    address: `0x${string}`,
    chainId: SupportedChainId,
    limit: number
  ): Promise<TokenTransfer[]>;
  getNftHoldings(address: `0x${string}`, chainId: SupportedChainId, limit: number): Promise<NftHolding[]>;
}

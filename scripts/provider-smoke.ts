import "dotenv/config";
import { loadConfig } from "../src/config.js";
import { createWalletDataProvider } from "../src/data/index.js";
import { MemoryStore } from "../src/storage/store.js";
import { normalizeAddress } from "../src/utils/address.js";

const address = normalizeAddress(process.argv[2] ?? "0x0000000000000000000000000000000000000000");
const config = loadConfig();
const provider = createWalletDataProvider(config, new MemoryStore());

const balances = await provider.getBalances(address, config.chainId);
const transfers = await provider.getTokenTransfers(address, config.chainId, 3);
const nfts = await provider.getNftHoldings(address, config.chainId, 3);

console.log(
  JSON.stringify(
    {
      provider: config.dataProvider,
      chainId: config.chainId,
      address,
      nativeBalance: balances.native.balanceFormatted,
      tokenCount: balances.tokens.length,
      transferCount: transfers.length,
      nftCount: nfts.length,
      updatedAt: balances.updatedAt
    },
    null,
    2
  )
);

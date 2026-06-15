import type { AppConfig } from "../config.js";
import type { AppStore } from "../storage/store.js";
import { CachedWalletDataProvider } from "./cachedProvider.js";
import { MockBnbDataProvider } from "./mockProvider.js";
import { MoralisBnbDataProvider } from "./moralisProvider.js";
import type { WalletDataProvider } from "./provider.js";

export function createWalletDataProvider(config: AppConfig, store: AppStore): WalletDataProvider {
  const provider =
    config.dataProvider === "moralis"
      ? new MoralisBnbDataProvider({ apiKey: config.moralisApiKey ?? "" })
      : new MockBnbDataProvider();

  return new CachedWalletDataProvider(provider, store, config);
}

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { AppConfig } from "./config.js";
import { createWalletDataProvider } from "./data/index.js";
import { PaymentService } from "./payments/service.js";
import {
  nftHoldingsSchema,
  paymentQuoteSchema,
  tokenTransfersSchema,
  walletBalancesSchema,
  walletSummarySchema
} from "./schemas.js";
import type { AppStore } from "./storage/store.js";
import {
  getNftHoldings,
  getPaymentQuote,
  getSupportedChains,
  getTokenTransfers,
  getWalletBalances,
  getWalletSummary,
  type ToolContext
} from "./tools.js";

export function createOnchainDataServer(config: AppConfig, store: AppStore): McpServer {
  const server = new McpServer({
    name: "onchaindata-bnb",
    version: "0.1.0"
  });

  const context: ToolContext = {
    config,
    dataProvider: createWalletDataProvider(config, store),
    payments: new PaymentService(config, store)
  };

  server.registerTool(
    "get_supported_chains",
    {
      title: "Get Supported BNB Chains",
      description: "Returns BNB Smart Chain networks supported by this MCP server.",
      inputSchema: {}
    },
    async () => getSupportedChains(context)
  );

  server.registerTool(
    "get_payment_quote",
    {
      title: "Get Payment Quote",
      description: "Returns x402-style BNB Chain stablecoin settlement instructions for a paid tool.",
      inputSchema: paymentQuoteSchema
    },
    async (args) => getPaymentQuote(context, args.toolName)
  );

  server.registerTool(
    "get_wallet_balances",
    {
      title: "Get Wallet Balances",
      description: "Returns native BNB and BEP-20 balances for a wallet.",
      inputSchema: walletBalancesSchema
    },
    async (args) => getWalletBalances(context, args)
  );

  server.registerTool(
    "get_token_transfers",
    {
      title: "Get Token Transfers",
      description: "Returns recent BEP-20 token transfers for a wallet.",
      inputSchema: tokenTransfersSchema
    },
    async (args) => getTokenTransfers(context, args)
  );

  server.registerTool(
    "get_nft_holdings",
    {
      title: "Get NFT Holdings",
      description: "Returns NFT holdings for a wallet on BNB Chain.",
      inputSchema: nftHoldingsSchema
    },
    async (args) => getNftHoldings(context, args)
  );

  server.registerTool(
    "get_wallet_summary",
    {
      title: "Get Wallet Summary",
      description: "Returns a compact wallet intelligence summary combining balances, transfers, and NFTs.",
      inputSchema: walletSummarySchema
    },
    async (args) => getWalletSummary(context, args)
  );

  return server;
}

# OnchainData MCP

An MCP-compatible BNB Chain wallet intelligence server. It exposes normalized wallet balances, token transfers, NFT holdings, and high-level wallet summaries to AI agents, with x402-style stablecoin payment enforcement for paid tools.

## MVP Tools

- `get_supported_chains` - free metadata for supported BNB Chain networks
- `get_payment_quote` - free price and settlement instructions for a paid tool
- `get_wallet_balances` - paid native BNB and BEP-20 balances
- `get_token_transfers` - paid BEP-20 transfer history
- `get_nft_holdings` - paid NFT holdings
- `get_wallet_summary` - paid combined portfolio summary

Paid tools accept an optional `payment` object. If omitted or invalid, the server returns a payment requirement instead of calling the data provider.

## Setup

```bash
npm install
cp .env.example .env
npm run build
```

For local development without provider credentials, keep:

```env
BNB_DATA_PROVIDER=mock
```

For real BNB Chain data, set:

```env
BNB_DATA_PROVIDER=moralis
MORALIS_API_KEY=...
```

## Running

```bash
npm run dev
```

Example MCP client config:

```json
{
  "mcpServers": {
    "onchaindata-bnb": {
      "command": "npm",
      "args": ["run", "dev"],
      "cwd": "/home/agate/Projects/onchaindata"
    }
  }
}
```

## Payment Flow

The MVP uses an x402-style retry flow for stdio MCP:

1. Agent calls a paid tool without proof.
2. Server returns `payment_required` with amount, chain ID, token, recipient, and expiry.
3. Agent pays the configured BEP-20 stablecoin on BNB Chain.
4. Agent retries with:

```json
{
  "payment": {
    "txHash": "0x...",
    "quoteId": "quote_...",
    "payer": "0x..."
  }
}
```

The server verifies transaction hash, recipient, token contract, amount, chain ID, confirmations, expiry, and replay status before returning paid data.

## Environment

- `BNB_CHAIN_ID`: `56` for mainnet or `97` for testnet
- `BNB_RPC_URL`: BNB Chain RPC endpoint used for payment verification
- `BNB_DATA_PROVIDER`: `mock` or `moralis`
- `MORALIS_API_KEY`: required when `BNB_DATA_PROVIDER=moralis`
- `SETTLEMENT_TOKEN_ADDRESS`: BEP-20 stablecoin contract accepted for payments
- `SETTLEMENT_TOKEN_DECIMALS`: settlement token decimals
- `SETTLEMENT_RECIPIENT`: payment recipient address
- `PAYMENT_MIN_CONFIRMATIONS`: required confirmations before accepting proof
- `PAYMENT_PRICE_USD`: per paid-tool price for MVP
- `SQLITE_PATH`: local SQLite database for payment replay protection and cache

## Verification

```bash
npm run typecheck
npm run test
```

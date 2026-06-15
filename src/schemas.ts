import { z } from "zod";

export const addressSchema = z.string().regex(/^0x[a-fA-F0-9]{40}$/, "Expected an EVM address");
export const txHashSchema = z.string().regex(/^0x[a-fA-F0-9]{64}$/, "Expected an EVM transaction hash");
export const chainIdSchema = z.union([z.literal(56), z.literal(97)]).default(56);

export const paymentProofSchema = z
  .object({
    txHash: txHashSchema,
    quoteId: z.string().min(1),
    payer: addressSchema.optional()
  })
  .optional();

export const walletBalancesSchema = {
  address: addressSchema,
  chainId: chainIdSchema.optional(),
  payment: paymentProofSchema
};

export const tokenTransfersSchema = {
  address: addressSchema,
  chainId: chainIdSchema.optional(),
  limit: z.number().int().min(1).max(100).default(25),
  payment: paymentProofSchema
};

export const nftHoldingsSchema = {
  address: addressSchema,
  chainId: chainIdSchema.optional(),
  limit: z.number().int().min(1).max(100).default(25),
  payment: paymentProofSchema
};

export const walletSummarySchema = {
  address: addressSchema,
  chainId: chainIdSchema.optional(),
  transferLimit: z.number().int().min(1).max(25).default(10),
  nftSampleLimit: z.number().int().min(1).max(25).default(5),
  payment: paymentProofSchema
};

export const paymentQuoteSchema = {
  toolName: z.enum(["get_wallet_balances", "get_token_transfers", "get_nft_holdings", "get_wallet_summary"])
};

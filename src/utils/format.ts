import { formatUnits, parseUnits } from "viem";

export function rawToFormatted(raw: string | bigint, decimals: number): string {
  return formatUnits(BigInt(raw), decimals);
}

export function usdToRawAmount(usdAmount: number, decimals: number): string {
  if (!Number.isFinite(usdAmount) || usdAmount <= 0) {
    throw new Error("USD amount must be a positive number");
  }

  return parseUnits(usdAmount.toFixed(6), decimals).toString();
}

export function sumNullable(values: Array<number | null>): number | null {
  const valid = values.filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (valid.length === 0) {
    return null;
  }

  return Number(valid.reduce((sum, value) => sum + value, 0).toFixed(6));
}

import { getAddress, isAddress } from "viem";

export function normalizeAddress(value: string): `0x${string}` {
  if (!isAddress(value)) {
    throw new Error(`Invalid EVM address: ${value}`);
  }

  return getAddress(value);
}

export function sameAddress(left: string, right: string): boolean {
  return normalizeAddress(left).toLowerCase() === normalizeAddress(right).toLowerCase();
}

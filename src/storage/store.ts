export interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

export interface AppStore {
  getCache<T>(key: string): T | null;
  setCache<T>(key: string, value: T, ttlSeconds: number): void;
  hasConsumedPayment(txHash: string): boolean;
  markPaymentConsumed(txHash: string, quoteId: string, toolName: string): void;
  close(): void;
}

export class MemoryStore implements AppStore {
  private readonly cache = new Map<string, CacheEntry<unknown>>();
  private readonly consumedPayments = new Map<string, { quoteId: string; toolName: string }>();

  getCache<T>(key: string): T | null {
    const entry = this.cache.get(key);
    if (!entry || entry.expiresAt < Date.now()) {
      this.cache.delete(key);
      return null;
    }

    return entry.value as T;
  }

  setCache<T>(key: string, value: T, ttlSeconds: number): void {
    this.cache.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  hasConsumedPayment(txHash: string): boolean {
    return this.consumedPayments.has(txHash.toLowerCase());
  }

  markPaymentConsumed(txHash: string, quoteId: string, toolName: string): void {
    this.consumedPayments.set(txHash.toLowerCase(), { quoteId, toolName });
  }

  close(): void {
    this.cache.clear();
    this.consumedPayments.clear();
  }
}

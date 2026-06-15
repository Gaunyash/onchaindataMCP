import { createRequire } from "node:module";
import type { AppStore } from "./store.js";

type DatabaseSync = {
  exec(sql: string): void;
  prepare(sql: string): {
    get(...params: unknown[]): Record<string, unknown> | undefined;
    run(...params: unknown[]): void;
  };
  close(): void;
};

const require = createRequire(import.meta.url);
const sqlite = require("node:sqlite") as {
  DatabaseSync: new (path: string) => DatabaseSync;
};

export class SqliteStore implements AppStore {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    this.db = new sqlite.DatabaseSync(path);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cache_entries (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        expires_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS consumed_payments (
        tx_hash TEXT PRIMARY KEY,
        quote_id TEXT NOT NULL,
        tool_name TEXT NOT NULL,
        consumed_at TEXT NOT NULL
      );
    `);
  }

  getCache<T>(key: string): T | null {
    const row = this.db.prepare("SELECT value, expires_at FROM cache_entries WHERE key = ?").get(key);
    if (!row) {
      return null;
    }

    if (Number(row.expires_at) < Date.now()) {
      this.db.prepare("DELETE FROM cache_entries WHERE key = ?").run(key);
      return null;
    }

    return JSON.parse(String(row.value)) as T;
  }

  setCache<T>(key: string, value: T, ttlSeconds: number): void {
    const expiresAt = Date.now() + ttlSeconds * 1000;
    this.db
      .prepare("INSERT OR REPLACE INTO cache_entries (key, value, expires_at) VALUES (?, ?, ?)")
      .run(key, JSON.stringify(value), expiresAt);
  }

  hasConsumedPayment(txHash: string): boolean {
    const row = this.db
      .prepare("SELECT tx_hash FROM consumed_payments WHERE tx_hash = ?")
      .get(txHash.toLowerCase());
    return Boolean(row);
  }

  markPaymentConsumed(txHash: string, quoteId: string, toolName: string): void {
    this.db
      .prepare(
        "INSERT INTO consumed_payments (tx_hash, quote_id, tool_name, consumed_at) VALUES (?, ?, ?, ?)"
      )
      .run(txHash.toLowerCase(), quoteId, toolName, new Date().toISOString());
  }

  close(): void {
    this.db.close();
  }
}

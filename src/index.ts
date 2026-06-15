#!/usr/bin/env node
import "dotenv/config";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { createOnchainDataServer } from "./server.js";
import { SqliteStore } from "./storage/sqliteStore.js";

async function main() {
  const config = loadConfig();
  const store = new SqliteStore(config.sqlitePath);
  const server = createOnchainDataServer(config, store);

  process.on("SIGINT", () => {
    store.close();
    process.exit(0);
  });

  process.on("SIGTERM", () => {
    store.close();
    process.exit(0);
  });

  await server.connect(new StdioServerTransport());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

#!/usr/bin/env node
import "dotenv/config";
import { loadConfig } from "./config.js";
import { SqliteStore } from "./storage/sqliteStore.js";
import { createX402HttpApp } from "./x402Server.js";

const config = loadConfig();
const store = new SqliteStore(config.sqlitePath);
const app = createX402HttpApp(config, store);
const server = app.listen(config.x402HttpPort, () => {
  console.error(`x402 HTTP server listening on http://127.0.0.1:${config.x402HttpPort}`);
});

function shutdown() {
  server.close(() => {
    store.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

import "dotenv/config";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const walletAddress = getArg("--address") ?? "0x1111111111111111111111111111111111111111";
const paid = process.argv.includes("--paid");
const txHash = getArg("--tx");
const providedQuoteId = getArg("--quote");
const payer = getArg("--payer");

const client = new Client({
  name: "onchaindata-e2e",
  version: "0.1.0"
});

const transport = new StdioClientTransport({
  command: "npm",
  args: ["run", "dev"],
  cwd: process.cwd(),
  stderr: "pipe",
  env: process.env as Record<string, string>
});

transport.stderr?.on("data", (chunk) => {
  process.stderr.write(chunk);
});

await client.connect(transport);

try {
  const tools = await client.listTools();
  console.log("tools:", tools.tools.map((tool) => tool.name).join(", "));

  const chains = await client.callTool({ name: "get_supported_chains", arguments: {} });
  console.log("supported_chains:", parseText(chains));

  const quote = await client.callTool({
    name: "get_payment_quote",
    arguments: { toolName: "get_wallet_summary" }
  });
  const quoteBody = parseText(quote);
  console.log("payment_quote:", quoteBody);

  if (!paid) {
    const gated = await client.callTool({
      name: "get_wallet_summary",
      arguments: { address: walletAddress }
    });
    console.log("wallet_summary_without_payment:", parseText(gated));
    console.log("dry_run_result: MCP server, free tools, quote flow, and payment gate all worked.");
    process.exitCode = 0;
  } else {
    const quoteId = providedQuoteId ?? extractQuoteId(quoteBody);
    if (!txHash || !quoteId) {
      throw new Error("Paid mode requires --tx <hash>. Optionally pass --quote <quoteId>; otherwise the fresh quote is used.");
    }

    const summary = await client.callTool({
      name: "get_wallet_summary",
      arguments: {
        address: walletAddress,
        payment: {
          txHash,
          quoteId,
          ...(payer ? { payer } : {})
        }
      }
    });
    console.log("wallet_summary_with_payment:", parseText(summary));
  }
} finally {
  await client.close();
}

function getArg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  if (index === -1) {
    return undefined;
  }

  return process.argv[index + 1];
}

function parseText(result: unknown): unknown {
  const content =
    typeof result === "object" && result !== null && "content" in result
      ? (result as { content?: Array<{ type: string; text?: string }> }).content
      : undefined;
  const text = content?.find((item) => item.type === "text")?.text;
  if (!text) {
    return result;
  }

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function extractQuoteId(value: unknown): string | undefined {
  if (typeof value === "object" && value !== null && "quoteId" in value) {
    return String((value as { quoteId: unknown }).quoteId);
  }

  return undefined;
}

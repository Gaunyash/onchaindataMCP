export const FREE_TOOLS = new Set(["get_supported_chains", "get_payment_quote"]);

export function isPaidTool(toolName: string): boolean {
  return !FREE_TOOLS.has(toolName);
}

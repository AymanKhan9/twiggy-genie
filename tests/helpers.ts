import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createEvalUser } from "@/lib/accounts";
import { handleMcp } from "@/lib/mcp";
import type { Diet } from "@/lib/profile";

export type ToolReply = { ok: boolean; data: any; code?: string };

export async function connect(token: string) {
  const client = new Client({ name: "twiggy-tests", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL("http://twiggy.test/mcp"), {
      requestInit: { headers: { Authorization: `Bearer ${token}` } },
      fetch: (url, init) => handleMcp(new Request(url, init)),
    }),
  );
  const call = async (name: string, args: Record<string, unknown> = {}): Promise<ToolReply> => {
    const result = await client.callTool({ name, arguments: args });
    const data = result.structuredContent as any;
    return { ok: !result.isError, data, code: data?.error?.code };
  };
  return { client, call };
}

export async function diner(diet: Diet, allergens: string[], city: string, budget = 500) {
  const token = await createEvalUser({ diet, allergens, city, budget });
  return { token, ...(await connect(token)) };
}

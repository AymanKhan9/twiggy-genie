import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { profileForToken } from "./accounts";
import { agentAccess, issuer } from "./agent-links";
import { bearerToken } from "./auth";
import { RuleError } from "./errors";
import { errorBody } from "./http";
import type { Profile } from "./profile";
import { normaliseArguments, tools } from "./tools";

function buildServer(profile: Profile, browseOnly: boolean) {
  const server = new McpServer({ name: "twiggy", version: "1.0.0" });
  for (const tool of tools) {
    if (browseOnly && tool.name !== "search_restaurants" && tool.name !== "get_menu") continue;
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: tool.input,
        outputSchema: tool.output,
        annotations: { readOnlyHint: tool.readOnly, destructiveHint: tool.name === "cancel_order", openWorldHint: false },
      },
      async (args: unknown) => {
        try {
          return toolResult((await tool.run(profile, args as never)) as Record<string, unknown>);
        } catch (error) {
          if (error instanceof RuleError) return { ...toolResult(errorBody(error)), isError: true };
          console.error(error);
          throw new Error("Twiggy could not complete this request.");
        }
      },
    );
  }
  return server;
}

const toolResult = (data: Record<string, unknown>) => ({
  content: [{ type: "text" as const, text: JSON.stringify(data) }],
  structuredContent: data,
});

const handler = createMcpHandler((context) => buildServer(context.authInfo?.extra?.profile as Profile, context.authInfo?.extra?.browseOnly === true));

const unauthorised = () =>
  Response.json(
    { jsonrpc: "2.0", id: null, error: { code: -32001, message: "A valid bearer token is required." } },
    { status: 401, headers: { "WWW-Authenticate": `Bearer realm="twiggy", resource_metadata="${issuer()}/.well-known/oauth-protected-resource/mcp"` } },
  );

export async function handleMcp(request: Request): Promise<Response> {
  const token = bearerToken(request.headers);
  if (!token) return unauthorised();
  const access = token.startsWith("taccess_") ? await agentAccess(token) : { profile: await profileForToken(token), browseOnly: false };
  const profile = access?.profile;
  if (!profile) return unauthorised();

  const body = request.method === "POST" ? await request.clone().json().catch(() => undefined) : undefined;
  if (body?.method === "tools/call" && body.params?.arguments) {
    body.params.arguments = normaliseArguments(body.params.name, body.params.arguments);
  }
  return handler.fetch(request, {
    parsedBody: body,
    authInfo: { token, clientId: profile.userId, scopes: [], extra: { profile, browseOnly: access.browseOnly } },
  });
}

import { registerClient, registration } from "@/lib/agent-links";

export async function POST(request: Request) {
  const input = registration.safeParse(await request.json().catch(() => null));
  if (!input.success) return Response.json({ error: "invalid_client_metadata" }, { status: 400 });
  return Response.json({
    ...input.data, client_id: registerClient(input.data.redirect_uris[0]),
    grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none",
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}

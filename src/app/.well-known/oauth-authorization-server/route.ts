import { issuer } from "@/lib/agent-links";

export function GET() {
  const base = issuer();
  return Response.json({
    issuer: base,
    registration_endpoint: base + "/oauth/register",
    authorization_endpoint: base + "/oauth/authorize",
    token_endpoint: base + "/oauth/token",
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
  });
}

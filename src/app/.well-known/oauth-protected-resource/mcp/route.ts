import { issuer, resource } from "@/lib/agent-links";

export function GET() {
  return Response.json({ resource: resource(), authorization_servers: [issuer()], bearer_methods_supported: ["header"] });
}

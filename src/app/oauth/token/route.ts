import { exchange } from "@/lib/agent-links";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store", Pragma: "no-cache" };
  const params = new URLSearchParams(await request.text());
  const tokens = await exchange(params);
  return tokens ? Response.json(tokens, { headers }) : Response.json({ error: "invalid_grant" }, { status: 400, headers });
}

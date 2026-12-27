import { z } from "zod";
import { getProfile, limitRate } from "@/lib/accounts";
import { authorize, issuer, parseAuthorization } from "@/lib/agent-links";
import { sessionUser } from "@/lib/auth";
import { canLink } from "@/lib/connections";
import { pool } from "@/lib/db";
import { RuleError } from "@/lib/errors";
import { readBody, route } from "@/lib/http";

export const GET = route(async (request) => {
  const user = await sessionUser(request.headers);
  const { rows } = await pool.query(
    `select id, created_at as "createdAt", can_order as "canOrder" from agent_links
     where user_id=$1 and refresh_hash is not null order by created_at desc`, [user.id],
  );
  return Response.json({ links: rows, allowed: canLink(user.email) }, { headers: { "Cache-Control": "no-store" } });
});

async function owner(request: Request) {
  const user = await sessionUser(request.headers);
  if (request.headers.get("origin") !== issuer() || !canLink(user.email)) {
    throw new RuleError("INVALID_INPUT", "Use your personal Twiggy account.");
  }
  return user;
}

export const POST = route(async (request) => {
  const user = await owner(request);
  const body = await readBody(request, z.object({
    userId: z.string(), params: z.unknown(), decision: z.enum(["browse", "order", "deny"]),
  }));
  const input = parseAuthorization(body.params);
  if (!input || user.id !== body.userId) throw new RuleError("INVALID_INPUT", "Restart setup from Codex.");
  await limitRate("agent-link:" + user.id, 15, 60);
  const destination = new URL(input.redirect_uri);
  destination.searchParams.set("state", input.state);
  if (body.decision === "deny") destination.searchParams.set("error", "access_denied");
  else {
    if (!await getProfile(user.id)) throw new RuleError("PROFILE_REQUIRED", "Complete your profile first.");
    destination.searchParams.set("code", await authorize(user.id, input, body.decision === "order"));
  }
  return Response.json({ url: destination.href }, { headers: { "Cache-Control": "no-store" } });
});

export const DELETE = route(async (request) => {
  const user = await owner(request);
  const { id } = await readBody(request, z.object({ id: z.uuid() }));
  await pool.query("delete from agent_links where id=$1 and user_id=$2", [id, user.id]);
  return { removed: true };
});

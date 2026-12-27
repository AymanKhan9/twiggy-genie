import { limitRate } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { signInCodex } from "@/lib/codex-session";
import { canLink } from "@/lib/connections";
import { pool } from "@/lib/db";
import { RuleError } from "@/lib/errors";
import { route } from "@/lib/http";

export const maxDuration = 240;

async function owner(request: Request) {
  const user = await sessionUser(request.headers);
  if (!canLink(user.email) || request.headers.has("authorization") || request.headers.get("x-model-user") !== user.id ||
    request.headers.get("origin") !== new URL(process.env.BETTER_AUTH_URL || request.url).origin) {
    throw new RuleError("UNAUTHENTICATED", "Sign in to your personal Twiggy account first.");
  }
  return user.id;
}

export const DELETE = route(async (request) => {
  await pool.query("delete from codex_sessions where user_id=$1", [await owner(request)]);
  return { disconnected: true };
});

export const POST = route(async (request) => {
  const user = await owner(request);
  await limitRate("codex-login:" + user, 4, 600);
  await limitRate("codex-logins", 30, 600);
  const cancel = new AbortController();
  const signal = AbortSignal.any([request.signal, cancel.signal]);
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: object) => {
        if (!signal.aborted) controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
      };
      try {
        send({ starting: true });
        const models = await signInCodex(user, signal, send);
        send({ models });
      } catch (error) {
        send({ error: error instanceof RuleError ? error.message : "Codex sign-in failed. Please try again." });
      } finally {
        if (!signal.aborted) controller.close();
      }
    },
    cancel() { cancel.abort(); },
  });
  return new Response(stream, { headers: { "Cache-Control": "no-store", "Content-Type": "application/x-ndjson", "X-Content-Type-Options": "nosniff" } });
});

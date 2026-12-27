import { limitRate } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { canLink } from "@/lib/connections";
import { connectNative, disconnectNative } from "@/lib/native-agents";
import { RuleError } from "@/lib/errors";
import { route } from "@/lib/http";

export const maxDuration = 260;

async function owner(request: Request) {
  const user = await sessionUser(request.headers);
  const origin = new URL(process.env.BETTER_AUTH_URL || request.url).origin;
  if (!canLink(user.email) || request.headers.has("authorization") || request.headers.get("x-model-user") !== user.id ||
    request.headers.get("origin") !== origin) {
    throw new RuleError("UNAUTHENTICATED", "Sign in with your personal Twiggy account.");
  }
  const agent = request.headers.get("x-agent");
  if (agent !== "claude" && agent !== "antigravity") throw new RuleError("INVALID_INPUT", "Unknown agent.");
  return { agent, origin, id: user.id } as const;
}

export const DELETE = route(async (request) => {
  const { id, agent } = await owner(request);
  await disconnectNative(id, agent, request.headers.get("x-cancel") === "yes");
  return { disconnected: true };
});

export const POST = route(async (request) => {
  const { id, agent, origin } = await owner(request);
  await limitRate("native-login:" + id, 8, 600);
  await limitRate("native-logins", 36, 600);
  const abort = new AbortController();
  const signal = AbortSignal.any([request.signal, abort.signal]);
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: object) => {
        if (!signal.aborted) controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
      };
      send({ starting: true });
      void connectNative(id, agent, origin, signal, frame => send({ frame }))
        .then(models => send({ models }))
        .catch(() => send({ error: "Sign-in could not finish. Check your account and start again." }))
        .finally(() => { if (!signal.aborted) controller.close(); });
    },
    cancel() { abort.abort(); },
  });
  return new Response(stream, { headers: { "Cache-Control": "no-store", "Content-Type": "application/x-ndjson", "X-Content-Type-Options": "nosniff" } });
});

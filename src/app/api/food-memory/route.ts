import { limitRate } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { RuleError } from "@/lib/errors";
import { memoryAction, readMemory, suggestTastes, updateMemory } from "@/lib/food-memory";
import { readBody, route } from "@/lib/http";

export const GET = route(async request => {
  const user = await sessionUser(request.headers);
  if (request.headers.get("x-model-user") !== user.id) throw new RuleError("UNAUTHENTICATED", "Your account changed. Reload the page.");
  const memory = await readMemory(user.id);
  if (memory.enabled && new URL(request.url).searchParams.has("review")) {
    await limitRate("memory-review:" + user.id, 10, 60);
    return Response.json({ ...memory, suggestions: await suggestTastes(user.id) }, { headers: { "Cache-Control": "no-store" } });
  }
  return Response.json(memory, { headers: { "Cache-Control": "no-store" } });
});

export const POST = route(async request => {
  const user = await sessionUser(request.headers);
  if (request.headers.get("x-model-user") !== user.id) throw new RuleError("UNAUTHENTICATED", "Your account changed. Reload the page.");
  await limitRate("memory:" + user.id, 40, 60);
  return updateMemory(user.id, await readBody(request, memoryAction));
});

import { nativeModels } from "@/lib/native-agents";
import { codexModels } from "@/lib/codex-session";
import { limitRate } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { RuleError } from "@/lib/errors";
import { route } from "@/lib/http";
import { isProvider, parseModelKey, providers } from "@/lib/model-key";
import { canLink, listConnections, removeConnection, saveConnection } from "@/lib/connections";

export const GET = route(async (request) => {
  const user = await sessionUser(request.headers);
  const [linked, codex, native] = await Promise.all([listConnections(user.id), codexModels(user.id), nativeModels(user.id)]);
  return Response.json({ userId: user.id, canSave: canLink(user.email), linked, codex, native }, { headers: { "Cache-Control": "no-store" } });
});

export const DELETE = route(async (request) => {
  const user = await sessionUser(request.headers);
  const provider = request.headers.get("x-model-provider");
  if (!isProvider(provider) || request.headers.get("x-model-user") !== user.id) {
    throw new RuleError("INVALID_INPUT", "Reload your connections.");
  }
  await removeConnection(user.id, provider);
  return { removed: provider };
});

export const POST = route(async (request) => {
  const user = await sessionUser(request.headers);
  const remember = request.headers.get("x-model-save") === "yes";
  if (remember && request.headers.get("x-model-user") !== user.id) throw new RuleError("INVALID_INPUT", "Your account changed. Reload the page.");
  await limitRate(`model-key:${user.id}`, 10, 60);
  const credential = parseModelKey(request.headers.get("x-model-provider"), request.headers.get("x-model-key"));
  if (!credential) throw new RuleError("INVALID_INPUT", "Check the provider and API key.");
  const { provider, key } = credential;
  const { name, model } = providers[provider];
  const headers = new Headers();
  let url: string;
  switch (provider) {
    case "openrouter":
      url = "https://openrouter.ai/api/v1/key";
      headers.set("Authorization", `Bearer ${key}`);
      break;
    case "gemini":
      url = `https://generativelanguage.googleapis.com/v1beta/models/${model}`;
      headers.set("x-goog-api-key", key);
      break;
    case "openai":
      url = `https://api.openai.com/v1/models/${model}`;
      headers.set("Authorization", `Bearer ${key}`);
      break;
    case "anthropic":
      url = `https://api.anthropic.com/v1/models/${model}`;
      headers.set("x-api-key", key);
      headers.set("anthropic-version", "2023-06-01");
      break;
  }
  const response = await fetch(url, {
    headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
  }).catch(() => undefined);
  if (!response || response.status >= 500 || response.status === 429) {
    throw new RuleError("PROVIDER_UNAVAILABLE", `Could not check with ${name}. Please try again later.`);
  }
  if (!response.ok) throw new RuleError("INVALID_INPUT", `Check your ${name} key and its access to ${model}.`);
  if (remember) await saveConnection(user, credential);
  return { userId: user.id };
});

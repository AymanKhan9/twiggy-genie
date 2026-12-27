import { nativeModels, runNative } from "./native-agents";
import { limitRate } from "./accounts";
import { codexModels, runCodex } from "./codex-session";
import { connectionKey } from "./connections";
import { RuleError } from "./errors";
import { runSandbox } from "./harness-runner";
import { parseHarnessTurn } from "./harness-turn";
import { harnessChoices, parseModelKey } from "./model-key";

export async function selectHarness(headers: Headers, user: string) {
  const id = headers.get("x-model-choice");
  if (!id?.startsWith("agent:")) return;
  if (headers.has("authorization") || headers.get("x-model-user") !== user) {
    throw new RuleError("UNAUTHENTICATED", "Sign in to use agents.");
  }
  const models = id.startsWith("agent:codex:") ? await codexModels(user) : [];
  const nativeModelsForUser = id.startsWith("agent:subscription:") ? await nativeModels(user) : {};
  const choice = harnessChoices(models, nativeModelsForUser).find(c => c.id === id);
  if (!choice || (!choice.harness && !choice.native) || !choice.model) throw new RuleError("INVALID_INPUT", "Reconnect the agent and choose a model.");
  const { provider, model, harness, native, name } = choice;
  let key: string | undefined;
  if (!native && provider === "twiggy") {
    key = process.env.GEMINI_API_KEY;
    if (!key) throw new RuleError("UNAVAILABLE", "The shared Gemini connection is unavailable.");
  } else if (provider !== "chatgpt" && provider !== "twiggy") {
    key = headers.get("x-model-key") ?? await connectionKey(user, provider);
    if (!parseModelKey(provider, key)) throw new RuleError("INVALID_INPUT", "Connect a provider key for " + name + ".");
  }
  await limitRate("agent:" + user, 6, 60);
  await limitRate("agent-total", 60, 60);
  return {
    label: native || provider === "chatgpt" ? name : name + " · " + model,
    async plan(prompt: string, signal: AbortSignal) {
      if (prompt.length > 32000) throw new RuleError("INVALID_INPUT", "Shorten your message or start a new chat.");
      const output = native ? await runNative(user, native, model, prompt, signal)
        : provider === "chatgpt" ? await runCodex(user, model, prompt, signal)
        : await runSandbox(harness!, { prompt, model, key }, signal);
      signal.throwIfAborted();
      const text = harness === "codex" && typeof output === "object" && output && "text" in output ? output.text : output;
      try {
        if (typeof text === "string") return parseHarnessTurn(JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")));
      } catch {}
      throw new RuleError("INVALID_INPUT", "The agent returned an unsupported response. Try rephrasing your request.");
    },
  };
}

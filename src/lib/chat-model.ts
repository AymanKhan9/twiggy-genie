import { connectionKey } from "./connections";
import { RuleError } from "./errors";
import { choices, parseModelKey } from "./model-key";
import { modelsFor } from "./models";

export async function chatModels(headers: Headers, userId: string) {
  const id = headers.get("x-model-choice");
  const supplied = headers.get("x-model-key") ?? headers.get("x-gemini-key");
  if (!id) return { models: modelsFor(supplied, headers.get("x-model-provider") ?? "gemini"), personal: !!supplied };
  const choice = choices.find((item) => item.id === id);
  if (!choice) throw new RuleError("INVALID_INPUT", "Unknown model.");
  if (choice.provider === "chatgpt") throw new RuleError("INVALID_INPUT", "Choose a Codex model.");
  if (choice.provider === "twiggy") {
    const shared = modelsFor();
    const first = shared.find((item) => item.modelId === choice.model);
    return { models: first ? [first, ...shared.filter((item) => item !== first)] : shared, personal: false };
  }
  if (headers.has("authorization") || headers.get("x-model-user") !== userId) {
    throw new RuleError("UNAUTHENTICATED", "Sign in to use personal models.");
  }
  const key = supplied ?? await connectionKey(userId, choice.provider);
  if (!parseModelKey(choice.provider, key)) throw new RuleError("INVALID_INPUT", "Reconnect this provider or choose Auto.");
  return { models: modelsFor(key, choice.provider, choice.model), personal: true };
}

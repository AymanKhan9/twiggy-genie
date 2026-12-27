import type { LanguageModelV4, LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { setTimeout as sleep } from "node:timers/promises";

const RESPONSE_TIMEOUT_MS = 8_000;
const COOLDOWN_MS = 30_000;
const SECOND_ROUND_DELAY_MS = 4_000;

const google = createGoogle({ apiKey: process.env.GEMINI_API_KEY });
const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

const FIRST_CHOICE = "gemini-3.5-flash-lite";

const sharedModels: LanguageModelV4[] = [
  google(FIRST_CHOICE),
  google("gemini-3.1-flash-lite"),
  google("gemini-3-flash-preview"),
  groq("openai/gpt-oss-120b"),
  groq("openai/gpt-oss-20b"),
  google("gemini-3.6-flash"),
];

export const modelsFor = (ownKey?: string | null): LanguageModelV4[] =>
  ownKey && /^[\w.-]{20,200}$/.test(ownKey) ? [createGoogle({ apiKey: ownKey })(FIRST_CHOICE), ...sharedModels] : sharedModels;

const coolingUntil = new WeakMap<LanguageModelV4, number>();

export class ModelsUnavailable extends Error {}

export function modelChain(models = sharedModels) {
  const used: string[] = [];
  let preferred: LanguageModelV4 | undefined;

  async function firstWorking<T>(
    options: LanguageModelV4CallOptions,
    run: (model: LanguageModelV4, options: LanguageModelV4CallOptions) => PromiseLike<T>,
  ): Promise<T> {
    const ready = models.filter((model) => (coolingUntil.get(model) ?? 0) < Date.now());
    const firstRound = [...new Set([...(preferred ? [preferred] : []), ...(ready.length > 0 ? ready : models)])];

    for (const [attempt, model] of [...firstRound, ...models].entries()) {
      if (attempt === firstRound.length) await sleep(SECOND_ROUND_DELAY_MS, undefined, { signal: options.abortSignal });
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), RESPONSE_TIMEOUT_MS);
      const signals = [timeout.signal, ...(options.abortSignal ? [options.abortSignal] : [])];
      try {
        const result = await run(model, { ...options, abortSignal: AbortSignal.any(signals) });
        preferred = model;
        used.push(model.modelId);
        return result;
      } catch (error) {
        if (options.abortSignal?.aborted) throw error;
        coolingUntil.set(model, Date.now() + COOLDOWN_MS);
        const reason = error instanceof Error ? error.message.slice(0, 300) : "unknown error";
        console.warn(`${model.modelId} failed, trying the next model: ${reason}`);
      } finally {
        clearTimeout(timer);
      }
    }
    throw new ModelsUnavailable("Every model is busy or out of quota.");
  }

  const model: LanguageModelV4 = {
    specificationVersion: "v4",
    provider: "twiggy",
    modelId: "fallback-chain",
    supportedUrls: {},
    doGenerate: (options) => firstWorking(options, (candidate, callOptions) => candidate.doGenerate(callOptions)),
    doStream: (options) => firstWorking(options, (candidate, callOptions) => candidate.doStream(callOptions)),
  };
  return { model, used };
}

import type { LanguageModelV4, LanguageModelV4CallOptions } from "@ai-sdk/provider";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createGoogle } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { setTimeout as sleep } from "node:timers/promises";
import { parseModelKey, providers } from "./model-key";

const RESPONSE_TIMEOUT_MS = 8_000;
const COOLDOWN_MS = 30_000;
const SECOND_ROUND_DELAY_MS = 4_000;

const google = createGoogle({ apiKey: process.env.GEMINI_API_KEY });
const groq = createGroq({ apiKey: process.env.GROQ_API_KEY });

const FIRST_CHOICE = providers.gemini.model;

const sharedModels: LanguageModelV4[] = [
  google(FIRST_CHOICE),
  google("gemini-3.1-flash-lite"),
  google("gemini-3-flash-preview"),
  groq("openai/gpt-oss-120b"),
  groq("openai/gpt-oss-20b"),
  google("gemini-3.6-flash"),
];

export function modelsFor(ownKey?: string | null, provider = "gemini", modelId?: string): LanguageModelV4[] {
  const credential = parseModelKey(provider, ownKey);
  if (!credential) return sharedModels;
  const options = {
    apiKey: credential.key,
    fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, { ...init, redirect: "error" }),
  };
  switch (credential.provider) {
    case "openrouter":
      return [createOpenAI({ ...options, baseURL: "https://openrouter.ai/api/v1" }).chat(modelId ?? providers.openrouter.model), ...sharedModels];
    case "openai":
      return [createOpenAI(options).chat(providers.openai.model), ...sharedModels];
    case "anthropic":
      return [createAnthropic(options)(providers.anthropic.model), ...sharedModels];
    case "gemini":
      return [createGoogle(options)(FIRST_CHOICE), ...sharedModels];
  }
}

const coolingUntil = new WeakMap<LanguageModelV4, number>();

export class ModelsUnavailable extends Error {}

export function modelChain(models = sharedModels) {
  const used: string[] = [];
  let usedShared = false;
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
        if (sharedModels.includes(model)) usedShared = true;
        used.push(model.modelId);
        return result;
      } catch (error) {
        if (options.abortSignal?.aborted) throw error;
        coolingUntil.set(model, Date.now() + COOLDOWN_MS);
        console.warn(`${model.modelId} failed, trying the next model`);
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
  return { model, used, usedShared: () => usedShared };
}

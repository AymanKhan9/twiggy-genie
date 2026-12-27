export const providers = {
  openrouter: { name: "OpenRouter", model: "openai/gpt-5-mini", keys: "https://openrouter.ai/settings/keys" },
  gemini: { name: "Gemini", model: "gemini-3.5-flash-lite", keys: "https://aistudio.google.com/apikey" },
  openai: { name: "OpenAI", model: "gpt-5-mini", keys: "https://platform.openai.com/api-keys" },
  anthropic: { name: "Claude", model: "claude-haiku-4-5", keys: "https://platform.claude.com/settings/keys" },
} as const;

export type Provider = keyof typeof providers;
export type ModelKey = { provider: Provider; key: string };
export const providerIds = Object.keys(providers) as Provider[];
export const isProvider = (name: unknown): name is Provider => typeof name === "string" && Object.hasOwn(providers, name);

export function parseModelKey(provider: unknown, key: unknown): ModelKey | undefined {
  if (typeof key !== "string" || !/^[\w.-]{20,512}$/.test(key)) return;
  if (key.startsWith("twg_") || key.startsWith("conf_")) return;
  if (provider === "openrouter" && key.startsWith("sk-or-")) return { provider, key };
  if (provider === "anthropic" && key.startsWith("sk-ant-api")) return { provider, key };
  if (provider === "openai" && /^sk-(?!ant-|or-)/.test(key)) return { provider, key };
  if (provider === "gemini" && !key.startsWith("sk-")) return { provider, key };
}

export type NativeAgent = "claude" | "antigravity";
export type NativeModels = Partial<Record<NativeAgent, string[]>>;
export type Choice = { native?: NativeAgent; id: string; name: string; provider: Provider | "twiggy" | "chatgpt"; model: string; harness?: "codex" | "claude" | "pi" | "opencode" };
export const auto: Choice = { id: "auto", name: "Auto", provider: "twiggy", model: "" };
export const choices: Choice[] = [
  auto,
  { id: "flash", name: "Gemini 3.5 Flash Lite", provider: "twiggy", model: providers.gemini.model },
  { id: "oss", name: "GPT-OSS 120B", provider: "twiggy", model: "openai/gpt-oss-120b" },
  { id: "openrouter", name: "GPT-5 mini", provider: "openrouter", model: providers.openrouter.model },
  { id: "router-gemini", name: "Gemini 3.5 Flash Lite", provider: "openrouter", model: "google/gemini-3.5-flash-lite" },
  { id: "router-claude", name: "Claude Haiku 4.5", provider: "openrouter", model: "anthropic/claude-haiku-4.5" },
  { id: "router-sonnet", name: "Claude Sonnet 4.6", provider: "openrouter", model: "anthropic/claude-sonnet-4.6" },
  { id: "gemini", name: "Gemini 3.5 Flash Lite", provider: "gemini", model: providers.gemini.model },
  { id: "openai", name: "GPT-5 mini", provider: "openai", model: providers.openai.model },
  { id: "anthropic", name: "Claude Haiku 4.5", provider: "anthropic", model: providers.anthropic.model },
];

export function harnessChoices(models: string[], native: NativeModels = {}): Choice[] {
  const codex = models.length ? models : [""];
  return [
    ...codex.map((model): Choice => ({
      id: "agent:codex:" + model, name: model ? "Codex · " + model : "Codex", model, provider: "chatgpt", harness: "codex",
    })),
    ...(["claude", "antigravity"] as const).flatMap(agent => {
      const list = native[agent];
      const label = agent === "claude" ? "Claude Code" : "Antigravity";
      return (list?.length ? list : [""]).map((model): Choice => ({
        id: "agent:subscription:" + agent + ":" + model, name: !model || model === "default" ? label : label + " · " + model,
        model, native: agent, provider: "twiggy",
      }));
    }),
    { id: "agent:claude", name: "Claude Code · API key", provider: "anthropic", model: providers.anthropic.model, harness: "claude" },
    { id: "agent:pi", name: "Pi", provider: "twiggy", model: providers.gemini.model, harness: "pi" },
    { id: "agent:opencode", name: "OpenCode", provider: "twiggy", model: providers.gemini.model, harness: "opencode" },
    { id: "agent:codex-api", name: "Codex · API key", provider: "openai", model: providers.openai.model, harness: "codex" },
  ];
}

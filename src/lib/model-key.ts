export const providers = {
  gemini: { name: "Gemini", model: "gemini-3.5-flash-lite", keys: "https://aistudio.google.com/apikey" },
  openai: { name: "OpenAI", model: "gpt-5-mini", keys: "https://platform.openai.com/api-keys" },
  anthropic: { name: "Claude", model: "claude-haiku-4-5", keys: "https://platform.claude.com/settings/keys" },
} as const;

export type Provider = keyof typeof providers;
export type ModelKey = { provider: Provider; key: string };

export function parseModelKey(provider: unknown, key: unknown): ModelKey | undefined {
  if (typeof key !== "string" || !/^[\w.-]{20,512}$/.test(key)) return;
  if (key.startsWith("twg_") || key.startsWith("conf_")) return;
  if (provider === "anthropic" && key.startsWith("sk-ant-api")) return { provider, key };
  if (provider === "openai" && key.startsWith("sk-") && !key.startsWith("sk-ant-")) return { provider, key };
  if (provider === "gemini" && !key.startsWith("sk-")) return { provider, key };
}

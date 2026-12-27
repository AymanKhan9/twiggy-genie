import { afterEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/model-key/route";
import { modelHeaders, forgetModelKey } from "@/components/model-key";
import { providers, type Provider } from "@/lib/model-key";
import { modelChain, modelsFor } from "@/lib/models";

vi.mock("@/lib/auth", () => ({ sessionUser: async () => ({ id: "diner" }) }));
vi.mock("@/lib/accounts", () => ({ limitRate: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const keys = {
  openrouter: "sk-or-v1-example_router_test_key",
  gemini: "AQ.example_gemini_test_key",
  openai: "sk-proj-example_openai_test_key",
  anthropic: "sk-ant-api03-example_anthropic_test_key",
};

function verify(provider: string, key: string) {
  return POST(new Request("https://twiggy.test/api/model-key", {
    method: "POST", headers: { "x-model-provider": provider, "x-model-key": key },
  }), undefined);
}

const cases: [Provider, string, string][] = [
  ["openrouter", "openrouter.ai", "authorization"],
  ["openai", "api.openai.com", "authorization"],
  ["anthropic", "api.anthropic.com", "x-api-key"],
  ["gemini", "generativelanguage.googleapis.com", "x-goog-api-key"],
];

test.each(cases)("%s checks the model and streams only with the selected provider", async (provider, host, header) => {
  const key = keys[provider];
  const mock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(new Response("", { headers: { "content-type": "text/event-stream" } }));
  vi.stubGlobal("fetch", mock);
  const checked = await verify(provider, key);
  expect(await checked.json()).toEqual({ userId: "diner" });
  const chain = modelsFor(key, provider);
  expect(chain[0]?.modelId).toBe(providers[provider].model);
  expect(chain.slice(1)).toEqual(modelsFor());
  await chain[0]!.doStream({ prompt: [{ role: "user", content: [{ type: "text", text: "dosa" }] }] });
  expect(mock).toHaveBeenCalledTimes(2);
  for (const [url, init] of mock.mock.calls) {
    expect(new URL(String(url)).hostname).toBe(host);
    expect(String(url)).not.toContain(key);
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).get(header)).toBe(header === "authorization" ? "Bearer " + key : key);
  }
});

test("a mismatched provider, MCP token or unknown provider never triggers a request", async () => {
  const mock = vi.fn();
  vi.stubGlobal("fetch", mock);
  for (const [provider, key] of [
    ["openai", keys.anthropic], ["anthropic", keys.openai], ["gemini", keys.openai],
    ["gemini", "twg_example_mcp_key_0123456789"], ["other", keys.gemini],
  ] as const) {
    expect((await verify(provider, key)).status).toBe(400);
    expect(modelsFor(key, provider)).toBe(modelsFor());
  }
  expect(mock).not.toHaveBeenCalled();
});

test("provider errors cannot echo a key into the response or the fallback log", async () => {
  const mock = vi.fn().mockImplementation(async () => Response.json({ error: { message: keys.openai } }, { status: 401 }));
  vi.stubGlobal("fetch", mock);
  const checked = await verify("openai", keys.openai);
  expect(checked.status).toBe(400);
  expect(await checked.text()).not.toContain(keys.openai);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const shared = modelsFor()[0]!;
  vi.spyOn(shared, "doStream").mockResolvedValue({ stream: new ReadableStream() });
  const chain = modelChain(modelsFor(keys.openai, "openai"));
  await chain.model.doStream({ prompt: [] });
  expect(chain.usedShared()).toBe(true);
  expect(JSON.stringify(warn.mock.calls)).not.toContain(keys.openai);
});

test("the chat only attaches the current user's key and respects removal", () => {
  const storage = new Map([["twiggy-model-key:diner", JSON.stringify({ provider: "openai", key: keys.openai })]]);
  vi.stubGlobal("sessionStorage", { getItem: storage.get.bind(storage), removeItem: storage.delete.bind(storage) });
  vi.stubGlobal("localStorage", { removeItem: vi.fn() });
  expect(modelHeaders("other")).toBeUndefined();
  expect(modelHeaders("diner")).toEqual({ "x-model-provider": "openai", "x-model-key": keys.openai, "x-model-user": "diner" });
  forgetModelKey("diner");
  expect(modelHeaders("diner")).toBeUndefined();
});

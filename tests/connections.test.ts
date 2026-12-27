import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/openrouter/route";
import { chatModels } from "@/lib/chat-model";
import { canLink, seal, unseal } from "@/lib/connections";
import { pool } from "@/lib/db";

const user = { id: "diner", email: "diner@example.org" };
const key = "sk-or-v1-example_router_test_key";
vi.mock("@/lib/auth", () => ({ sessionUser: async () => user }));
vi.mock("@/lib/accounts", () => ({ limitRate: vi.fn() }));
vi.mock("@/lib/db", () => ({ pool: { query: vi.fn() } }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

test("stored credentials are randomized and bound to the account and provider", () => {
  const first = seal(key, "key:diner:openrouter");
  expect(first).not.toContain(key);
  expect(first).not.toBe(seal(key, "key:diner:openrouter"));
  expect(unseal(first, "key:diner:openrouter")).toBe(key);
  expect(() => unseal(first, "key:other:openrouter")).toThrow();
  expect(() => unseal(first, "key:diner:openai")).toThrow();
  expect(canLink("asha@demo.twiggy.example")).toBe(false);
});

test("a bearer token, stale account or unknown model cannot use a stored key", async () => {
  const selection = { "x-model-choice": "router-sonnet", "x-model-user": user.id };
  await expect(chatModels(new Headers({ ...selection, authorization: "Bearer twg_token" }), user.id)).rejects.toThrow();
  await expect(chatModels(new Headers(selection), "other")).rejects.toThrow();
  await expect(chatModels(new Headers({ "x-model-choice": "other/model" }), user.id)).rejects.toThrow();
  expect(pool.query).not.toHaveBeenCalled();
});

test("the selected shared and personal models are tried first", async () => {
  const shared = await chatModels(new Headers({ "x-model-choice": "oss" }), user.id);
  expect(shared.models[0]?.modelId).toBe("openai/gpt-oss-120b");
  const headers = new Headers({ "x-model-choice": "router-sonnet", "x-model-user": user.id, "x-model-key": key });
  expect((await chatModels(headers, user.id)).models[0]?.modelId).toBe("anthropic/claude-sonnet-4.6");
  expect(pool.query).not.toHaveBeenCalled();
});

test("OpenRouter checks state and PKCE, then saves an encrypted key and clears the flow cookie", async () => {
  const origin = "https://twiggy.test";
  vi.stubEnv("BETTER_AUTH_URL", origin);
  const mock = vi.fn().mockResolvedValue(Response.json({ key }));
  vi.stubGlobal("fetch", mock);
  const request = new Request(origin + "/api/openrouter", { method: "POST", headers: { origin, "x-model-user": user.id } });
  const start = await POST(request, undefined);
  const url = new URL((await start.json()).url);
  expect(url.origin).toBe("https://openrouter.ai");
  const cookie = start.headers.get("set-cookie")!.split(";")[0]!;
  const callback = (state: string) => GET(new NextRequest(origin + "/api/openrouter?code=test&state=" + state, { headers: { cookie } }));
  expect((await callback("wrong")).headers.get("location")).toContain("failed");
  expect(mock).not.toHaveBeenCalled();
  const result = await callback(url.searchParams.get("state")!);
  const { code_verifier } = JSON.parse(mock.mock.calls[0]![1].body);
  expect(createHash("sha256").update(code_verifier).digest("base64url")).toBe(url.searchParams.get("code_challenge"));
  expect(result.headers.get("location")).toBe(origin + "/welcome?openrouter=connected");
  expect(result.headers.get("set-cookie")).toContain("Max-Age=0");
  expect(pool.query).toHaveBeenCalledWith(expect.stringContaining("insert into model_connections"), [user.id, "openrouter", expect.any(String)]);
  expect(JSON.stringify(vi.mocked(pool.query).mock.calls)).not.toContain(key);
});

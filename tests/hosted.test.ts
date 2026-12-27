import { afterEach, expect, test, vi } from "vitest";
import { POST, DELETE } from "@/app/api/codex-session/route";
import { runCodex } from "@/lib/codex-session";
import { seal, unseal } from "@/lib/connections";
import { pool } from "@/lib/db";
import { selectHarness } from "@/lib/harness";
import { runSandbox } from "@/lib/harness-runner";
import { harnessChoices } from "@/lib/model-key";
import { modelHeaders } from "@/components/model-key";

vi.mock("@/lib/auth", () => ({ sessionUser: async () => ({ id: "test", email: "me@example.org" }) }));
vi.mock("@/lib/accounts", () => ({ limitRate: vi.fn() }));
vi.mock("@/lib/db", () => ({ pool: { query: vi.fn() } }));
vi.mock("@/lib/harness-runner", () => ({ runSandbox: vi.fn() }));

const signal = new AbortController().signal;
const db = vi.mocked(pool.query);
const sandbox = vi.mocked(runSandbox);
const session = JSON.stringify({ auth_mode: "chatgpt", test: "opaque-secret" });
const origin = "https://twiggy.test";
const headers = (id: string) => new Headers({ "x-model-user": "test", "x-model-choice": id });
const request = (source = origin) => new Request(origin + "/api/codex-session", {
  method: "POST", headers: { origin: source, "x-model-user": "test" },
});

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

test("an MCP token, a stale tab and a forged agent cannot run a sandbox", async () => {
  const mcp = headers("agent:pi");
  mcp.set("authorization", "Bearer taccess_test");
  await expect(selectHarness(mcp, "test")).rejects.toThrow();
  await expect(selectHarness(headers("agent:pi"), "other")).rejects.toThrow();
  await expect(selectHarness(headers("agent:fake"), "test")).rejects.toThrow();
  expect(db).not.toHaveBeenCalled();
  expect(sandbox).not.toHaveBeenCalled();
});

test("ChatGPT selection doesn't attach another key or accept an unlisted model", async () => {
  vi.stubGlobal("sessionStorage", { getItem: vi.fn() });
  const model = harnessChoices(["gpt-example"])[0]!;
  const h = modelHeaders("test", model);
  expect(h).toEqual({ "x-model-user": "test", "x-model-choice": "agent:codex:gpt-example" });
  expect(sessionStorage.getItem).not.toHaveBeenCalled();
  db.mockResolvedValueOnce({ rows: [{ models: ["different"] }] } as never);
  await expect(selectHarness(new Headers(h), "test")).rejects.toThrow("Reconnect");
  expect(sandbox).not.toHaveBeenCalled();
});

test("login streams only the challenge and model IDs and seals the session for this user", async () => {
  vi.stubEnv("BETTER_AUTH_URL", origin);
  db.mockResolvedValue({ rowCount: 1 } as never);
  sandbox.mockImplementationOnce(async (_, job, __, code) => {
    expect(job).toEqual({ login: true });
    code!({ url: "https://auth.openai.com/codex/device", code: "EXAMPLE" });
    return { session, models: ["gpt-example"] };
  });
  const response = await POST(request(), undefined);
  const body = await response.text();
  expect(body).toContain("EXAMPLE");
  expect(body).toContain("gpt-example");
  expect(body).not.toContain("opaque-secret");
  const encrypted = (db.mock.calls[1]?.[1] as unknown as string[])[2]!;
  expect(unseal(encrypted, "codex-session:test")).toBe(session);
  expect(() => unseal(encrypted, "codex-session:other")).toThrow();
});

test("cross-origin sign-in and disconnect are rejected", async () => {
  vi.stubEnv("BETTER_AUTH_URL", origin);
  for (const endpoint of [POST, DELETE]) expect((await endpoint(request("https://wrong.test"), undefined)).status).toBe(401);
  expect(db).not.toHaveBeenCalled();
  expect(sandbox).not.toHaveBeenCalled();
});

test("a disconnect during a turn invalidates the result before a cart action", async () => {
  db.mockResolvedValueOnce({ rows: [{ encrypted_session: seal(session, "codex-session:test") }] } as never)
    .mockResolvedValueOnce({ rowCount: 0 } as never);
  sandbox.mockResolvedValueOnce({ session, text: '{"tool":"add_to_cart","input":{"dish_id":"D001"}}' });
  await expect(runCodex("test", "gpt-example", "order", signal)).rejects.toThrow("Sign in");
  expect(db.mock.calls[2]?.[0]).toContain("busy_until=null");
});

test.each(["pi", "opencode", "claude", "codex-api"])("runs %s only and validates its result", async name => {
  vi.stubEnv("GEMINI_API_KEY", "example-test-only-key");
  const h = headers("agent:" + name);
  if (name === "claude") h.set("x-model-key", "sk-ant-api03-test-key-example");
  if (name === "codex-api") h.set("x-model-key", "sk-proj-test-key-example");
  const agent = await selectHarness(h, "test");
  const text = '{"tool":"view_cart","input":{}}';
  sandbox.mockResolvedValueOnce(name === "codex-api" ? { text } : text);
  expect(await agent!.plan("cart", signal)).toEqual({ tool: "view_cart", input: {} });
  expect(sandbox.mock.calls[0]?.[0]).toBe(name.split("-")[0]);
  sandbox.mockRejectedValueOnce(Error("agent unavailable"));
  await expect(agent!.plan("cart", signal)).rejects.toThrow("agent unavailable");
  expect(sandbox).toHaveBeenCalledTimes(2);
});

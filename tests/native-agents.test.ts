import { afterEach, expect, test, vi } from "vitest";
import { Sandbox } from "@vercel/sandbox";
import { POST, DELETE } from "@/app/api/native-session/route";
import { pool } from "@/lib/db";
import { selectHarness } from "@/lib/harness";
import { disconnectNative, runNative } from "@/lib/native-agents";
import { harnessChoices } from "@/lib/model-key";
import { modelHeaders } from "@/components/model-key";

vi.mock("@/lib/db", () => ({ pool: { query: vi.fn() } }));
vi.mock("@/lib/auth", () => ({ sessionUser: async () => ({ id: "diner", email: "diner@example.org" }) }));
vi.mock("@/lib/accounts", () => ({ limitRate: vi.fn() }));
vi.mock("@vercel/sandbox", () => ({ Sandbox: { get: vi.fn(), create: vi.fn() } }));
const db = vi.mocked(pool.query);
const signal = new AbortController().signal;

afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test.each(["claude", "antigravity"] as const)("only listed %s models can use the current user's sandbox", async agent => {
  vi.stubGlobal("sessionStorage", { getItem: vi.fn() });
  const choice = harnessChoices([], { [agent]: ["default"] }).find(c => c.native === agent)!;
  const headers = new Headers(modelHeaders("diner", choice));
  expect(sessionStorage.getItem).not.toHaveBeenCalled();
  expect(headers.has("x-model-key")).toBe(false);
  await expect(selectHarness(headers, "other")).rejects.toThrow();
  expect(db).not.toHaveBeenCalled();
  db.mockResolvedValueOnce({ rows: [{ agent, models: ["other"] }] } as never);
  await expect(selectHarness(headers, "diner")).rejects.toThrow("Reconnect");
  expect(Sandbox.get).not.toHaveBeenCalled();
  const box = {
    writeFiles: vi.fn(), runCommand: vi.fn().mockResolvedValue({ exitCode: 0 }),
    readFileToBuffer: vi.fn().mockResolvedValue(Buffer.from('{"tool":"view_cart","input":{}}')),
    stop: vi.fn().mockResolvedValue({}),
  };
  vi.mocked(Sandbox.get).mockResolvedValueOnce(box as never);
  db.mockResolvedValueOnce({ rows: [{ agent, models: ["default"] }] } as never)
    .mockResolvedValueOnce({ rows: [{ box_name: "private-diner" }] } as never)
    .mockResolvedValueOnce({ rowCount: 1 } as never);
  const selection = await selectHarness(headers, "diner");
  expect(await selection?.plan("cart", signal)).toEqual({ tool: "view_cart", input: {} });
  expect(Sandbox.get).toHaveBeenCalledWith(expect.objectContaining({ name: "private-diner", resume: true }));
  expect(box.stop).toHaveBeenCalledOnce();
  expect(box.readFileToBuffer).toHaveBeenCalledWith({ path: "answer" }, expect.anything());
});

test("an already busy or expired sandbox cannot be opened", async () => {
  db.mockResolvedValueOnce({ rows: [] } as never);
  await expect(runNative("diner", "claude", "default", "hello", signal)).rejects.toThrow();
  expect(Sandbox.get).not.toHaveBeenCalled();
});

test("a pending login cancellation leaves deletion to its stream and cannot remove a linked login", async () => {
  db.mockResolvedValueOnce({ rows: [{ box_name: "pending" }] } as never);
  await disconnectNative("diner", "claude", true);
  expect(db.mock.calls[0]?.[0]).toContain("cardinality(models)=0");
  expect(Sandbox.get).not.toHaveBeenCalled();
});

test("disconnect removes the user's sandbox and orphaned snapshots", async () => {
  db.mockResolvedValueOnce({ rows: [{ box_name: "owned" }] } as never);
  const remove = vi.fn();
  vi.mocked(Sandbox.get).mockResolvedValueOnce({ delete: remove } as never);
  await disconnectNative("diner", "antigravity");
  expect(Sandbox.get).toHaveBeenCalledWith({ name: "owned", resume: false });
  expect(remove).toHaveBeenCalledWith({ deleteOrphanSnapshots: true });
});

test("no cross-origin, MCP or mismatched account access to hosted sign-in", async () => {
  const origin = "https://twiggy.test";
  vi.stubEnv("BETTER_AUTH_URL", origin);
  const changes: Record<string, string>[] = [{ origin: "https://other.test" }, { authorization: "Bearer invalid" }, { "x-model-user": "other" }];
  for (const change of changes) {
    for (const route of [POST, DELETE]) {
      const request = new Request(origin, { method: "POST", headers: { origin, "x-agent": "claude", "x-model-user": "diner", ...change } });
      expect((await route(request, undefined)).status).toBe(401);
    }
  }
  expect(db).not.toHaveBeenCalled();
  expect(Sandbox.create).not.toHaveBeenCalled();
});

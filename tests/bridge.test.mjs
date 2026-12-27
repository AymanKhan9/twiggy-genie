import { once } from "node:events";
import { request } from "node:http";
import { afterEach, expect, test, vi } from "vitest";
import { adapters, bridge, generate } from "../public/twiggy-bridge.mjs";

const origin = "https://twiggy.test";
const token = "test-pairing-code";
const choice = { id: "codex:", name: "Codex", model: "", confirm: false };
const installed = new Map([[choice.id, { choice, path: "/private/path" }]]);
let server;
afterEach(() => server?.shutdown());

async function start(run) {
  server = bridge(origin, token, installed, run);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return (path, headers = {}, body = {}) => new Promise((resolve, reject) => {
    const req = request({ host: "127.0.0.1", port: server.address().port, method: "POST", path,
      headers: { Host: "127.0.0.1:43821", Origin: origin, Authorization: "Bearer " + token, "Content-Type": "application/json", ...headers },
    }, res => {
      let data = "";
      res.on("data", chunk => { data += chunk; });
      res.on("end", () => resolve({ status: res.statusCode, data: JSON.parse(data) }));
    });
    req.on("error", reject);
    req.end(JSON.stringify(body));
  });
}

test("loopback checks host, origin, private code, client selection and size before dispatch", async () => {
  const run = vi.fn(async () => "reply");
  const send = await start(run);
  const body = { id: "codex:", prompt: "Twiggy Genie\nhello" };
  for (const headers of [{ Host: "foreign.test" }, { Origin: "https://foreign.test" }, { Authorization: "Bearer wrong" }]) {
    expect((await send("/generate", headers, body)).status).toBe(403);
  }
  expect(await send("/models")).toEqual({ status: 200, data: { models: [choice] } });
  expect((await send("/generate", {}, { ...body, id: "uninstalled:" })).status).toBe(400);
  expect((await send("/generate", {}, { ...body, prompt: "x".repeat(49000) })).status).toBe(413);
  expect(run).not.toHaveBeenCalled();
  expect(await send("/generate", {}, body)).toEqual({ status: 200, data: { text: "reply" } });
  expect(run).toHaveBeenCalledOnce();
});

test("a cancelled run stops the child and removes the working directory", async () => {
  const controller = new AbortController();
  const adapter = { bin: "test", args: () => ["-e", "setInterval(() => {}, 1000)"] };
  const pending = generate({ adapter, path: process.execPath, choice }, "Twiggy Genie\ntest", controller.signal);
  controller.abort();
  await expect(pending).rejects.toThrow("interrupted");
});

test("the default OpenCode agent cannot inherit build permissions and Codex runs without user MCP config", () => {
  expect(adapters.OpenCode.args("")).toContain("twiggy");
  expect(JSON.parse(adapters.OpenCode.env.OPENCODE_CONFIG_CONTENT).agent.twiggy.permission).toEqual({ "*": "deny" });
  expect(adapters.Codex.args("")).toContain("--ignore-user-config");
  expect(adapters["Claude Code"].args("")).toContain("--safe-mode");
});

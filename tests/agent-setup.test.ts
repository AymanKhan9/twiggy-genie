import { expect, test } from "vitest";
import { agents, agentSetup, type Agent } from "@/lib/agent-setup";

const url = "https://orders.example/mcp";
const token = "twg_test-only_ABC";
const bearer = `Bearer ${token}`;
const snippets = (agent: Agent) => agentSetup(agent, url, token).snippets;

test.each(agents)("%s uses the selected host and personal token", (agent) => {
  const steps = snippets(agent);
  const text = steps.map((step) => step.text).join("\n");
  expect(text).toContain(url);
  expect(text).toContain(token);
  expect(text).not.toContain("YOUR_TOKEN");
  expect(text).not.toContain("vercel.app");
  for (const step of steps) {
    if (step.label.endsWith(".json")) expect(JSON.parse(step.text)).toBeTypeOf("object");
  }
});

test("CLI commands match each client's header syntax and avoid project files", () => {
  for (const [app, command] of [["Gemini CLI", "gemini"], ["Claude Code", "claude"]] as const) {
    expect(snippets(app)[0]?.text).toBe(`${command} mcp add --scope user --transport http twiggy ${url} --header "Authorization: ${bearer}"`);
  }
  expect(snippets("Pi")[0]?.text).toBe(`pi mcp add twiggy --url ${url} --header "Authorization=${bearer}" --exposure direct`);
});

test("Codex uses the user config and an HTTP header", () => {
  expect(snippets("Codex")).toEqual([{
    label: "~/.codex/config.toml",
    text: `[mcp_servers.twiggy]\nurl = "${url}"\nhttp_headers = { Authorization = "${bearer}" }`,
  }]);
});

test("OpenClaw references the private token without embedding it in shared configuration", () => {
  const steps = snippets("OpenClaw");
  expect(steps[0]?.text).toBe(`TWIGGY_TOKEN=${token}`);
  expect(steps[1]!.text).not.toContain(token);
  expect(JSON.parse(steps[1]!.text).mcp.servers.twiggy).toEqual({
    url, transport: "streamable-http", headers: { Authorization: "Bearer ${TWIGGY_TOKEN}" },
  });
});

test("Cursor install link matches the manual configuration", () => {
  const setup = agentSetup("Cursor", url, token);
  const link = new URL(setup.install!);
  const installed = JSON.parse(atob(link.searchParams.get("config")!));
  expect(installed).toEqual(JSON.parse(setup.snippets[0]!.text).mcpServers.twiggy);
  expect(installed).toEqual({ url, headers: { Authorization: bearer } });
});

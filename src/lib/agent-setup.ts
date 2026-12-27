export const agents = [
  "Gemini CLI", "Codex", "Pi", "OpenClaw", "Claude Code", "Claude Desktop", "Cursor", "OpenCode",
  "Copilot CLI", "GitHub Copilot (VS Code)", "Antigravity", "Cline", "Kiro", "Qwen Code", "Windsurf", "Zed", "Any MCP client",
] as const;

export type Agent = (typeof agents)[number];
type Setup = {
  instructions: string;
  snippets: { label: string; text: string }[];
  check: string;
  install?: string;
};

export function agentSetup(agent: Agent, url: string, token: string): Setup {
  const bearer = `Bearer ${token}`;
  const headers = { Authorization: bearer };
  const remote = { url, headers };
  const servers = (twiggy: object) => ({ mcpServers: { twiggy } });
  const json = (label: string, config: object) => ({ label, text: JSON.stringify(config, null, 2) });
  const file = (label: string, config: object, instructions: string, check = `Restart ${agent} and check that Twiggy appears in its MCP tools.`): Setup => ({
    instructions, snippets: [json(label, config)], check,
  });
  const cli = (text: string, check: string): Setup => ({
    instructions: `Run this in a private terminal with ${agent} installed. Your shell may save the token in its history.`,
    snippets: [{ label: "Command", text }], check,
  });

  switch (agent) {
    case "Gemini CLI":
      return cli(
        `gemini mcp add --scope user --transport http twiggy ${url} --header "Authorization: ${bearer}"`,
        "Start Gemini CLI in a folder you trust and run /mcp. If Twiggy is disabled, check folder trust with /permissions.",
      );
    case "Codex":
      return {
        instructions: "Open your personal Codex config. Add this section at the end or update the existing Twiggy section.",
        snippets: [{
          label: "~/.codex/config.toml",
          text: `[mcp_servers.twiggy]\nurl = "${url}"\nhttp_headers = { Authorization = "${bearer}" }`,
        }],
        check: "Start a new Codex session. Run /mcp in the CLI or check MCP settings in the app.",
      };
    case "Pi":
      return cli(
        `pi mcp add twiggy --url ${url} --header "Authorization=${bearer}" --exposure direct`,
        "Run pi mcp list and start a new Pi session. If Pi doesn’t recognize mcp, update Pi first.",
      );
    case "OpenClaw":
      return {
        instructions: "On your Gateway host, add the token to OpenClaw’s private .env file. Merge the server into the config shown by openclaw config file.",
        snippets: [
          { label: "~/.openclaw/.env", text: `TWIGGY_TOKEN=${token}` },
          json("~/.openclaw/openclaw.json", {
            mcp: { servers: { twiggy: { transport: "streamable-http", url, headers: { Authorization: "Bearer ${TWIGGY_TOKEN}" } } } },
          }),
        ],
        check: "Restart the Gateway and run openclaw mcp doctor twiggy --probe to check tool discovery.",
      };
    case "Claude Code":
      return cli(
        `claude mcp add --scope user --transport http twiggy ${url} --header "Authorization: ${bearer}"`,
        "Start a new Claude Code session in any folder and run /mcp.",
      );
    case "Claude Desktop":
      return file("claude_desktop_config.json", servers({
        command: "npx",
        args: ["-y", "mcp-remote", url, "--header", "Authorization:${TWIGGY_AUTH}"],
        env: { TWIGGY_AUTH: bearer },
      }), "Install Node.js. In Claude Desktop, open Settings → Developer → Edit Config.", "Quit Claude Desktop fully and open it again.");
    case "Cursor":
      return {
        ...file("~/.cursor/mcp.json", servers(remote), "Press Install in Cursor. If the link doesn’t open, edit your personal MCP file instead."),
        install: `cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config=${encodeURIComponent(btoa(JSON.stringify(remote)))}`,
      };
    case "OpenCode":
      return file("~/.config/opencode/opencode.json", { mcp: { twiggy: { type: "remote", ...remote, oauth: false } } },
        "Add Twiggy to your global OpenCode config.", "Run opencode mcp list and start a new session.");
    case "Copilot CLI":
    case "GitHub Copilot (VS Code)":
      return file("~/.copilot/mcp-config.json", servers({ type: "http", ...remote, tools: ["*"] }),
        agent === "GitHub Copilot (VS Code)" ? "Use the GitHub Copilot harness in VS Code. Edit its global MCP file on the machine running Copilot."
          : "Edit your personal Copilot MCP file. If you set COPILOT_HOME, use that folder instead.");
    case "Antigravity":
    case "Windsurf":
      return file("mcp_config.json", servers({ serverUrl: url, headers }),
        agent === "Antigravity" ? "Open the MCP server settings in Antigravity and edit the raw config."
          : "In Cascade’s MCP menu, choose Open MCP config file.");
    case "Cline":
      return file("cline_mcp_settings.json", servers({ type: "streamableHttp", ...remote }), "In Cline, open MCP Servers and edit the MCP settings file.");
    case "Kiro":
      return file("~/.kiro/settings/mcp.json", servers(remote), "Edit your user-level Kiro MCP settings.");
    case "Qwen Code":
      return file("~/.qwen/settings.json", servers({ httpUrl: url, headers }), "Edit your personal Qwen Code settings.", "Open Qwen Code and run /mcp.");
    case "Zed":
      return file("settings.json", { context_servers: { twiggy: remote } }, "Open Zed’s user settings as JSON.");
    case "Any MCP client":
      return {
        instructions: "Choose Streamable HTTP. Use the Authorization value for a custom header or just the token for a bearer token field.",
        snippets: [
          { label: "MCP server URL", text: url },
          { label: "Authorization", text: bearer },
          { label: "Token only", text: token },
        ],
        check: "Save and reconnect your agent.",
      };
  }
}

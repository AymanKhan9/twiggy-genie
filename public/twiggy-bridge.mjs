// Twiggy's optional local companion. Requires Node 22+ and the user's own signed-in CLIs.
import { createServer } from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { accessSync, constants, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { delimiter, isAbsolute, join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { stripVTControlCharacters } from "node:util";

const port = 43821;
const host = "127.0.0.1";
const production = "https://twiggy-genie-nu-ten.vercel.app";
const validModel = /^[a-zA-Z0-9][a-zA-Z0-9_./:+-]{0,99}$/;
const option = (model, flag = "--model") => model ? [flag, model] : [];
// All executables and options are chosen here. No browser-provided command or shell.
export const adapters = {
  Codex: {
    bin: "codex",
    args: (model) => ["exec", "--ignore-user-config", "--ephemeral", "--no-read-memories", "--no-subagents",
      "--skip-git-repo-check", "--sandbox", "read-only", "--web-search", "disabled",
      ...["shell_tool", "unified_exec", "apps", "plugins", "view_image", "image_generation", "hooks", "browser_use", "browser_use_external",
        "computer_use", "multi_agent", "goals", "tool_suggest"].flatMap(f => ["--disable", f]),
      ...option(model), "-"],
    models() {
      const path = join(process.env.CODEX_HOME || join(homedir(), ".codex"), "models_cache.json");
      return JSON.parse(readFileSync(path, "utf8")).models.filter(m => m.visibility === "list").map(m => m.slug);
    },
  },
  "Claude Code": {
    bin: "claude",
    args: model => ["-p", "--safe-mode", "--restricted", "--strict-mcp-config", "--tools", "", "--no-session-persistence",
      "--output-format", "text", ...option(model)],
    models: () => ["opus", "sonnet", "haiku"],
  },
  Pi: {
    bin: "pi",
    args: model => ["--print", "--no-tools", "--no-extensions", "--no-context-files", "--no-mcp",
      "--no-skills", "--no-prompt-templates", "--no-session", ...option(model)],
  },
  "Gemini CLI": {
    bin: "gemini",
    args: model => ["--skip-trust", "--admin-policy", "deny.toml", "--extensions", "none", "--allowed-mcp-server-names", "twiggy-none",
      "--output-format", "text", ...option(model), "-p", "Respond to the request on stdin with JSON only."],
  },
  OpenCode: {
    bin: "opencode",
    args: model => ["run", "--pure", "--agent", "twiggy", ...option(model)],
    env: {
      OPENCODE_CONFIG_CONTENT: '{"agent":{"twiggy":{"mode":"primary","permission":{"*":"deny"}}}}',
      OPENCODE_PERMISSION: '{"*":"deny"}', OPENCODE_DISABLE_CLAUDE_CODE: "true" },
  },
  // These clients may have their own tools. Require explicit per-turn terminal approval.
  Antigravity: { bin: "agy", confirm: true, args: (m, p) => ["--no-server", "--sandbox", "--mode", "plan", ...option(m), "-p", p] },
  OpenClaw: { bin: "openclaw", confirm: true, args: m => ["agent", ...option(m), "--session-id", randomUUID(), "--message-file", "-"] },
  "Copilot CLI": { bin: "copilot", confirm: true, args: (m,p) => ["--no-custom-instructions", "--silent", ...option(m), "-p", p] },
  Cursor: { bin: "cursor-agent", confirm: true, args: (m,p) => ["--mode", "ask", "--output-format", "text", ...option(m), "--print", p] },
  Kiro: { bin: "kiro-cli", confirm: true, args: (m,p) => ["chat", "--no-interactive", ...option(m), p] },
  "Qwen Code": { bin: "qwen", confirm: true, args: (m,p) => ["--approval-mode", "plan", ...option(m), "-p", p] },
  Cline: { bin: "cline", confirm: true, args: (m,p) => ["--plan", ...option(m), p] },
};

function executable(bin) {
  for (const folder of (process.env.PATH || "").split(delimiter).filter(isAbsolute)) {
    const path = join(folder, bin + (process.platform === "win32" ? ".exe" : ""));
    try { accessSync(path, constants.X_OK); return path; } catch {}
  }
}

export function discover(extra = {}) {
  const installed = new Map();
  const trusted = new Set((process.env.TWIGGY_TRUSTED_CLIS || "").split(","));
  for (const [name, adapter] of Object.entries(adapters)) {
    if (adapter.confirm && !trusted.has(adapter.bin)) continue;
    const path = executable(adapter.bin);
    if (!path || (adapter.confirm && !process.stdin.isTTY)) continue;
    let models = [];
    try { models = adapter.models?.() || []; } catch {}
    const custom = extra[adapter.bin] ?? [];
    if (!Array.isArray(custom)) throw Error("Expected a list of model IDs for " + name);
    for (const model of new Set(["", ...models, ...custom])) {
      if (typeof model !== "string" || (model && !validModel.test(model))) continue;
      const id = adapter.bin + ":" + model;
      installed.set(id, { path, adapter, choice: { id, name, model, confirm: !!adapter.confirm } });
    }
  }
  return installed;
}

async function approve(name, prompt, signal) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    console.log("\n%s may run tools with your permissions, and the prompt may be visible to other local users. Review before sending:", name);
    console.log(JSON.stringify(prompt).replace(/[\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ""));
    return (await terminal.question("Send to " + name + "? Type yes to continue: ", { signal })) === "yes";
  } finally { terminal.close(); }
}

export async function generate(entry, prompt, signal) {
  const { path, adapter, choice } = entry;
  if (adapter.confirm && !await approve(choice.name, prompt, signal)) throw Error("Request declined");
  signal.throwIfAborted();
  signal = AbortSignal.any([signal, AbortSignal.timeout(120000)]);
  const cwd = mkdtempSync(join(tmpdir(), "twiggy-agent-"));
  try {
    if (adapter.bin === "gemini") writeFileSync(join(cwd, "deny.toml"), '[[rule]]\ntoolName = "*"\ndecision = "deny"\npriority = 999\n');
    const args = adapter.args(choice.model, prompt);
    // Never pass Twiggy server secrets or bridge pairing data to a CLI.
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
      /^(PATH|HOME|USER|LOGNAME|LANG|LC_\w+|TMPDIR|XDG_\w+|DBUS_SESSION_BUS_ADDRESS|SystemRoot|USERPROFILE|APPDATA|LOCALAPPDATA|CODEX_HOME|CLAUDE_CONFIG_DIR|PI_CODING_AGENT_DIR|HTTPS?_PROXY|NO_PROXY|NODE_EXTRA_CA_CERTS|GOOGLE_CLOUD_PROJECT|GOOGLE_CLOUD_LOCATION)$/i.test(key)));
    const text = await new Promise((ok, fail) => {
      const child = spawn(path, args, { cwd, env: { ...env, NO_COLOR: "1", ...adapter.env }, shell: false,
        detached: process.platform !== "win32", stdio: ["pipe", "pipe", "pipe"] });
      let output = "";
      let failure = "";
      child.stderr.setEncoding("utf8").on("data", chunk => { failure = (failure + chunk).slice(-8192); });
      const stop = () => {
        try { if (process.platform === "win32") child.kill(); else process.kill(-child.pid, "SIGKILL"); } catch {}
      };
      signal.addEventListener("abort", stop, { once: true });
      child.on("error", fail);
      child.stdin.on("error", () => {});
      child.stdin.end(args.includes(prompt) ? "" : prompt);
      child.stdout.setEncoding("utf8").on("data", chunk => {
        output += chunk;
        if (output.length > 128000) stop();
      });
      child.on("close", code => {
        signal.removeEventListener("abort", stop);
        if (code !== 0 || !output.trim() || output.length > 128000 || signal.aborted) {
          const reason = /invalid_grant|refresh token expired|please log in|authentication required/i.test(failure) ? "login"
            : /no longer supported/i.test(failure) ? "upgrade"
            : /quota|rate limit|too many requests/i.test(failure) ? "quota" : signal.aborted ? "interrupted" : "unavailable";
          console.error("%s did not finish (%s). Run %s directly to check access.", choice.name, reason, adapter.bin);
          fail(Error(reason));
        }
        else ok(output);
      });
    });
    return stripVTControlCharacters(text).trim();
  } finally { rmSync(cwd, { recursive: true, force: true }); }
}

export function bridge(origin, key, installed, run = generate) {
  let busy = false;
  const shutdown = new AbortController();
  const server = createServer(async (req, res) => {
    const send = (status, data) => {
      res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
      res.end(JSON.stringify(data));
    };
    if (req.headers.host !== host + ":" + port || req.headers.origin !== origin) return send(403, {});
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "POST");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") return send(204, {});
    if (req.method !== "POST" || req.headers.authorization !== "Bearer " + key) return send(403, {});
    if (req.url === "/models") return send(200, { models: [...installed.values()].map(v => v.choice) });
    if (req.url !== "/generate" || req.headers["content-type"] !== "application/json") return send(400, {});
    const aborted = new AbortController();
    res.on("close", () => aborted.abort());
    let request;
    try {
      let body = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        body += part;
        if (body.length > 48000) return send(413, {});
      }
      request = JSON.parse(body);
    } catch { return send(400, {}); }
    const entry = installed.get(request?.id);
    if (!entry || typeof request.prompt !== "string" || !request.prompt.startsWith("Twiggy Genie\n") || request.prompt.includes("\0")) return send(400, {});
    if (busy) return send(409, {});
    busy = true;
    try {
      const signal = AbortSignal.any([aborted.signal, shutdown.signal]);
      const text = await run(entry, request.prompt, signal);
      send(200, { text });
    } catch (error) {
      const known = ["login", "quota", "upgrade", "interrupted", "Request declined"];
      send(502, { reason: known.includes(error.message) ? error.message : "unavailable" });
    }
    finally { busy = false; }
  });
  server.shutdown = () => {
    shutdown.abort();
    server.close();
    server.closeAllConnections();
  };
  return server;
}

if (process.argv[1] && realpathSync(resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  const origin = process.argv[2] || production;
  if (origin !== production && !/^http:\/\/(localhost|127\.0\.0\.1):\d{1,5}$/.test(origin)) throw Error("Unexpected website origin");
  const key = randomBytes(24).toString("base64url");
  const installed = discover(JSON.parse(process.env.TWIGGY_MODELS || "{}"));
  if (!installed.size) throw Error("Install and sign in to a supported CLI first.");
  const server = bridge(origin, key, installed);
  for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(name, server.shutdown);
  server.on("error", error => {
    console.error(error.code === "EADDRINUSE" ? "The companion port is busy. Close the other companion before starting another." : "Could not start the companion.");
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    console.log("Twiggy local agents:", [...new Set([...installed.values()].map(e => e.choice.name))].join(", "));
    console.log("In %s → Connect your AI → Local agents, enter this private code:\n%s", origin, key);
    console.log("Selected agents use your account and may bill you. Keep this window open. Ctrl+C disconnects.");
  });
}

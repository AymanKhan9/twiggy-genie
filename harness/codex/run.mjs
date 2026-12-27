import { Codex } from "@openai/codex-sdk";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const home = resolve(".twiggy-codex");
const env = { CODEX_HOME: home, HOME: process.env.HOME, PATH: process.env.PATH };
const sessionFile = resolve(home, "auth.json");
const session = () => readFileSync(sessionFile, "utf8");

// The app server owns device authorization and token exchange. Only the challenge
// is displayed in the browser. The SDK reads the resulting private Codex home.
async function signIn() {
  const child = spawn(process.execPath, ["node_modules/@openai/codex/bin/codex.js", "app-server",
    "-c", 'cli_auth_credentials_store="file"'], { env, stdio: ["pipe", "pipe", "ignore"] });
  const send = (method, params, id) => child.stdin.write(JSON.stringify({ method, params, id }) + "\n");
  child.stdin.on("error", () => {});
  const lines = createInterface({ input: child.stdout });
  send("initialize", { clientInfo: { name: "twiggy", title: "Twiggy Genie", version: "1.0.0" } }, 1);
  let loginId;
  try {
    for await (const line of lines) {
      const { id, method, result, params, error } = JSON.parse(line);
      if (error) throw Error("Codex sign-in failed");
      if (id === 1) {
        send("initialized", {});
        send("account/login/start", { type: "chatgptDeviceCode" }, 2);
      } else if (id === 2) {
        loginId = result.loginId;
        writeFileSync("challenge.json", JSON.stringify({ url: result.verificationUrl, code: result.userCode }), { mode: 0o600 });
      } else if (method === "account/login/completed" && loginId && params.loginId === loginId) {
        if (!params.success) throw Error("Login declined");
        send("account/read", { refreshToken: false }, 3);
      } else if (id === 3) {
        if (result.account?.type !== "chatgpt") throw Error("No account");
        send("model/list", { limit: 100 }, 4);
      } else if (id === 4) {
        const models = result.data.filter(m => !m.hidden && /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/.test(m.model))
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault)).map(m => m.model);
        return { session: session(), models };
      }
    }
    throw Error("Codex ended");
  } finally {
    lines.close();
    child.stdin.end();
    child.kill();
  }
}

export async function run(job) {
  mkdirSync(home, { mode: 0o700 });
  if (job.login) return signIn();
  if (job.session) writeFileSync(sessionFile, job.session, { mode: 0o600 });
  else if (!job.key) throw Error("Sign in first");
  const features = Object.fromEntries(["shell_tool", "unified_exec", "apps", "plugins", "view_image", "image_generation",
    "hooks", "browser_use", "browser_use_external", "computer_use", "multi_agent", "goals", "tool_suggest"].map(id => [id, false]));
  const codex = new Codex({ env, apiKey: job.key, config: { features, cli_auth_credentials_store: "file" } });
  const thread = codex.startThread({ model: job.model, skipGitRepoCheck: true, sandboxMode: "read-only",
    webSearchMode: "disabled", networkAccessEnabled: false, approvalPolicy: "never" });
  const { finalResponse } = await thread.run(job.prompt);
  return { text: finalResponse, session: job.session ? session() : undefined };
}

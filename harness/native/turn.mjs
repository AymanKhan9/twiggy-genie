import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";

const { agent, model, prompt } = JSON.parse(readFileSync("turn.json", "utf8"));
unlinkSync("turn.json");
const claude = agent === "claude";
const override = model === "default" ? [] : ["--model", model];
const deny = ["command", "read_file", "write_file", "read_url", "execute_url", "download_url", "mcp"].map(name => name + "(*)");
const args = claude ?
  ["--print", "--no-session-persistence", "--strict-mcp-config", "--tools", "", "--permission-mode", "dontAsk", ...override] :
  ["--no-server", "--mode", "plan", "--sandbox", "--settings", JSON.stringify({ permissions: { deny } }), ...override, "-p", prompt];
const result = spawnSync(claude ? "./claude" : "./antigravity", args, {
  input: claude ? prompt : "", encoding: "utf8", timeout: 72000, killSignal: "SIGKILL",
});
if (result.status !== 0 || !result.stdout || result.stdout.length > 24000) process.exit(1);
writeFileSync("answer", result.stdout, { mode: 0o600 });

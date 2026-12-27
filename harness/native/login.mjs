// This page and the CLI run together in one user's sandbox. Its short-lived
// fragment is never sent in a URL request, and only this process handles stdin.
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { stripVTControlCharacters } from "node:util";

const { agent, ticket, parent, origin } = JSON.parse(readFileSync("start.json", "utf8"));
unlinkSync("start.json");
const claude = agent === "claude";
const binary = claude ? "./claude" : "./antigravity";
const cli = spawn(binary, claude ? ["auth", "login"] : ["login", "--no-browser"], {
  env: { ...process.env, BROWSER: "/bin/false" },
});
let link, used = false, output = "";
const nonce = randomBytes(20).toString("hex");
const html = readFileSync("login.html", "utf8").replaceAll("NONCE", nonce).replaceAll("PROVIDER", claude ? "Claude" : "Google");
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; frame-ancestors ${parent}; base-uri 'none'; form-action 'none'`);
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method === "GET" && req.url === "/") {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.end(html);
  }
  if (req.method !== "POST" || req.headers.origin !== origin || req.headers.authorization !== "Bearer " + ticket || used) {
    return res.writeHead(403).end();
  }
  if (req.url === "/link") return res.end(link);
  if (req.url !== "/stdin") return res.writeHead(404).end();
  let input = "";
  try {
    for await (const chunk of req) {
      input += chunk;
      if (input.length > 4096) return res.writeHead(413).end();
    }
    if (used || !/^[!-~]{4,4096}$/.test(input)) return res.writeHead(400).end();
    used = true;
    cli.stdin.write(input + "\n");
    setTimeout(() => process.exit(1), 45000).unref();
    res.end("sent");
  } catch { res.writeHead(400).end(); }
});
for (const fd of [cli.stdout, cli.stderr]) fd.on("data", bytes => {
  if (link) return;
  output += stripVTControlCharacters(bytes.toString());
  const match = output.match(/https:\/\/[^\s]+(?=\s)/g)?.find(s => s.startsWith(claude ?
    "https://claude.ai/oauth/authorize?" : "https://accounts.google.com/o/oauth2/auth?"));
  if (!match) return;
  link = match;
  output = "";
  server.listen(3456, "0.0.0.0", () => writeFileSync("ready", "1"));
});
cli.stdin.on("error", () => process.exit(1));
cli.on("close", code => {
  server.close();
  if (code !== 0 || !used) process.exit(1);
  const status = spawnSync(binary, claude ? ["auth", "status"] : ["login", "--status"], { timeout: 12000 });
  if (status.status !== 0) process.exit(1);
  let models = ["default"];
  if (claude) models.push("sonnet", "opus", "haiku");
  else {
    const list = spawnSync(binary, ["models"], { encoding: "utf8", timeout: 14000 });
    for (const line of (list.stdout ?? "").split("\n")) {
      const id = line.split("\t")[0];
      if (line.includes("\t") && /^[\w.-]{1,90}$/.test(id)) models.push(id);
    }
  }
  writeFileSync("models.json", JSON.stringify([...new Set(models)].slice(0,100)));
  process.exit(0);
});
setTimeout(() => process.exit(1), 185000).unref();

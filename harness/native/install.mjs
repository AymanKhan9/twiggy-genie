import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createWriteStream, createReadStream, unlinkSync } from "node:fs";
import { pipeline } from "node:stream/promises";

const claude = process.argv[2] === "claude";
const archive = claude ? {
  url: "https://registry.npmjs.org/@anthropic-ai/claude-code-linux-x64/-/claude-code-linux-x64-2.1.358.tgz",
  digest: "hJzq7K+oWwLZAe6VlpCAvk2WE3ZQKybzSveBE3a+9VD5ICQHkoc+J5wu1aiabJuTafMImHES9i9CQYI6LfF1KA==",
} : {
  url: "https://storage.googleapis.com/antigravity-public/antigravity-cli/1.6.4-4620199824064512/linux-x64/cli_linux_x64.tar.gz",
  digest: "ec5844c3130cd78b9ccdb10ec9bf6f6ec960933b4cc3efe7c23c6a80b4635591d2a4b3cc9d8e25c5afe0b60adddca3452cbea67112bade42f09240ad5e1d3272",
};
const response = await fetch(archive.url, { redirect: "error" });
if (!response.ok) throw Error("download failed");
await pipeline(response.body, createWriteStream("release.tgz"));
const hash = createHash("sha512");
for await (const block of createReadStream("release.tgz")) hash.update(block);
if (hash.digest(claude ? "base64" : "hex") !== archive.digest) throw Error("unexpected archive");
execFileSync("tar", ["-xzf", "release.tgz", ...(claude ? ["--strip-components=1", "package/claude"] : ["antigravity"])]);
unlinkSync("release.tgz");
execFileSync(claude ? "./claude" : "./antigravity", ["--version"]);

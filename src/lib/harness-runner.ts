import { Sandbox } from "@vercel/sandbox";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { RuleError } from "./errors";

const domains = {
  codex: ["auth.openai.com", "api.openai.com", "chatgpt.com", "*.chatgpt.com"],
  claude: ["api.anthropic.com"],
  pi: ["generativelanguage.googleapis.com"],
  opencode: ["generativelanguage.googleapis.com"],
};
export type Runtime = keyof typeof domains;
export const challenge = z.object({
  url: z.literal("https://auth.openai.com/codex/device"),
  code: z.string().regex(/^[A-Z0-9-]{6,20}$/i),
});
export type Challenge = z.infer<typeof challenge>;
type Job = { login: true } | { prompt: string; model: string; key?: string; session?: string };

export async function runSandbox(runtime: Runtime, job: Job, abort: AbortSignal, onCode?: (data: Challenge) => void) {
  const timeout = onCode ? 220_000 : 95_000;
  const signal = AbortSignal.any([abort, AbortSignal.timeout(timeout)]);
  let box: Sandbox | undefined;
  let stage = "start";
  try {
    box = await Sandbox.create({
      timeout, signal, persistent: false,
      networkPolicy: { allow: ["registry.npmjs.org"] },
    });
    stage = "install";
    const files = ["package.json", "package-lock.json", "run.mjs", "worker.mjs"];
    await box.writeFiles(await Promise.all(files.map(async path => ({
      path, content: await readFile(join(process.cwd(), "harness", path === "worker.mjs" ? "" : runtime, path)),
    }))), { signal });
    const install = await box.runCommand("npm", ["ci", "--ignore-scripts", "--no-audit", "--no-fund", "--fetch-retries=1"], { signal });
    if (install.exitCode) throw Error();
    // Remove registry access before sending any user data or credentials.
    stage = "configure";
    await box.updateNetworkPolicy({ allow: domains[runtime] }, { signal });
    await box.writeFiles([{ path: "job.json", content: Buffer.from(JSON.stringify(job)), mode: 0o600 }], { signal });
    stage = "run";
    const cmd = await box.runCommand({ cmd: "node", args: ["worker.mjs"], signal, detached: true });
    const done = cmd.wait({ signal });
    if (onCode) {
      while (!await Promise.race([done, delay(900, null)])) {
        const file = await box.readFileToBuffer({ path: "challenge.json" }, { signal });
        if (file) {
          onCode(challenge.parse(JSON.parse(file.toString())));
          break;
        }
      }
    }
    if ((await done).exitCode !== 0) throw Error();
    const file = await box.readFileToBuffer({ path: "result.json" }, { signal });
    if (!file || file.length > 100_000) throw Error();
    return JSON.parse(file.toString()) as unknown;
  } catch {
    console.warn("Harness failed", runtime, stage, signal.aborted ? "stopped" : "failed");
    throw new RuleError("UNAVAILABLE", stage !== "run" ? "Could not start the agent. Please try again." :
      onCode ? "Codex sign-in did not complete. Check device code login in ChatGPT settings and try again." :
      "The agent could not respond. Check its connection, model access and usage limits.");
  } finally {
    await box?.stop().catch(() => {});
  }
}

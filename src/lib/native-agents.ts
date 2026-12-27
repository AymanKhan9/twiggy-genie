import { Sandbox } from "@vercel/sandbox";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { z } from "zod";
import { pool } from "./db";
import { RuleError } from "./errors";
import type { NativeAgent, NativeModels } from "./model-key";

const week = 7 * 86400000;
const port = 3456;
const modelIds = z.array(z.string().regex(/^[\w.-]{1,90}$/)).min(1).max(100);
const asset = async (path: string) => ({ path, content: await readFile(join(process.cwd(), "harness/native", path)) });
const unavailable = () => new RuleError("UNAVAILABLE", "The agent is busy or disconnected. Check Chat agents and try again.");
const renew = "now() + interval '7 days'";
const destroy = async (box: Sandbox) => box.delete({ deleteOrphanSnapshots: true });

export async function nativeModels(user: string): Promise<NativeModels> {
  const { rows } = await pool.query<{ agent: NativeAgent; models: string[] }>(
    "select agent, models from native_agents where user_id=$1 and expires_at>now() and cardinality(models)>0", [user]);
  return Object.fromEntries(rows.map(row => [row.agent, row.models]));
}

export async function disconnectNative(user: string, agent: NativeAgent, pendingOnly = false) {
  const { rows } = await pool.query("delete from native_agents where user_id=$1 and agent=$2 and (not $3::boolean or cardinality(models)=0) returning box_name", [user, agent, pendingOnly]);
  // The stream owns a pending machine and destroys it when the CLI exits.
  // Removing its reservation here also prevents any late approval being saved.
  if (!rows.length || pendingOnly) return;
  try {
    const box = await Sandbox.get({ name: rows[0].box_name, resume: false });
    await destroy(box);
  } catch {
    throw new RuleError("UNAVAILABLE", "Access removed. Could not confirm sandbox deletion. Revoke access with your provider too.");
  }
}

export async function connectNative(user: string, agent: NativeAgent, parent: string, abort: AbortSignal, ready: (frame: string) => void) {
  const name = "twiggy-" + randomUUID();
  const signal = AbortSignal.any([abort, AbortSignal.timeout(235000)]);
  const claim = await pool.query(`insert into native_agents(user_id,agent,box_name,expires_at)
    values($1,$2,$3,now()+interval '5 minutes') on conflict(user_id,agent) do update
    set box_name=$3, models='{}', busy_until=null, expires_at=excluded.expires_at where native_agents.expires_at<=now()`, [user, agent, name]);
  if (!claim.rowCount) throw new RuleError("INVALID_INPUT", "A connection is already active. Reload or finish the open sign-in.");
  let box: Sandbox | undefined;
  let saved = false;
  try {
    const claude = agent === "claude";
    box = await Sandbox.create({
      name, persistent: true, ports: [port], timeout: 245000, signal,
      snapshotExpiration: week, keepLastSnapshots: { count: 1, expiration: week },
      networkPolicy: { allow: [claude ? "registry.npmjs.org" : "storage.googleapis.com"] },
    });
    const origin = box.domain(port);
    const ticket = randomBytes(32).toString("hex");
    await box.writeFiles(await Promise.all(["install.mjs", "login.html", "login.mjs"].map(asset)), { signal });
    const installed = await box.runCommand("node", ["install.mjs", agent], { signal });
    if (installed.exitCode) throw unavailable();
    await box.update({ networkPolicy: { allow: claude ? ["*.anthropic.com", "anthropic.com", "claude.ai", "*.claude.ai", "*.claude.com", "claude.com"]
      : ["*.googleapis.com", "*.google.com", "*.gstatic.com"] } }, { signal });
    await box.writeFiles([{ path: "start.json", mode: 0o600, content: Buffer.from(JSON.stringify({ parent, origin, ticket, agent })) }], { signal });
    const child = await box.runCommand({ cmd: "node", args: ["login.mjs"], detached: true, signal });
    const done = child.wait({ signal });
    while (!await Promise.race([done, delay(800, null)])) {
      if (await box.readFileToBuffer({ path: "ready" }, { signal })) {
        ready(origin + "/#" + ticket);
        break;
      }
    }
    if ((await done).exitCode !== 0) throw unavailable();
    const file = await box.readFileToBuffer({ path: "models.json" }, { signal });
    const models = modelIds.parse(JSON.parse(file!.toString()));
    await box.update({ ports: [] }, { signal });
    await box.stop({ signal });
    signal.throwIfAborted();
    const updated = await pool.query(`update native_agents set models=$4,expires_at=${renew}
      where user_id=$1 and agent=$2 and box_name=$3`, [user, agent, name, models]);
    if (!updated.rowCount) throw unavailable();
    saved = true;
    return models;
  } finally {
    if (!saved) {
      if (box) await destroy(box).catch(() => {});
      await pool.query("delete from native_agents where user_id=$1 and agent=$2 and box_name=$3", [user, agent, name]);
    }
  }
}

export async function runNative(user: string, agent: NativeAgent, model: string, prompt: string, abort: AbortSignal) {
  const { rows } = await pool.query(`update native_agents set busy_until=now()+interval '125 seconds'
    where user_id=$1 and agent=$2 and $3=any(models) and expires_at>now() and (busy_until is null or busy_until<now())
    returning box_name`, [user, agent, model]);
  if (!rows.length) throw unavailable();
  const owner = [user, agent, rows[0].box_name];
  const signal = AbortSignal.any([abort, AbortSignal.timeout(95000)]);
  let box: Sandbox | undefined;
  try {
    box = await Sandbox.get({ name: rows[0].box_name, resume: true, signal });
    await box.writeFiles([await asset("turn.mjs"), {
      path: "turn.json", mode: 0o600, content: Buffer.from(JSON.stringify({ agent, model, prompt })),
    }], { signal });
    const turn = await box.runCommand("node", ["turn.mjs"], { signal });
    if (turn.exitCode) throw unavailable();
    const output = await box.readFileToBuffer({ path: "answer" }, { signal });
    if (!output) throw unavailable();
    return output.toString();
  } catch {
    throw new RuleError("UNAVAILABLE", "Agent unavailable. Check your subscription or reconnect under Chat agents.");
  } finally {
    if (box) {
      await box.runCommand("rm", ["-f", "answer", "turn.json"]).catch(() => {});
      await box.stop().catch(() => {});
    }
    const released = await pool.query(`update native_agents set busy_until=null,expires_at=${renew}
      where user_id=$1 and agent=$2 and box_name=$3`, owner);
    if (!released.rowCount) throw unavailable();
  }
}

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { seal, unseal } from "./connections";
import { pool } from "./db";
import { RuleError } from "./errors";
import { runSandbox, type Challenge } from "./harness-runner";

const context = (id: string) => "codex-session:" + id;
const expired = () => new RuleError("INVALID_INPUT", "Sign in to Codex again or choose another model.");
const session = z.string().min(1).max(64000).refine(value => {
  try {
    const stored = JSON.parse(value);
    return stored?.auth_mode === "chatgpt" || (stored?.auth_mode == null && !!stored?.tokens?.refresh_token);
  } catch { return false; }
});
const login = z.object({
  models: z.array(z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,99}$/)).min(1).max(100),
  session,
});

export async function codexModels(user: string): Promise<string[]> {
  const { rows } = await pool.query("select models from codex_sessions where user_id=$1 and encrypted_session is not null", [user]);
  return rows[0]?.models ?? [];
}

export async function signInCodex(user: string, signal: AbortSignal, onCode: (code: Challenge) => void) {
  const revision = randomUUID();
  // A later login or disconnect invalidates this attempt even if the user approves it afterwards.
  const claim = await pool.query(`insert into codex_sessions(user_id, revision) values($1,$2)
    on conflict(user_id) do update set revision=$2 where codex_sessions.encrypted_session is null`, [user, revision]);
  if (!claim.rowCount) throw new RuleError("INVALID_INPUT", "Codex is already connected. Reload the page.");
  try {
    const result = login.parse(await runSandbox("codex", { login: true }, signal, onCode));
    signal.throwIfAborted();
    const saved = await pool.query(`update codex_sessions set encrypted_session=$3, models=$4
      where user_id=$1 and revision=$2`, [user, revision, seal(result.session, context(user)), result.models]);
    if (!saved.rowCount) throw expired();
    return result.models;
  } finally {
    await pool.query("delete from codex_sessions where user_id=$1 and revision=$2 and encrypted_session is null", [user, revision]);
  }
}

export async function runCodex(user: string, model: string, prompt: string, signal: AbortSignal) {
  // Serialize refresh-token rotation. A crashed worker loses its lease automatically.
  const revision = randomUUID();
  const { rows } = await pool.query(`update codex_sessions set revision=$2, busy_until=now()+interval '115 seconds'
    where user_id=$1 and $3=any(models) and encrypted_session is not null and (busy_until is null or busy_until<now())
    returning encrypted_session`, [user, revision, model]);
  if (!rows.length) {
    if ((await codexModels(user)).includes(model)) throw new RuleError("UNAVAILABLE", "Codex is already answering. Try again shortly.");
    throw expired();
  }
  try {
    const current = unseal(rows[0].encrypted_session, context(user));
    const result = z.object({ session, text: z.string() }).parse(
      await runSandbox("codex", { session: current, model, prompt }, signal));
    const saved = await pool.query("update codex_sessions set encrypted_session=$3 where user_id=$1 and revision=$2",
      [user, revision, seal(result.session, context(user))]);
    if (!saved.rowCount) throw expired();
    return result.text;
  } finally {
    await pool.query("update codex_sessions set busy_until=null where user_id=$1 and revision=$2", [user, revision]);
  }
}

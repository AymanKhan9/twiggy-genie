import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { pool } from "./db";
import { RuleError } from "./errors";
import { parseModelKey, type ModelKey, type Provider } from "./model-key";

function encryptionKey() {
  const secret = process.env.MODEL_KEY_SECRET || process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) throw new RuleError("UNAVAILABLE", "Account storage is unavailable.");
  return hkdfSync("sha256", secret, "twiggy", "provider-connections-v1", 32);
}

export function seal(value: string, context: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

export function unseal(value: string, context: string) {
  const bytes = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
}

export const canLink = (email: string) => !email.toLowerCase().endsWith("@demo.twiggy.example");

export async function saveConnection(user: { id: string; email: string }, credential: ModelKey) {
  if (!canLink(user.email)) throw new RuleError("INVALID_INPUT", "Use a personal Twiggy account to save connections.");
  const { provider, key } = credential;
  const encrypted = seal(key, `key:${user.id}:${provider}`);
  await pool.query(
    `insert into model_connections (user_id, provider, encrypted_key) values ($1,$2,$3)
     on conflict (user_id, provider) do update set encrypted_key = excluded.encrypted_key`,
    [user.id, provider, encrypted],
  );
}

export async function listConnections(userId: string): Promise<Provider[]> {
  const { rows } = await pool.query<{ provider: Provider }>("select provider from model_connections where user_id=$1", [userId]);
  return rows.map(({ provider }) => provider);
}

export async function removeConnection(userId: string, provider: Provider) {
  await pool.query("delete from model_connections where user_id=$1 and provider=$2", [userId, provider]);
}

export async function connectionKey(userId: string, provider: Provider) {
  const { rows } = await pool.query("select encrypted_key from model_connections where user_id=$1 and provider=$2", [userId, provider]);
  if (!rows.length) return;
  try {
    return parseModelKey(provider, unseal(rows[0].encrypted_key, `key:${userId}:${provider}`))?.key;
  } catch {
    throw new RuleError("UNAVAILABLE", "Reconnect this provider in Connect your AI.");
  }
}

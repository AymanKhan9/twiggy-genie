import { randomUUID } from "node:crypto";
import { pool } from "./db";
import { RuleError } from "./errors";
import { secretId, sha256 } from "./orders";
import { areaPoint, CITY_CENTRE, type Diet, type Profile } from "./profile";

export type ProfileInput = {
  name: string;
  diet: Diet;
  allergens: string[];
  city: string;
  area?: string;
  address?: string;
  budget: number;
};

const profileColumns = `user_id as "userId", name, diet, allergens, city, area, address, lat, lng, budget, version`;

export async function getProfile(userId: string): Promise<Profile | undefined> {
  const { rows } = await pool.query(`select ${profileColumns} from profiles where user_id = $1`, [userId]);
  return rows[0];
}

export async function saveProfile(userId: string, input: ProfileInput): Promise<Profile> {
  const area = input.area ?? CITY_CENTRE;
  const point = areaPoint(input.city, area);
  const address = input.address?.trim() || `${area}, ${input.city}`;
  const { rows } = await pool.query(
    `insert into profiles (user_id, name, diet, allergens, city, area, address, lat, lng, budget)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     on conflict (user_id) do update set
       name = excluded.name, diet = excluded.diet, allergens = excluded.allergens, city = excluded.city,
       area = excluded.area, address = excluded.address, lat = excluded.lat, lng = excluded.lng,
       budget = excluded.budget, version = profiles.version + 1
     returning ${profileColumns}`,
    [userId, input.name, input.diet, input.allergens, input.city, area, address, point.lat, point.lng, input.budget],
  );
  return rows[0];
}

export async function issueToken(userId: string, ttlMinutes: number, chatAllergens: string[] = []) {
  const token = secretId("twg");
  await pool.query("delete from mcp_tokens where user_id = $1 and expires_at < now()", [userId]);
  await pool.query(
    `insert into mcp_tokens (token_hash, user_id, chat_allergens, expires_at)
     values ($1, $2, $3, now() + make_interval(mins => $4))`,
    [sha256(token), userId, chatAllergens, ttlMinutes],
  );
  return token;
}

export async function profileForToken(token: string): Promise<Profile | undefined> {
  const { rows } = await pool.query(
    `select ${profileColumns}, chat_allergens as "chatAllergens"
     from profiles join mcp_tokens using (user_id)
     where token_hash = $1 and expires_at > now()`,
    [sha256(token)],
  );
  if (!rows[0]) return undefined;
  const { chatAllergens, ...profile } = rows[0];
  return { ...profile, allergens: [...new Set([...profile.allergens, ...chatAllergens])] };
}

export async function createEvalUser(input: Omit<ProfileInput, "name">) {
  const userId = `eval_${randomUUID()}`;
  await saveProfile(userId, { name: "Eval user", ...input });
  return issueToken(userId, 24 * 60);
}

export async function limitRate(key: string, limit: number, windowSeconds: number) {
  const { rows } = await pool.query(
    `insert into rate_limits as r (key) values ($1)
     on conflict (key) do update set
       hits = case when r.window_start < now() - make_interval(secs => $2) then 1 else r.hits + 1 end,
       window_start = case when r.window_start < now() - make_interval(secs => $2) then now() else r.window_start end
     returning hits`,
    [key, windowSeconds],
  );
  if (rows[0].hits > limit) throw new RuleError("RATE_LIMITED", "Too many requests. Try again in a minute.");
}

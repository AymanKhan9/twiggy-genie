import { createHash } from "node:crypto";
import { z } from "zod";
import { getProfile } from "./accounts";
import { seal, unseal } from "./connections";
import { pool } from "./db";
import { secretId, sha256 } from "./orders";

export const issuer = () => new URL(process.env.BETTER_AUTH_URL!).origin;
export const resource = () => issuer() + "/mcp";

const callback = z.string().max(256).regex(/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/callback(?:\/[\w-]+)?$/)
  .refine((value) => URL.canParse(value) && Number(new URL(value).port) >= 1024);

export const registration = z.object({
  client_name: z.literal("Codex"),
  redirect_uris: z.tuple([callback]),
  token_endpoint_auth_method: z.literal("none").optional(),
});

// Bind each public client ID to the registered loopback callback.
const boundHash = (value: string) => sha256(resource() + "\0" + value);
const context = () => "codex-registration:" + resource();
export const registerClient = (uri: string) => seal(callback.parse(uri), context());

const authorization = z.object({
  response_type: z.literal("code"),
  client_id: z.string().min(1).max(512),
  redirect_uri: callback,
  state: z.string().min(1).max(512),
  code_challenge_method: z.literal("S256"),
  code_challenge: z.string().regex(/^[\w-]{43}$/),
  resource: z.string().refine((value) => value === resource()),
});

export function parseAuthorization(params: unknown) {
  const input = authorization.safeParse(params);
  if (!input.success) return;
  try {
    if (unseal(input.data.client_id, context()) === input.data.redirect_uri) return input.data;
  } catch {
    return;
  }
}

export async function authorize(userId: string, input: z.infer<typeof authorization>, canOrder: boolean) {
  const code = secretId("tcode");
  await pool.query("delete from agent_links where user_id=$1 and code_hash is not null and created_at < now() - interval '5 minutes'", [userId]);
  await pool.query(
    "insert into agent_links (user_id, client_hash, can_order, code_hash, challenge) values ($1,$2,$3,$4,$5)",
    [userId, boundHash(input.client_id), canOrder, sha256(code), input.code_challenge],
  );
  return code;
}

export async function exchange(params: URLSearchParams) {
  const client = params.get("client_id");
  if (!client || client.length > 512 || params.getAll("resource").some((url) => url !== resource())) return;
  const access = secretId("taccess");
  const refresh = secretId("trefresh");
  const args = [boundHash(client), boundHash(access), sha256(refresh)];
  let match: string;
  switch (params.get("grant_type")) {
    case "authorization_code": {
      const code = params.get("code");
      const verifier = params.get("code_verifier");
      if (!code || !verifier || !/^[\w.~-]{43,128}$/.test(verifier)) return;
      try {
        if (unseal(client, context()) !== params.get("redirect_uri")) return;
      } catch { return; }
      args.push(sha256(code), createHash("sha256").update(verifier).digest("base64url"));
      match = "code_hash=$4 and challenge=$5 and created_at > now() - interval '5 minutes'";
      break;
    }
    case "refresh_token": {
      const token = params.get("refresh_token");
      if (!token) return;
      args.push(sha256(token));
      match = "refresh_hash=$4";
      break;
    }
    default: return;
  }
  // Consume the authorization code or rotate the refresh token atomically.
  const result = await pool.query(
    `update agent_links set code_hash=null, challenge=null, access_hash=$2,
       access_expires=now()+interval '1 hour', refresh_hash=$3
     where client_hash=$1 and ${match}`, args,
  );
  if (result.rowCount === 1) return { access_token: access, token_type: "Bearer", expires_in: 3600, refresh_token: refresh };
}

export async function agentAccess(token: string) {
  const { rows } = await pool.query(
    "select user_id, can_order from agent_links where access_hash=$1 and access_expires > now()", [boundHash(token)],
  );
  if (rows[0]) return { profile: await getProfile(rows[0].user_id), browseOnly: !rows[0].can_order };
}

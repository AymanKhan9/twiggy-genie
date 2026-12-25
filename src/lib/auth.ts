import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { profileForToken, getProfile } from "./accounts";
import { pool } from "./db";
import { RuleError } from "./errors";
import type { Profile } from "./profile";

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.BETTER_AUTH_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: { enabled: true, minPasswordLength: 8 },
  plugins: [nextCookies()],
});

export async function sessionUser(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session) throw new RuleError("UNAUTHENTICATED", "Log in first.");
  return session.user;
}

export function bearerToken(headers: Headers) {
  return headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
}

export async function requireProfile(headers: Headers): Promise<Profile> {
  const token = bearerToken(headers);
  if (token) {
    const profile = await profileForToken(token);
    if (!profile) throw new RuleError("UNAUTHENTICATED", "This token is invalid or has expired.");
    return profile;
  }
  const profile = await getProfile((await sessionUser(headers)).id);
  if (!profile) throw new RuleError("PROFILE_REQUIRED", "Complete your profile first.");
  return profile;
}

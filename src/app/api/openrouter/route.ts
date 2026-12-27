import { createHash, randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { limitRate } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { canLink, saveConnection, seal, unseal } from "@/lib/connections";
import { RuleError } from "@/lib/errors";
import { route } from "@/lib/http";
import { parseModelKey } from "@/lib/model-key";

const cookie = "twiggy-openrouter";
const path = "/api/openrouter";
const lifetime = 600;

export const POST = route(async (request) => {
  const user = await sessionUser(request.headers);
  const origin = new URL(process.env.BETTER_AUTH_URL || request.url).origin;
  if (!canLink(user.email) || request.headers.get("origin") !== origin || request.headers.get("x-model-user") !== user.id) {
    throw new RuleError("INVALID_INPUT", "Sign in with your own Twiggy account to connect OpenRouter.");
  }
  await limitRate(`link:${user.id}`, 8, 600);
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const params = new URLSearchParams({
    callback_url: origin + path,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    state,
    key_label: "Twiggy Genie",
  });
  const response = NextResponse.json({ url: `https://openrouter.ai/auth?${params}` });
  const payload = JSON.stringify({ verifier, state, expires: Date.now() + lifetime * 1000 });
  response.cookies.set(cookie, seal(payload, "link:" + user.id), {
    httpOnly: true, sameSite: "lax", secure: origin.startsWith("https:"), path, maxAge: lifetime,
  });
  return response;
});

export async function GET(request: NextRequest) {
  const finish = (result: "connected" | "failed") => {
    const destination = new URL("/welcome?openrouter=" + result, process.env.BETTER_AUTH_URL || request.url);
    const response = NextResponse.redirect(destination, 303);
    response.headers.set("Referrer-Policy", "no-referrer");
    response.headers.set("Cache-Control", "no-store");
    response.cookies.set(cookie, "", { path, maxAge: 0 });
    return response;
  };
  try {
    const user = await sessionUser(request.headers);
    const nonce = request.cookies.get(cookie)?.value;
    const code = request.nextUrl.searchParams.get("code");
    if (!nonce || !code || !canLink(user.email)) return finish("failed");
    const flow = JSON.parse(unseal(nonce, "link:" + user.id));
    if (flow.expires <= Date.now() || flow.state !== request.nextUrl.searchParams.get("state")) return finish("failed");
    const response = await fetch("https://openrouter.ai/api/v1/auth/keys", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(12000),
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, code_verifier: flow.verifier, code_challenge_method: "S256" }),
    });
    if (!response.ok) return finish("failed");
    const credential = parseModelKey("openrouter", (await response.json()).key);
    if (!credential) return finish("failed");
    await saveConnection(user, credential);
    return finish("connected");
  } catch {
    return finish("failed");
  }
}

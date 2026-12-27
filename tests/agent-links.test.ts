import { createHash, randomBytes, randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { profileForToken, saveProfile } from "@/lib/accounts";
import { agentAccess, authorize, exchange, parseAuthorization, registerClient, resource } from "@/lib/agent-links";
import { pool } from "@/lib/db";
import { connect } from "./helpers";

const callback = "http://127.0.0.1:49101/callback/test";
const verifier = randomBytes(32).toString("base64url");

function request() {
  return {
    state: "state", response_type: "code", resource: resource(),
    client_id: registerClient(callback), redirect_uri: callback, code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  };
}

test("a registration binds one local callback and the authorization requires PKCE and the Twiggy resource", () => {
  const input = request();
  expect(parseAuthorization(input)).toEqual(input);
  expect(() => registerClient("https://example.org/callback")).toThrow();
  expect(() => registerClient("http://127.0.0.1:4000/callback?next=other")).toThrow();
  expect(parseAuthorization({ ...input, redirect_uri: "http://127.0.0.1:4111/callback" })).toBeUndefined();
  expect(parseAuthorization({ ...input, resource: "https://example.org/mcp" })).toBeUndefined();
  expect(parseAuthorization({ ...input, code_challenge_method: "plain" })).toBeUndefined();
});

test.each([false, true])("OAuth grant, renewal and disconnect with ordering set to %s", async (canOrder) => {
  const user = "agent-test-" + randomUUID();
  await saveProfile(user, { name: "Test", city: "Bengaluru", diet: "veg", budget: 300, allergens: [] });
  try {
    const input = parseAuthorization(request())!;
    const code = await authorize(user, input, canOrder);
    const params = {
      grant_type: "authorization_code", code, client_id: input.client_id, redirect_uri: callback, code_verifier: verifier,
    };
    expect(await exchange(new URLSearchParams({ ...params, code_verifier: "a".repeat(43) }))).toBeUndefined();
    expect(await exchange(new URLSearchParams({ ...params, client_id: registerClient(callback) }))).toBeUndefined();
    const grants = await Promise.all([exchange(new URLSearchParams(params)), exchange(new URLSearchParams(params))]);
    expect(grants.filter(Boolean)).toHaveLength(1);
    const first = grants.find(Boolean)!;
    expect(await profileForToken(first.access_token)).toBeUndefined();
    const renew = new URLSearchParams({ grant_type: "refresh_token", refresh_token: first.refresh_token, client_id: input.client_id });
    const next = (await exchange(renew))!;
    expect(next.refresh_token).not.toBe(first.refresh_token);
    expect(await exchange(renew)).toBeUndefined();
    expect(await agentAccess(first.access_token)).toBeUndefined();
    const { client } = await connect(next.access_token);
    try {
      const names = (await client.listTools()).tools.map((tool) => tool.name);
      if (canOrder) expect(names).toHaveLength(8);
      else {
        expect(names).toEqual(["search_restaurants", "get_menu"]);
        const result = await client.callTool({ name: "view_cart", arguments: {} }).catch(() => ({ isError: true }));
        expect(result.isError).toBe(true);
      }
    } finally { await client.close(); }
    await pool.query("delete from agent_links where user_id=$1", [user]);
    expect(await agentAccess(next.access_token)).toBeUndefined();
    renew.set("refresh_token", next.refresh_token);
    expect(await exchange(renew)).toBeUndefined();
  } finally { await pool.query("delete from profiles where user_id=$1", [user]); }
});

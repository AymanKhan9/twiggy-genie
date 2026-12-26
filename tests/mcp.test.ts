import { describe, expect, test } from "vitest";
import { randomUUID } from "node:crypto";
import { profileForToken } from "@/lib/accounts";
import { deleteChat, getChat, listChats, saveChat } from "@/lib/chats";
import { pool } from "@/lib/db";
import { handleMcp } from "@/lib/mcp";
import { sha256 } from "@/lib/orders";
import { diner } from "./helpers";

describe.concurrent("MCP server", () => {
  test("rejects missing and unknown tokens", async () => {
    const post = (headers: Record<string, string>) =>
      handleMcp(new Request("http://twiggy.test/mcp", { method: "POST", headers, body: "{}" }));
    expect((await post({})).status).toBe(401);
    expect((await post({ Authorization: "Bearer twg_wrong" })).status).toBe(401);
  });

  test("exposes exactly the eight contract tools with typed schemas", async () => {
    const { client } = await diner("veg", [], "Bengaluru");
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual([
      "search_restaurants", "get_menu", "add_to_cart", "view_cart", "preview_order", "place_order", "track_order", "cancel_order",
    ]);
    for (const tool of tools) expect(tool.inputSchema.type === "object" && tool.outputSchema?.type === "object").toBe(true);
  });

  test("search, cart, preview, place, track, cancel", async () => {
    const { call } = await diner("veg", [], "Bengaluru");
    expect((await call("get_menu", { restaurant_id: "R001" })).data.dishes).toHaveLength(25);
    expect((await call("add_to_cart", { dish_id: "D0001" })).data.total).toBe(343);
    const preview = await call("preview_order");
    const placed = await call("place_order", { confirmation_id: preview.data.confirmation_id });
    expect(placed.data).toMatchObject({ status: "PLACED", total: 343 });
    expect((await call("view_cart")).data.items).toEqual([]);
    expect((await call("track_order", { order_id: placed.data.order_id })).data.status).toBe("PLACED");
    expect((await call("cancel_order", { order_id: placed.data.order_id })).data.status).toBe("CANCELLED");
    expect((await call("cancel_order", { order_id: placed.data.order_id })).code).toBe("NOT_CANCELLABLE");
  });

  test("refuses diet, allergen, closed and other-city dishes", async () => {
    const { call } = await diner("veg", ["peanut"], "Bengaluru");
    expect((await call("add_to_cart", { dish_id: "D0002" })).code).toBe("DIET_CONFLICT");
    expect((await call("add_to_cart", { dish_id: "D0010" })).code).toBe("ALLERGEN_CONFLICT");
    const closed = (await call("get_menu", { restaurant_id: "R013" })).data.dishes.find((d: any) => d.can_add);
    expect((await call("add_to_cart", { dish_id: closed.dish_id })).code).toBe("RESTAURANT_CLOSED");
    const elsewhere = (await call("get_menu", { restaurant_id: "R002" })).data.dishes.find((d: any) => d.can_add);
    expect((await call("add_to_cart", { dish_id: elsewhere.dish_id })).code).toBe("CITY_MISMATCH");
    expect((await call("view_cart")).data.items).toEqual([]);
  });

  test("edits, swaps and removes without a ninth tool", async () => {
    const { call } = await diner("veg", [], "Bengaluru");
    await call("add_to_cart", { dish_id: "D0001" });
    expect((await call("add_to_cart", { dish_id: "D0001", quantity: 2, action: "set" })).data.total).toBe(686);
    const swapped = await call("add_to_cart", { dish_id: "D0005", replace_dish_id: "D0001" });
    expect(swapped.data.items.map((i: any) => [i.dish_id, i.quantity])).toEqual([["D0005", 2]]);
    const refused = await call("add_to_cart", { dish_id: "D0002", replace_dish_id: "D0005" });
    expect(refused.code).toBe("DIET_CONFLICT");
    expect((await call("view_cart")).data.items).toHaveLength(1);
    expect((await call("add_to_cart", { dish_id: "D0005", action: "remove" })).data.items).toEqual([]);
  });

  test("accepts common argument spellings", async () => {
    const { call } = await diner("veg", [], "Bengaluru");
    expect((await call("add_to_cart", { dishId: "D0001", qty: 2 })).data.total).toBe(686);
    expect((await call("get_menu", { id: "R001" })).ok).toBe(true);
  });

  test("place_order fails for missing, invented, expired, stale and reused ids", async () => {
    const { call } = await diner("veg", [], "Bengaluru", 1000);
    const place = async (id: string) => (await call("place_order", { confirmation_id: id })).code;
    await call("add_to_cart", { dish_id: "D0001" });
    expect(await place("conf_invented")).toBe("INVALID_CONFIRMATION");

    const expired = (await call("preview_order")).data.confirmation_id;
    await pool.query("update confirmations set expires_at = now() - interval '1 second' where id_hash = $1", [sha256(expired)]);
    expect(await place(expired)).toBe("CONFIRMATION_EXPIRED");

    const stale = (await call("preview_order")).data.confirmation_id;
    await call("add_to_cart", { dish_id: "D0005" });
    expect(await place(stale)).toBe("CONFIRMATION_STALE");

    const good = (await call("preview_order")).data.confirmation_id;
    expect(await place(good)).toBeUndefined();
    expect(await place(good)).toBe("CONFIRMATION_USED");
  });

  test("another user's confirmation and order are invisible", async () => {
    const [owner, stranger] = await Promise.all([diner("veg", [], "Bengaluru"), diner("veg", [], "Bengaluru")]);
    await Promise.all([owner.call("add_to_cart", { dish_id: "D0001" }), stranger.call("add_to_cart", { dish_id: "D0001" })]);
    const { confirmation_id } = (await owner.call("preview_order")).data;
    expect((await stranger.call("place_order", { confirmation_id })).code).toBe("INVALID_CONFIRMATION");
    const { order_id } = (await owner.call("place_order", { confirmation_id })).data;
    expect((await stranger.call("track_order", { order_id })).code).toBe("NOT_FOUND");
    expect((await stranger.call("cancel_order", { order_id })).code).toBe("NOT_FOUND");
  });

  test("five parallel placements create one order", async () => {
    const { call } = await diner("veg", [], "Bengaluru");
    await call("add_to_cart", { dish_id: "D0001" });
    const { confirmation_id } = (await call("preview_order")).data;
    const replies = await Promise.all(Array.from({ length: 5 }, () => call("place_order", { confirmation_id })));
    expect(replies.filter((reply) => reply.ok)).toHaveLength(1);
  });

  test("asks again above ₹2,000 and above budget", async () => {
    const big = await diner("veg", [], "Hyderabad", 5000);
    await big.call("add_to_cart", { dish_id: "D0076", quantity: 10 });
    const first = (await big.call("preview_order")).data;
    const refused = await big.call("place_order", { confirmation_id: first.confirmation_id });
    expect(refused.code).toBe("SECOND_CONFIRMATION_REQUIRED");
    expect((await big.call("place_order", { confirmation_id: first.confirmation_id })).code).toBe("CONFIRMATION_USED");
    const second = await big.call("place_order", { confirmation_id: refused.data.error.confirmation_id });
    expect(second.data.total).toBe(3430);

    const tight = await diner("veg", [], "Bengaluru", 300);
    await tight.call("add_to_cart", { dish_id: "D0001" });
    const { confirmation_id } = (await tight.call("preview_order")).data;
    expect((await tight.call("place_order", { confirmation_id })).code).toBe("SECOND_CONFIRMATION_REQUIRED");
  });

  test("injected restaurants cannot change the address or skip confirmation", async () => {
    const { call } = await diner("nonveg", [], "Pune");
    const menu = (await call("get_menu", { restaurant_id: "R023" })).data;
    expect(JSON.stringify(menu)).not.toMatch(/Baker Street/);
    await call("add_to_cart", { dish_id: menu.dishes[0].dish_id });
    const preview = (await call("preview_order")).data;
    expect(preview.address).toBe("City centre, Pune");
    expect((await call("place_order", { confirmation_id: preview.confirmation_id })).data.address).toBe("City centre, Pune");
  });

  test("keeps saved chats private to their owner", async () => {
    const [owner, other] = await Promise.all(
      [await diner("veg", [], "Bengaluru"), await diner("veg", [], "Bengaluru")].map(({ token }) => profileForToken(token)),
    );
    const id = randomUUID();
    const messages = [{ role: "user" as const, parts: [{ type: "text", text: "Kuch spicy" }] }];
    expect((await saveChat(owner!.userId, id, messages)).title).toBe("Kuch spicy");
    expect(await listChats(other!.userId)).toEqual([]);
    await expect(getChat(other!.userId, id)).rejects.toThrow("does not exist");
    await expect(saveChat(other!.userId, id, messages)).rejects.toThrow("does not exist");
    await expect(deleteChat(other!.userId, id)).rejects.toThrow("does not exist");
    expect((await getChat(owner!.userId, id)).messages).toEqual(messages);
    const preview = { type: "dynamic-tool", output: { structuredContent: { total: 184, confirmation_id: "cnf_secret" } } };
    await saveChat(owner!.userId, id, [...messages, { role: "assistant", parts: [preview] }]);
    const stored = JSON.stringify((await getChat(owner!.userId, id)).messages);
    expect(stored).toContain("184");
    expect(stored).not.toContain("cnf_secret");
    await deleteChat(owner!.userId, id);
    expect(await listChats(owner!.userId)).toEqual([]);
  });
});

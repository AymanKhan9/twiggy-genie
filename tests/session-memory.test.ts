import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { ChatMessage } from "@/lib/agent";
import { profileForToken } from "@/lib/accounts";
import { getChat, restoreMessages, saveChat } from "@/lib/chats";
import { pool } from "@/lib/db";
import { harnessPrompt } from "@/lib/harness-turn";
import type { Profile } from "@/lib/profile";
import { conversation, recallOrder, sessionOrders, type Orders } from "@/lib/session-memory";
import { diner } from "./helpers";

const user = (text: string): ChatMessage => ({ role: "user", parts: [{ type: "text", text }] });
const card = (toolName: string, structuredContent: object): ChatMessage => ({
  role: "assistant",
  parts: [{ type: "dynamic-tool", toolName, output: { structuredContent } }],
});
const receipt = {
  order_id: "ord_example", restaurant_name: "Urban Junction 109", status: "DELIVERED" as const, total: 92,
  items: [{ dish_id: "D0001", quantity: 1, name: "Chicken Kathi Roll (Regular)", line_total: 92 }],
};
const orders: Orders = new Map([[receipt.order_id, receipt]]);
const orderMessage = card("place_order", { ...receipt, address: "Secret Lane", status: "PLACED" });
orderMessage.parts.push({ type: "text", text: "Order placed from your cart. Updates will show up here." });
const profile = { city: "Bengaluru", allergens: [] } as unknown as Profile;
const empty = { items: [] } as unknown as Parameters<typeof harnessPrompt>[1];

test("recalls the exact receipt in English and Hinglish without intercepting other requests", () => {
  expect(recallOrder("what did i order before", orders)).toBe("You ordered 1 × Chicken Kathi Roll (Regular) from Urban Junction 109 for ₹92 (delivered).");
  expect(recallOrder("Maine pehle kya order kiya tha?", orders)).toContain("₹92");
  expect(recallOrder("What did I order before? Add it again", orders)).toBeUndefined();
  expect(recallOrder("What did I order?", new Map())).toBeUndefined();
});

test("direct and hosted models remember earlier messages and live receipts beyond 40 messages", () => {
  const history = [user("I prefer mint chutney"), orderMessage, ...Array.from({ length: 60 }, (_, n) => user("turn " + n)),
    user("How much was the roll?")];
  const context = conversation(history, orders);
  expect(context).toHaveLength(history.length);
  for (const prompt of [JSON.stringify(context), harnessPrompt(profile, empty, history, orders)]) {
    expect(prompt).toContain("mint chutney");
    expect(prompt).toContain("Chicken Kathi Roll");
    expect(prompt).toContain("DELIVERED");
    expect(prompt).not.toMatch(/Secret Lane|PLACED/);
  }
});

test("previews, refused attempts and unauthenticated order cards are not receipts", async () => {
  const preview = card("preview_order", { ...receipt, address: "Secret Lane", confirmation_id: "conf_secret" });
  const failed = card("place_order", { error: { confirmation_id: "conf_secret", order_id: "ord_bad" } });
  const chat = [preview, failed, user("Did it go through?")];
  expect(await sessionOrders("nobody", chat)).toEqual(new Map());
  const prompt = harnessPrompt(profile, empty, chat);
  expect(prompt).toContain("Preview only");
  expect(prompt).not.toMatch(/Secret Lane|conf_secret|Order record|ord_bad/);
  expect(JSON.stringify(conversation([orderMessage, user("What was it?")]))).not.toContain(receipt.restaurant_name);
});

test("large prompts prioritize relevant earlier turns, receipts and the latest question within the agent limit", () => {
  const history = [user("First turn"), user("My nickname is Lime"), orderMessage,
    ...Array.from({ length: 100 }, () => user("a".repeat(1000))), user("What is my nickname?")];
  const prompt = harnessPrompt(profile, empty, history, orders);
  expect(prompt.length).toBeLessThan(32000);
  expect(prompt).toContain("First turn");
  expect(prompt).toContain("Lime");
  expect(prompt).toContain("Chicken Kathi Roll");
  expect(prompt).toContain("What is my nickname?");
});

test("reopening, overlapping saves and switching chats preserve only the owner's history and current receipt", async () => {
  const { call, token, client } = await diner("veg", [], "Bengaluru");
  const { userId } = (await profileForToken(token))!;
  const id = randomUUID();
  try {
    await call("add_to_cart", { dish_id: "D0001" });
    const preview = (await call("preview_order")).data;
    const placed = (await call("place_order", { confirmation_id: preview.confirmation_id })).data;
    const messages = [user("First turn"), card("place_order", { ...placed, total: 999 })];
    const more = Array.from({ length: 45 }, (_, i) => user("turn " + i));
    await saveChat(userId, id, messages, 0);
    await saveChat(userId, id, more, messages.length);
    await expect(saveChat(userId, id, more, messages.length)).rejects.toThrow("chat changed");
    const reopened = (await getChat(userId, id)).messages;
    expect(reopened).toEqual([...messages, ...more]);
    const history = await restoreMessages(userId, id, 2, [...more, user("what did i order before")]);
    expect(history).toHaveLength(48);
    const other = randomUUID();
    await expect(restoreMessages(other, id, 2, more)).rejects.toThrow("does not exist");
    expect(await sessionOrders(other, reopened)).toEqual(new Map());
    expect(await sessionOrders(userId, more)).toEqual(new Map());
    await call("cancel_order", { order_id: placed.order_id });
    expect(recallOrder("what did i order before", await sessionOrders(userId, history))).toContain("₹343 (cancelled)");
  } finally {
    await client.close();
    await pool.query("delete from profiles where user_id = $1", [userId]);
  }
});

import { z } from "zod";
import { textOf, type ChatMessage, type ChatPart } from "./agent";
import { describeOrder } from "./orders";
import { pool } from "./db";

const dish = z.object({
  dish_id: z.string().max(60), name: z.string().max(120), price: z.number(),
  spice_level: z.number().optional(), can_add: z.boolean().optional(),
});
const restaurant = z.object({ restaurant_id: z.string().max(60), name: z.string().max(120) });
const menu = z.object({ restaurant, dishes: z.array(dish) });
const search = z.object({
  restaurants: z.array(restaurant.extend({ can_order: z.boolean(), matching_dishes: z.array(dish) })),
  alternatives: z.array(dish.extend({ restaurant_id: z.string(), restaurant_name: z.string() })).default([]),
});

const cart = z.object({
  restaurant_name: z.string().nullable(), total: z.number(),
  items: z.array(z.object({ dish_id: z.string(), name: z.string(), quantity: z.number() })),
});

type Receipt = Pick<ReturnType<typeof describeOrder>, "order_id" | "restaurant_name" | "items" | "status" | "total">;
export type Orders = Map<string, Receipt>;

function orderId(part: ChatPart) {
  if (!["place_order", "track_order", "cancel_order"].includes(part.toolName ?? "")) return;
  const data = part.output?.structuredContent;
  if (!data?.error && typeof data?.order_id === "string") return data.order_id;
}

// Cards are supplied by the browser and their tracker can be stale. Only use
// receipts that belong to the signed-in user and were referenced in this chat.
export async function sessionOrders(userId: string, messages: ChatMessage[]): Promise<Orders> {
  const ids = new Set<string>();
  for (const message of messages) {
    if (message.role !== "assistant") continue;
    for (const part of message.parts) {
      const id = orderId(part);
      if (id) ids.add(id);
    }
  }
  if (!ids.size) return new Map();
  const { rows } = await pool.query(
    "select * from orders where user_id = $1 and id = any($2::text[]) order by placed_at desc",
    [userId, [...ids]],
  );
  return new Map(rows.map(row => {
    const { order_id, restaurant_name, items, status, total } = describeOrder(row);
    return [order_id, { order_id, restaurant_name, items, status, total }];
  }));
}

export function receiptText(order: Receipt, hinglish = false) {
  const items = order.items.map(i => i.quantity + " × " + i.name).join(", ");
  const status = order.status.toLowerCase().replaceAll("_", " ");
  return hinglish
    ? `Aapne ${order.restaurant_name} se ${items} order kiya tha. Total ₹${order.total} (${status}).`
    : `You ordered ${items} from ${order.restaurant_name} for ₹${order.total} (${status}).`;
}

// Simple receipt lookups should work even when a model is offline.
export function recallOrder(text: string, orders: Orders) {
  const question = text.toLowerCase().trim().replace(/[.?!]+$/, "").replace(/\s+/g, " ");
  const latest = orders.values().next().value;
  if (!latest) return;
  if (/^(what did i order( before| last| last time| earlier| just now)?|what did i just order|what was my (last|previous) order|show (me )?my (last|previous) order)$/.test(question)) return receiptText(latest);
  if (/^(maine|mene) (pehle |abhi |last time )?kya (order kiya|mangaya)( tha| hai)?$/.test(question)) return receiptText(latest, true);
}

function cardText(part: ChatPart, orders: Orders) {
  const data = part.output?.structuredContent;
  if (!data || data.error) return;
  const id = orderId(part);
  if (id) {
    const order = orders.get(id);
    if (order) return "Order record " + JSON.stringify(order);
    return;
  }
  switch (part.toolName) {
    case "preview_order":
    case "view_cart":
    case "add_to_cart": {
      const parsed = cart.safeParse(data);
      if (parsed.success) return (part.toolName === "preview_order" ? "Preview only " : "Cart then ") + JSON.stringify(parsed.data);
      break;
    }
    case "get_menu": {
      const parsed = menu.safeParse(data);
      if (parsed.success) return "Menu " + JSON.stringify({
        restaurant: parsed.data.restaurant, dishes: parsed.data.dishes.filter(d => d.can_add).slice(0, 8),
      });
      break;
    }
    case "search_restaurants": {
      const parsed = search.safeParse(data);
      if (parsed.success) return "Options shown " + JSON.stringify([
        ...parsed.data.restaurants.filter(r => r.can_order).flatMap(r =>
          r.matching_dishes.map(d => ({ ...d, restaurant_id: r.restaurant_id, restaurant_name: r.name }))),
        ...parsed.data.alternatives,
      ].slice(0, 4));
    }
  }
}

// Budget serialized context, not a fixed number of turns. Very long chats stay
// intact in storage. Rank relevant older turns alongside recent turns and receipts.
export function conversation(messages: ChatMessage[], orders: Orders = new Map(), budget = 24000) {
  if (!messages.length) return [];
  const terms = new Set(textOf(messages.at(-1)!).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu));
  const turns = messages.map((message, index) => {
    const cards = message.role === "assistant" ? message.parts.map(p => cardText(p, orders)).filter(Boolean) : [];
    const spoken = textOf(message);
    const text = [spoken, ...cards].filter(Boolean).join("\n");
    const entry = { role: message.role, text: text || "(no text)" };
    const recent = messages.length - index;
    const matches = (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).some(word => terms.has(word));
    const receipt = cards.some(c => c?.startsWith("Order record "));
    const priority = recent === 1 ? 6 : recent <= 4 || index === 0 ? 5 :
      receipt ? 4 : matches ? 3 : message.role === "user" ? 2 : 1;
    // Fit the transcript first. Use spare space for older menu and cart detail.
    const compact = spoken && !receipt && !matches && recent > 4 ? { role: message.role, text: spoken } : entry;
    return { index, priority, entry, compact };
  });
  const selected = [];
  for (const turn of turns.sort((a, b) => b.priority - a.priority || b.index - a.index)) {
    const cost = JSON.stringify(turn.compact).length + 1;
    if (cost > budget && selected.length) continue;
    selected.push(turn);
    budget -= cost;
  }
  for (const turn of selected) {
    if (turn.compact === turn.entry) continue;
    const extra = JSON.stringify(turn.entry).length - JSON.stringify(turn.compact).length;
    if (extra <= budget) {
      turn.compact = turn.entry;
      budget -= extra;
    }
  }
  return selected.sort((a, b) => a.index - b.index).map(turn => turn.compact);
}

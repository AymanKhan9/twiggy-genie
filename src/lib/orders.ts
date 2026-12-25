import { createHash, randomBytes } from "node:crypto";
import type { PoolClient } from "pg";
import { restaurantById, travelMinutes } from "./catalog";
import { pool, transaction } from "./db";
import { RuleError } from "./errors";
import { blockersFor, type Profile } from "./profile";
import { findDish } from "./search";

export const SECOND_CONFIRMATION_ABOVE = 2000;
const CONFIRMATION_TTL = "5 minutes";

const lifecycle = [
  { status: "PLACED", afterSeconds: 0 },
  { status: "ACCEPTED", afterSeconds: 15 },
  { status: "PREPARING", afterSeconds: 45 },
  { status: "OUT_FOR_DELIVERY", afterSeconds: 90 },
  { status: "DELIVERED", afterSeconds: 150 },
] as const;

export type OrderStatus = (typeof lifecycle)[number]["status"] | "CANCELLED";

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const secretId = (prefix: string) => `${prefix}_${randomBytes(24).toString("base64url")}`;

type Row = { dish_id: string; quantity: number };
type CartState = { restaurant_id: string | null; version: number; rows: Row[] };

async function readCart(db: Pick<PoolClient, "query">, userId: string, lock = false): Promise<CartState> {
  const cart = await db.query(
    `select restaurant_id, version from carts where user_id = $1 ${lock ? "for update" : ""}`,
    [userId],
  );
  const items = await db.query(
    "select dish_id, quantity from cart_items where user_id = $1 order by dish_id",
    [userId],
  );
  return { restaurant_id: null, version: 0, ...cart.rows[0], rows: items.rows };
}

export function describeCart(profile: Profile, cart: CartState) {
  const restaurant = cart.rows.length > 0 ? restaurantById.get(cart.restaurant_id ?? "") : undefined;
  const items = cart.rows.map(({ dish_id, quantity }) => {
    const { dish } = findDish(dish_id);
    return {
      dish_id,
      name: dish.name,
      quantity,
      unit_price: dish.price,
      line_total: dish.price * quantity,
      veg_type: dish.veg_type,
      spice_level: dish.spice_level,
      allergens: dish.allergens,
      prep_minutes: dish.prep_minutes,
    };
  });
  const total = items.reduce((sum, item) => sum + item.line_total, 0);
  const reasons: string[] = [];
  if (total > SECOND_CONFIRMATION_ABOVE) reasons.push(`Total is above ₹${SECOND_CONFIRMATION_ABOVE}.`);
  if (total > profile.budget) reasons.push(`Total is above the ₹${profile.budget} budget.`);
  return {
    restaurant_id: restaurant?.id ?? null,
    restaurant_name: restaurant?.name ?? null,
    items,
    delivery_fee: 0,
    total,
    eta_minutes: restaurant
      ? Math.max(...items.map((item) => item.prep_minutes)) + travelMinutes(profile, restaurant)
      : null,
    budget: profile.budget,
    needs_second_confirmation: reasons.length > 0,
    second_confirmation_reasons: reasons,
  };
}

export async function viewCart(profile: Profile) {
  return describeCart(profile, await readCart(pool, profile.userId));
}

async function withLockedCart<T>(profile: Profile, work: (tx: PoolClient, cart: CartState) => Promise<T>) {
  return transaction(async (tx) => {
    await tx.query("insert into carts (user_id) values ($1) on conflict do nothing", [profile.userId]);
    return work(tx, await readCart(tx, profile.userId, true));
  });
}

export type CartChange = {
  dish_id: string;
  quantity?: number;
  action?: "add" | "set" | "remove";
  replace_dish_id?: string;
};

export async function changeCart(profile: Profile, change: CartChange) {
  const { dish, restaurant } = findDish(change.dish_id);
  const action = change.quantity === 0 ? "remove" : (change.action ?? "add");
  const replaced = change.replace_dish_id?.toUpperCase();

  return withLockedCart(profile, async (tx, cart) => {
    const quantities = new Map(cart.rows.map((row) => [row.dish_id, row.quantity]));

    if (replaced && !quantities.has(replaced)) {
      throw new RuleError("NOT_IN_CART", `${replaced} is not in the cart, so it cannot be replaced.`);
    }
    if (action === "remove" && !quantities.has(dish.id)) {
      throw new RuleError("NOT_IN_CART", `${dish.name} is not in the cart.`);
    }

    if (action === "remove") {
      quantities.delete(dish.id);
    } else {
      assertOrderable(profile, dish.id);
      const inherited = replaced ? quantities.get(replaced) : undefined;
      if (replaced) quantities.delete(replaced);
      if (quantities.size > 0 && cart.restaurant_id !== restaurant.id) {
        const current = restaurantById.get(cart.restaurant_id ?? "")?.name;
        throw new RuleError(
          "MIXED_RESTAURANTS",
          `The cart already has food from ${current}. One order can only come from one restaurant.`,
        );
      }
      const before = action === "add" ? (quantities.get(dish.id) ?? 0) : 0;
      const quantity = before + (change.quantity ?? inherited ?? 1);
      if (quantity > 99) throw new RuleError("QUANTITY_LIMIT", "A cart can hold at most 99 of one dish.");
      quantities.set(dish.id, quantity);
    }

    const rows = [...quantities].map(([dish_id, quantity]) => ({ dish_id, quantity }));
    const next = {
      restaurant_id: rows[0] ? findDish(rows[0].dish_id).restaurant.id : null,
      version: cart.version + 1,
      rows,
    };
    await saveCart(tx, profile.userId, next);
    return describeCart(profile, next);
  });
}

async function saveCart(tx: PoolClient, userId: string, cart: CartState) {
  await tx.query("update carts set restaurant_id = $2, version = $3 where user_id = $1", [
    userId,
    cart.restaurant_id,
    cart.version,
  ]);
  await tx.query("delete from cart_items where user_id = $1", [userId]);
  await tx.query(
    `insert into cart_items (user_id, dish_id, quantity)
     select $1, dish_id, quantity from unnest($2::text[], $3::int[]) as line (dish_id, quantity)`,
    [userId, cart.rows.map((row) => row.dish_id), cart.rows.map((row) => row.quantity)],
  );
}

function assertOrderable(profile: Profile, dishId: string) {
  const { dish, restaurant } = findDish(dishId);
  if (!restaurant.is_open) {
    throw new RuleError("RESTAURANT_CLOSED", `${restaurant.name} is closed and cannot take orders.`);
  }
  if (restaurant.city !== profile.city) {
    throw new RuleError(
      "CITY_MISMATCH",
      `${restaurant.name} is in ${restaurant.city} and cannot deliver to ${profile.city}.`,
    );
  }
  const blocker = blockersFor(dish, profile)[0];
  if (blocker) throw new RuleError(blocker.code, blocker.message, { dish_id: dish.id });
}

async function issueConfirmation(tx: PoolClient, profile: Profile, cartVersion: number, stage: 1 | 2) {
  const id = secretId("conf");
  const { rows } = await tx.query(
    `insert into confirmations (id_hash, user_id, stage, cart_version, profile_version, expires_at)
     values ($1, $2, $3, $4, $5, now() + interval '${CONFIRMATION_TTL}') returning expires_at`,
    [sha256(id), profile.userId, stage, cartVersion, profile.version],
  );
  return { confirmation_id: id, expires_at: (rows[0].expires_at as Date).toISOString() };
}

export async function voidConfirmations(userId: string) {
  await pool.query("delete from confirmations where user_id = $1 and used_at is null", [userId]);
}

export async function previewOrder(profile: Profile) {
  return withLockedCart(profile, async (tx, cart) => {
    if (cart.rows.length === 0) throw new RuleError("EMPTY_CART", "The cart is empty.");
    for (const row of cart.rows) assertOrderable(profile, row.dish_id);
    await tx.query("delete from confirmations where user_id = $1 and used_at is null", [profile.userId]);
    return {
      ...(await issueConfirmation(tx, profile, cart.version, 1)),
      address: profile.address,
      ...describeCart(profile, cart),
    };
  });
}

export async function placeOrder(profile: Profile, confirmationId: string) {
  const outcome = await withLockedCart(profile, async (tx, cart) => {
    const { rows } = await tx.query(
      `select *, expires_at <= now() as expired from confirmations
       where id_hash = $1 and user_id = $2 for update`,
      [sha256(confirmationId), profile.userId],
    );
    const confirmation = rows[0];
    if (!confirmation) {
      throw new RuleError("INVALID_CONFIRMATION", "This confirmation id is not valid. Call preview_order first.");
    }
    if (confirmation.used_at) {
      throw new RuleError("CONFIRMATION_USED", "This confirmation id was already used.", {
        order_id: confirmation.order_id,
      });
    }
    if (confirmation.expired) {
      throw new RuleError("CONFIRMATION_EXPIRED", "This confirmation id has expired. Call preview_order again.");
    }
    if (confirmation.cart_version !== cart.version || confirmation.profile_version !== profile.version) {
      throw new RuleError("CONFIRMATION_STALE", "The cart or profile changed after the preview. Call preview_order again.");
    }
    for (const row of cart.rows) assertOrderable(profile, row.dish_id);

    const summary = describeCart(profile, cart);
    if (summary.needs_second_confirmation && confirmation.stage === 1) {
      await tx.query("update confirmations set used_at = now() where id_hash = $1", [confirmation.id_hash]);
      return new RuleError(
        "SECOND_CONFIRMATION_REQUIRED",
        `${summary.second_confirmation_reasons.join(" ")} Ask the user to approve ₹${summary.total} again, then call place_order with the new confirmation id.`,
        { total: summary.total, ...(await issueConfirmation(tx, profile, cart.version, 2)) },
      );
    }

    const orderId = `ord_${randomBytes(8).toString("hex")}`;
    const inserted = await tx.query(
      `insert into orders (id, user_id, restaurant_id, items, address, total, eta_minutes)
       values ($1, $2, $3, $4, $5, $6, $7) returning *`,
      [orderId, profile.userId, summary.restaurant_id, JSON.stringify(summary.items), profile.address, summary.total, summary.eta_minutes],
    );
    await tx.query("update confirmations set used_at = now(), order_id = $2 where id_hash = $1", [
      confirmation.id_hash,
      orderId,
    ]);
    await saveCart(tx, profile.userId, { restaurant_id: null, version: cart.version + 1, rows: [] });
    return describeOrder(inserted.rows[0]);
  });
  if (outcome instanceof RuleError) throw outcome;
  return outcome;
}

type OrderRow = {
  id: string;
  restaurant_id: string;
  items: { dish_id: string; name: string; quantity: number; line_total: number }[];
  address: string;
  total: number;
  eta_minutes: number;
  placed_at: Date;
  cancelled_at: Date | null;
};

export function describeOrder(row: OrderRow, now = Date.now()) {
  const until = row.cancelled_at?.getTime() ?? now;
  const elapsed = (until - row.placed_at.getTime()) / 1000;
  const reached = lifecycle.filter((stage) => stage.afterSeconds <= Math.max(elapsed, 0));
  const timeline: { status: OrderStatus; at: string }[] = reached.map((stage) => ({
    status: stage.status,
    at: new Date(row.placed_at.getTime() + stage.afterSeconds * 1000).toISOString(),
  }));
  if (row.cancelled_at) timeline.push({ status: "CANCELLED", at: row.cancelled_at.toISOString() });
  return {
    order_id: row.id,
    status: timeline.at(-1)!.status,
    restaurant_name: restaurantById.get(row.restaurant_id)?.name ?? row.restaurant_id,
    items: row.items.map(({ dish_id, name, quantity, line_total }) => ({ dish_id, name, quantity, line_total })),
    address: row.address,
    total: row.total,
    eta_minutes: row.eta_minutes,
    timeline,
  };
}

const orderNotFound = () => new RuleError("NOT_FOUND", "No such order for this user.");

export async function trackOrder(profile: Profile, orderId?: string) {
  const { rows } = await pool.query(
    `select * from orders where user_id = $1 and ($2::text is null or id = $2)
     order by placed_at desc limit 1`,
    [profile.userId, orderId ?? null],
  );
  if (!rows[0]) throw orderNotFound();
  return describeOrder(rows[0]);
}

export async function cancelOrder(profile: Profile, orderId: string) {
  return transaction(async (tx) => {
    const { rows } = await tx.query("select * from orders where id = $1 and user_id = $2 for update", [
      orderId,
      profile.userId,
    ]);
    if (!rows[0]) throw orderNotFound();
    const { status } = describeOrder(rows[0]);
    if (status !== "PLACED" && status !== "ACCEPTED") {
      throw new RuleError("NOT_CANCELLABLE", `This order is already ${status} and cannot be cancelled.`);
    }
    const updated = await tx.query("update orders set cancelled_at = now() where id = $1 returning *", [orderId]);
    return describeOrder(updated.rows[0]);
  });
}

export async function usualDishes(userId: string) {
  const { rows } = await pool.query(
    `select item->>'dish_id' as dish_id, sum((item->>'quantity')::int)::int as times
     from orders, jsonb_array_elements(items) as item
     where user_id = $1 and cancelled_at is null
     group by 1 order by times desc limit 3`,
    [userId],
  );
  return rows.map((row: { dish_id: string; times: number }) => {
    const { dish, restaurant } = findDish(row.dish_id);
    return { dish_id: dish.id, name: dish.name, restaurant: restaurant.name, times: row.times };
  });
}

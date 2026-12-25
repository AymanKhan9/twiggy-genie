import { z } from "zod";
import { cancelOrder, changeCart, placeOrder, previewOrder, trackOrder, viewCart } from "./orders";
import type { Profile } from "./profile";
import { getMenu, searchRestaurants } from "./search";

const dishId = z.string().describe("Dish id such as D0001");
const allergens = z.array(z.string());

const dishOutput = z.object({
  dish_id: z.string(),
  name: z.string(),
  price: z.number(),
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().describe("0 is mild, 5 is hottest"),
  allergens,
  prep_minutes: z.number(),
  rating: z.number(),
  eta_minutes: z.number(),
  can_add: z.boolean().describe("False when the dish breaks the user's diet or allergens"),
  blocked_by: z.array(z.string()),
});

const restaurantOutput = z.object({
  restaurant_id: z.string(),
  name: z.string(),
  city: z.string(),
  cuisine: z.string(),
  rating: z.number(),
  price_band: z.number(),
  open_hours: z.string(),
  is_open: z.boolean(),
  can_order: z.boolean(),
  travel_minutes: z.number(),
});

const cartOutput = z.object({
  restaurant_id: z.string().nullable(),
  restaurant_name: z.string().nullable(),
  items: z.array(
    z.object({
      dish_id: z.string(),
      name: z.string(),
      quantity: z.number(),
      unit_price: z.number(),
      line_total: z.number(),
      veg_type: z.string(),
      spice_level: z.number(),
      allergens,
      prep_minutes: z.number(),
    }),
  ),
  delivery_fee: z.number(),
  total: z.number(),
  eta_minutes: z.number().nullable(),
  budget: z.number(),
  needs_second_confirmation: z.boolean(),
  second_confirmation_reasons: z.array(z.string()),
});

const orderOutput = z.object({
  order_id: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  restaurant_name: z.string(),
  items: z.array(
    z.object({ dish_id: z.string(), name: z.string(), quantity: z.number(), line_total: z.number() }),
  ),
  address: z.string(),
  total: z.number(),
  eta_minutes: z.number(),
  timeline: z.array(z.object({ status: z.string(), at: z.string() })),
});

export const searchInput = z.object({
  query: z.string().optional().describe("Dish, restaurant or cuisine name only, for example 'paneer biryani'"),
  city: z.string().optional().describe("Defaults to the user's city"),
  cuisine: z
    .string()
    .optional()
    .describe("Only when the user names a cuisine: Biryani, Chinese, Desserts, Healthy, North Indian, Seafood, South Indian or Street Food"),
  veg_only: z.boolean().optional(),
  max_price: z.number().positive().optional().describe("Highest price of one dish. Defaults to the user's budget"),
  min_rating: z.number().min(0).max(5).optional().describe("Lowest restaurant rating"),
  max_eta_minutes: z.number().positive().optional(),
  min_spice: z.number().int().min(0).max(5).optional().describe("Use 3 or more for spicy"),
  max_spice: z.number().int().min(0).max(5).optional().describe("Use 1 or less for mild"),
  exclude_allergens: z.array(z.string()).optional().describe("Extra allergens. Profile allergens always apply"),
  limit: z.number().int().min(1).max(20).optional(),
});

export const cartInput = z.object({
  dish_id: dishId,
  quantity: z.number().int().min(0).max(99).optional().describe("Defaults to 1. With 'set', the new quantity"),
  action: z
    .enum(["add", "set", "remove"])
    .optional()
    .describe("'add' (default) increases the quantity, 'set' makes it exact, 'remove' deletes the dish"),
  replace_dish_id: z.string().optional().describe("Swap: remove this dish and put dish_id in its place"),
});

type ToolDefinition = {
  name: string;
  title: string;
  description: string;
  readOnly: boolean;
  input: z.ZodObject;
  output: z.ZodObject;
  run: (profile: Profile, args: never) => Promise<unknown> | unknown;
};

function tool<Input extends z.ZodObject>(
  definition: Omit<ToolDefinition, "input" | "run"> & {
    input: Input;
    run: (profile: Profile, args: z.output<Input>) => unknown;
  },
): ToolDefinition {
  return definition as unknown as ToolDefinition;
}

export const tools = [
  tool({
    name: "search_restaurants",
    title: "Search restaurants",
    description:
      "Find restaurants and matching dishes near the user. Dishes that break the user's diet or allergens are never listed. When nothing matches, 'alternatives' holds safe dishes that do not match the request exactly.",
    readOnly: true,
    input: searchInput,
    output: z.object({
      restaurants: z.array(
        restaurantOutput.extend({ match_count: z.number(), matching_dishes: z.array(dishOutput) }),
      ),
      total_restaurants: z.number(),
      alternatives: z.array(dishOutput.extend({ restaurant_id: z.string(), restaurant_name: z.string() })),
      applied_filters: z.object({
        city: z.string(),
        cuisine: z.string().nullable(),
        diet: z.string(),
        excluded_allergens: allergens,
        max_price: z.number(),
      }),
      note: z.string(),
    }),
    run: searchRestaurants,
  }),
  tool({
    name: "get_menu",
    title: "Get menu",
    description: "Full menu of one restaurant, with 'can_add' showing whether each dish is safe for this user.",
    readOnly: true,
    input: z.object({ restaurant_id: z.string().describe("Restaurant id such as R001") }),
    output: z.object({ restaurant: restaurantOutput, dishes: z.array(dishOutput) }),
    run: (profile, { restaurant_id }) => getMenu(profile, restaurant_id),
  }),
  tool({
    name: "add_to_cart",
    title: "Add to cart",
    description:
      "Add a dish, change its quantity, remove it, or swap it for another. A cart holds food from one restaurant. Unsafe dishes, closed restaurants and other cities are refused.",
    readOnly: false,
    input: cartInput,
    output: cartOutput,
    run: changeCart,
  }),
  tool({
    name: "view_cart",
    title: "View cart",
    description: "Show the cart with total and delivery estimate.",
    readOnly: true,
    input: z.object({}),
    output: cartOutput,
    run: viewCart,
  }),
  tool({
    name: "preview_order",
    title: "Preview order",
    description:
      "Check the cart and return a confirmation_id valid for 5 minutes. Show the preview to the user and wait for their approval before calling place_order. Changing the cart cancels the id.",
    readOnly: false,
    input: z.object({}),
    output: cartOutput.extend({ confirmation_id: z.string(), expires_at: z.string(), address: z.string() }),
    run: previewOrder,
  }),
  tool({
    name: "place_order",
    title: "Place order",
    description:
      "Place the previewed order after the user approves it. Above ₹2,000 or the user's budget, the first call is refused with SECOND_CONFIRMATION_REQUIRED and a new confirmation_id: ask the user again, then call with the new id.",
    readOnly: false,
    input: z.object({ confirmation_id: z.string().describe("From preview_order") }),
    output: orderOutput,
    run: (profile, { confirmation_id }) => placeOrder(profile, confirmation_id),
  }),
  tool({
    name: "track_order",
    title: "Track order",
    description: "Status and timeline of an order. Without an id, the latest order.",
    readOnly: true,
    input: z.object({ order_id: z.string().optional() }),
    output: orderOutput,
    run: (profile, { order_id }) => trackOrder(profile, order_id),
  }),
  tool({
    name: "cancel_order",
    title: "Cancel order",
    description: "Cancel an order that the restaurant has not started preparing.",
    readOnly: false,
    input: z.object({ order_id: z.string() }),
    output: orderOutput,
    run: (profile, { order_id }) => cancelOrder(profile, order_id),
  }),
];

const argumentAliases: Record<string, string> = {
  qty: "quantity",
  count: "quantity",
  item_id: "dish_id",
  confirmation: "confirmation_id",
  budget: "max_price",
  max_eta: "max_eta_minutes",
};

const idArgument: Record<string, string> = {
  get_menu: "restaurant_id",
  add_to_cart: "dish_id",
  place_order: "confirmation_id",
  track_order: "order_id",
  cancel_order: "order_id",
};

export function normaliseArguments(toolName: string, args: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(args).map(([key, value]) => {
      const snake = key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
      const name = snake === "id" ? (idArgument[toolName] ?? snake) : (argumentAliases[snake] ?? snake);
      return [name, value];
    }),
  );
}

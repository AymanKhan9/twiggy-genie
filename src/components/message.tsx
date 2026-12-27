"use client";

import type { DynamicToolUIPart, UIMessage } from "ai";
import { CaretRightIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { AllergyNote } from "./allergy-note";
import { readable, type Cart, type Order } from "./api";
import { DishMark } from "./dish-mark";
import { FoodPhoto } from "./food-photo";
import { Tracker } from "./tracker";

type Metadata = { models?: string[]; steps?: number; latencyMs?: number; keyFallback?: boolean };
export type GenieMessage = UIMessage<Metadata>;

type Dish = {
  dish_id: string;
  name: string;
  price: number;
  veg_type: string;
  spice_level: number;
  allergens?: string[];
  prep_minutes: number;
  eta_minutes: number;
  restaurant_name: string;
  restaurant_id?: string;
};

const structured = (part: DynamicToolUIPart): Record<string, any> | undefined =>
  part.state === "output-available" ? (part.output as any)?.structuredContent : undefined;

export function orderMessage(order: Order): GenieMessage {
  return {
    id: crypto.randomUUID(),
    role: "assistant",
    parts: [
      {
        type: "dynamic-tool",
        toolName: "place_order",
        toolCallId: crypto.randomUUID(),
        state: "output-available",
        input: {},
        output: { structuredContent: order },
      },
      { type: "text", text: "Order placed from your cart. Updates will show up here." },
    ],
  };
}

function describeTool(name: string, input: Record<string, any>, output?: Record<string, any>) {
  const item = output?.items?.find((entry: any) => entry.dish_id === input.dish_id);
  switch (name) {
    case "search_restaurants": {
      const filters = [
        input.query ?? (output ? output.applied_filters?.cuisine : input.cuisine),
        input.max_price && `under ₹${input.max_price}`,
        input.min_spice && `spice ${input.min_spice}+`,
        input.max_spice !== undefined && `spice ${input.max_spice} or less`,
        input.max_eta_minutes && `within ${input.max_eta_minutes} min`,
        input.min_rating && `rated ${input.min_rating} or more`,
      ].filter(Boolean);
      const total = output?.total_restaurants;
      const found = !output ? "Searching" : total === 0 ? "No matches" : total === 1 ? "1 restaurant" : `${total} restaurants`;
      return [found, ...filters].join(" · ");
    }
    case "get_menu":
      return `Read the menu${output?.restaurant ? ` of ${output.restaurant.name}` : ""}`;
    case "add_to_cart":
      if (input.action === "remove") return "Removed a dish";
      return item ? `Cart now has ${item.quantity} × ${item.name}` : "Changed the cart";
    case "view_cart":
      return "Looked at the cart";
    case "preview_order":
      return `Checked the order against your rules${output?.total ? `, ₹${output.total}` : ""}`;
    case "place_order":
      return "Order details";
    case "track_order":
      return `Checked the order${output?.status ? `, ${readable(output.status.toLowerCase())}` : ""}`;
    case "cancel_order":
      return "Cancelled the order";
    default:
      return readable(name);
  }
}

function ToolLine({ part, info }: { part: DynamicToolUIPart; info?: string }) {
  const output = structured(part);
  const input = (part.input ?? {}) as Record<string, any>;
  const refused = output?.error;
  const failed = part.state === "output-error";
  const askAgain = refused?.code === "SECOND_CONFIRMATION_REQUIRED";
  const label = failed
    ? `${readable(part.toolName)} did not work`
    : askAgain
      ? "Confirm the higher total once more"
      : refused
        ? `Blocked: ${refused.message}`
        : describeTool(part.toolName, input, output);
  return (
    <details className={refused || failed ? "tool refused" : "tool"}>
      <summary>
        <CaretRightIcon size={16} />{label}
      </summary>
      {info && <small>{info}</small>}
      <pre>{JSON.stringify({ action: part.toolName, input, output: output ?? null }, null, 2)}</pre>
    </details>
  );
}

function dishesToOffer(tools: DynamicToolUIPart[]): Dish[] {
  const searches = tools.filter((part) => part.toolName === "search_restaurants").map(structured);
  const result = searches.at(-1);
  if (!result || tools.some((part) => part.toolName === "preview_order")) return [];
  const open = (result.restaurants ?? [])
    .filter((restaurant: any) => restaurant.can_order)
    .flatMap((restaurant: any) =>
      restaurant.matching_dishes.map((dish: any) => ({ ...dish, restaurant_name: restaurant.name, restaurant_id: restaurant.restaurant_id })),
    );
  return [...open, ...(result.alternatives ?? [])].slice(0, 4);
}

type Props = {
  receipt?: { id: string; items: Cart["items"] };
  pastOffers: boolean;
  unanswered: boolean;
  cart: Cart;
  allergies: string[];
  onTrack?: (order: Order) => void;
  changing: boolean;
  message: GenieMessage;
  current: boolean;
  findingDishes: boolean;
  onSay: (text: string) => void;
  onAdd: (dishId: string) => void;
};

// Only combine listings when the restaurant and safety information match.
// Each price still has a distinct dish ID and cart action.
function Offers({ dishes, cart, allergies, changing, onAdd }: Pick<Props, "cart" | "allergies" | "changing" | "onAdd"> & { dishes: Dish[] }) {
  const groups = Map.groupBy(dishes, dish => JSON.stringify([
    dish.restaurant_id ?? dish.restaurant_name, dish.name, dish.veg_type, dish.spice_level, dish.allergens,
  ]));
  return (
    <ul className="offers">
      {[...groups.values()].map(options => {
        const dish = options[0]!;
        const variants = options.length > 1;
        return (
          <li key={dish.dish_id} className={variants ? "variants" : undefined}>
            <FoodPhoto name={dish.name} />
            <div>
              <strong><DishMark type={dish.veg_type} /><span>{dish.name}</span></strong>
              <span>{dish.restaurant_name}<br />{!variants && dish.eta_minutes + " min · "}Spice {dish.spice_level}/5</span>
              <AllergyNote avoid={allergies} listed={dish.allergens} />
            </div>
            <div className="buy">
              {options.map((item, index) => {
                const inCart = cart.items.find(entry => entry.dish_id === item.dish_id);
                const label = options.every(other => other === item || item.eta_minutes < other.eta_minutes)
                  ? "Faster delivery"
                  : options.every(other => other === item || item.price < other.price) ? "Lower price" : "Option " + (index + 1);
                return (
                  <section key={item.dish_id}>
                    {variants && <span><b>{label}</b>{item.eta_minutes} min{item.prep_minutes > 0 && <span className="prep"> · {item.prep_minutes} min prep</span>}</span>}
                    <button className={inCart ? "added" : undefined} disabled={changing}
                      onClick={() => onAdd(item.dish_id)}
                      aria-label={`Add ${item.name} for ₹${item.price}` + (variants ? ", " + item.eta_minutes + " minutes" : "") +
                        (inCart ? ", " + inCart.quantity + " in cart" : "")}>
                      {inCart ? <>{inCart.quantity} in cart <PlusIcon size={16} /></> : <>Add ₹{item.price}</>}
                    </button>
                  </section>
                );
              })}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function Message({ receipt, pastOffers, unanswered, cart, allergies, onTrack, changing, message, current, findingDishes, onSay, onAdd }: Props) {
  const text = message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text.replaceAll("**", "").trim())
    .filter(Boolean);
  if (message.role === "user") return <p className="said">{text.join("\n")}{unanswered && <small>No reply received</small>}</p>;

  const tools = message.parts.filter((part) => part.type === "dynamic-tool");
  const last = tools.map((part) => ({ name: part.toolName, data: structured(part) })).at(-1);
  const awaiting = last?.data?.confirmation_id ?? last?.data?.error?.confirmation_id;
  const order = ["place_order", "track_order", "cancel_order"].includes(last?.name ?? "") && last?.data?.order_id;
  const offers = dishesToOffer(tools);
  const list = offers.length > 0 && (
    <Offers dishes={offers} cart={cart} allergies={allergies} changing={changing} onAdd={onAdd} />
  );
  const { models, steps, latencyMs } = message.metadata ?? {};

  const info = latencyMs === undefined ? undefined : [
    message.metadata?.keyFallback && "Used Twiggy’s backup",
    steps ? models?.join(", ") : "Twiggy",
    steps && steps + (steps === 1 ? " step" : " steps"),
    (latencyMs / 1000).toFixed(1) + " s",
  ].filter(Boolean).join(" · ");
  const refusal = last?.data?.error;
  const visibleText = text.filter(line => line !== refusal?.message &&
    !(order && line === "Order placed from your cart. Updates will show up here."));

  const trace = tools.length > 0 && (
    <div className="trace">
      {tools.map(part => <ToolLine key={part.toolCallId} part={part} info={part === tools.at(-1) ? info : undefined} />)}
    </div>
  );
  const paragraphs = visibleText.map((paragraph, index) => <p key={index}>{paragraph}</p>);
  // After an order, fold only successful search results. Never fold refusals or confirmations.
  if (pastOffers && list && tools.every(part => part.toolName === "search_restaurants" &&
      part.state === "output-available" && !structured(part)?.error)) {
    return (
      <details className="tool earlier">
        <summary><CaretRightIcon size={16} />Earlier suggestions · {offers.length} {offers.length === 1 ? "option" : "options"}</summary>
        {trace}
        {paragraphs}
        {list}
      </details>
    );
  }
  return (
    <article className="reply">
      {!order && trace}
      {paragraphs}
      {list}
      {findingDishes && !list && <>
        <p className="working" role="status">Checking the menu…</p>
        <ul className="offers" aria-hidden>
          {[0, 1].map(row => (
            <li key={row} className="dish-placeholder">
              <span className="food-photo" />
              <div><strong /><span />{allergies.length > 0 && <small />}</div>
              <div className="buy"><span /></div>
            </li>
          ))}
        </ul>
      </>}
      {current && !offers.length && ["DIET_CONFLICT", "ALLERGEN_CONFLICT"].includes(refusal?.code) && (
        <div className="decide"><button onClick={() => onSay("Show dishes that fit my food rules")}>Find another dish</button></div>
      )}
      {current && awaiting && (
        <div className="decide">
          <button className="primary" onClick={() => onSay("Yes")}>
            {last?.data?.error ? "Yes, really place it" : "Yes, place it"}
          </button>
          <button onClick={() => onSay("Make it less spicy")}>Less spicy</button>
          <button onClick={() => onSay("Something cheaper")}>Cheaper</button>
        </div>
      )}
      {order && <Tracker allergies={allergies} onTrack={onTrack} key={last!.data!.order_id} initial={last!.data as Order}
        receiptItems={receipt && receipt.id === order ? receipt.items : undefined} />}
      {order && trace}
      {info && !tools.length && <details className="tool"><summary><CaretRightIcon size={16} />Reply details</summary>{info}</details>}
    </article>
  );
}

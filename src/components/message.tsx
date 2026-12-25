"use client";

import type { DynamicToolUIPart, UIMessage } from "ai";
import { readable, type Order } from "./api";
import { Tracker } from "./tracker";

type Metadata = { models?: string[]; steps?: number; latencyMs?: number };
export type GenieMessage = UIMessage<Metadata>;

type Dish = {
  dish_id: string;
  name: string;
  price: number;
  veg_type: string;
  spice_level: number;
  eta_minutes: number;
  restaurant_name: string;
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

export function DishMark({ type }: { type: string }) {
  const label = type === "veg" ? "Veg" : type === "egg" ? "Contains egg" : "Non-veg";
  return <span className={`mark ${type}`} role="img" aria-label={label} title={label} />;
}

function describeTool(name: string, input: Record<string, any>, output?: Record<string, any>) {
  const item = output?.items?.find((entry: any) => entry.dish_id === input.dish_id);
  switch (name) {
    case "search_restaurants": {
      const filters = [
        input.query ?? (output ? output.applied_filters?.cuisine : input.cuisine),
        input.max_price && `under ₹${input.max_price}`,
        input.min_spice && `spice ${input.min_spice} or more`,
        input.max_spice !== undefined && `spice ${input.max_spice} or less`,
        input.max_eta_minutes && `within ${input.max_eta_minutes} min`,
        input.min_rating && `rated ${input.min_rating} or more`,
      ].filter(Boolean);
      const total = output?.total_restaurants;
      const found = output ? `: ${total === 0 ? "nothing fits" : total === 1 ? "1 restaurant" : `${total} restaurants`}` : "";
      return `Searched ${filters.join(", ") || "everything nearby"}${found}`;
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
      return "Placed the order";
    case "track_order":
      return `Checked the order${output?.status ? `, ${readable(output.status.toLowerCase())}` : ""}`;
    case "cancel_order":
      return "Cancelled the order";
    default:
      return readable(name);
  }
}

function ToolLine({ part }: { part: DynamicToolUIPart }) {
  const output = structured(part);
  const input = (part.input ?? {}) as Record<string, any>;
  const refused = output?.error;
  const failed = part.state === "output-error";
  const askAgain = refused?.code === "SECOND_CONFIRMATION_REQUIRED";
  const label = failed
    ? `${readable(part.toolName)} did not work`
    : askAgain
      ? "Server held the order and wants a second yes"
      : refused
        ? `Server refused: ${refused.message}`
        : describeTool(part.toolName, input, output);
  return (
    <details className={refused || failed ? "tool refused" : "tool"}>
      <summary>
        {label} <code>{part.toolName}</code>
      </summary>
      <pre>{JSON.stringify({ input, output: output ?? null }, null, 2)}</pre>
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
      restaurant.matching_dishes.map((dish: any) => ({ ...dish, restaurant_name: restaurant.name })),
    );
  return [...open, ...(result.alternatives ?? [])].slice(0, 4);
}

type Props = { message: GenieMessage; current: boolean; onSay: (text: string) => void; onAdd: (dishId: string) => void };

export function Message({ message, current, onSay, onAdd }: Props) {
  const text = message.parts
    .filter((part) => part.type === "text")
    .map((part) => part.text.replaceAll("**", "").trim())
    .filter(Boolean);
  if (message.role === "user") return <p className="said">{text.join("\n")}</p>;

  const tools = message.parts.filter((part) => part.type === "dynamic-tool");
  const last = tools.map((part) => ({ name: part.toolName, data: structured(part) })).at(-1);
  const awaiting = last?.data?.confirmation_id ?? last?.data?.error?.confirmation_id;
  const order = ["place_order", "track_order", "cancel_order"].includes(last?.name ?? "") && last?.data?.order_id;
  const offers = dishesToOffer(tools);
  const { models, steps, latencyMs } = message.metadata ?? {};

  return (
    <article className="reply">
      {tools.length > 0 && (
        <div className="trace">
          {tools.map((part) => (
            <ToolLine key={part.toolCallId} part={part} />
          ))}
        </div>
      )}
      {text.map((paragraph, index) => (
        <p key={index}>{paragraph}</p>
      ))}
      {offers.length > 0 && (
        <ul className="offers">
          {offers.map((dish) => (
            <li key={dish.dish_id}>
              <DishMark type={dish.veg_type} />
              <div>
                <strong>{dish.name}</strong>
                <span>
                  {dish.restaurant_name}, {dish.eta_minutes} min, spice {dish.spice_level}/5
                </span>
              </div>
              <button onClick={() => onAdd(dish.dish_id)} aria-label={`Add ${dish.name} for ₹${dish.price}`}>
                Add ₹{dish.price}
              </button>
            </li>
          ))}
        </ul>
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
      {order && <Tracker key={last!.data!.order_id} initial={last!.data as Order} />}
      {latencyMs !== undefined && (
        <footer>
          {steps ? `${models?.join(", ")}, ${steps} ${steps === 1 ? "step" : "steps"}` : "Handled in code, no model"},{" "}
          {(latencyMs / 1000).toFixed(1)} s
        </footer>
      )}
    </article>
  );
}

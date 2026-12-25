import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const base = process.argv[2] ?? "https://twiggy-genie-nu-ten.vercel.app";
const { token } = await fetch(`${base}/api/eval/token`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 }),
}).then((response) => response.json());

const client = new Client({ name: "try-mcp", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL("/mcp", base), { requestInit: { headers: { Authorization: `Bearer ${token}` } } }),
);
const call = async (name: string, args = {}) => {
  const started = Date.now();
  const { structuredContent, isError } = (await client.callTool({ name, arguments: args })) as { structuredContent: any; isError?: boolean };
  const summary = structuredContent.error
    ? `refused, ${structuredContent.error.code}`
    : (structuredContent.status ?? (structuredContent.total !== undefined ? `₹${structuredContent.total}` : "ok"));
  console.log(`${isError ? "x" : "ok"} ${name} ${JSON.stringify(args).slice(0, 80)} ${summary} ${Date.now() - started} ms`);
  return structuredContent;
};

const found = await call("search_restaurants", { query: "dosa" });
const dish = found.restaurants.find((r: any) => r.can_order).matching_dishes[0];
await call("place_order", { confirmation_id: "made-up" });
await call("add_to_cart", { dish_id: dish.dish_id, quantity: 1 });
const preview = await call("preview_order");
await call("add_to_cart", { dish_id: dish.dish_id, action: "set", quantity: 9 });
await call("place_order", { confirmation_id: preview.confirmation_id });
const large = await call("preview_order");
const held = await call("place_order", { confirmation_id: large.confirmation_id });
const order = await call("place_order", { confirmation_id: held.error.confirmation_id });
await call("place_order", { confirmation_id: held.error.confirmation_id });
await call("track_order", { order_id: order.order_id });
await call("cancel_order", { order_id: order.order_id });
await client.close();

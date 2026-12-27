import { afterEach, expect, test, vi } from "vitest";
import { localPrompt, parseLocalTurn, runLocalTurn } from "@/lib/local-turn";
import { localFetch, manual, type LocalChoice } from "@/components/local-agent";
import { modelHeaders } from "@/components/model-key";
import type { Profile } from "@/lib/profile";

afterEach(() => vi.unstubAllGlobals());

test("local context omits IDs for authorization, precise addresses, and prior confirmations", () => {
  const prompt = localPrompt({
    name: "Private Name", address: "Secret Lane", city: "Bengaluru", userId: "private-id", diet: "veg",
    allergens: ["peanut"], budget: 300,
  } as Profile, { items: [] } as unknown as Parameters<typeof localPrompt>[1], [
    { role: "assistant", parts: [{ type: "dynamic-tool", toolName: "preview_order", output: { structuredContent: { confirmation_id: "conf_secret" } } }] },
    { role: "user", parts: [{ type: "text", text: "Dosa" }] },
  ]);
  expect(prompt).toContain("peanut");
  expect(prompt).toContain("Dosa");
  expect(prompt).not.toMatch(/Private Name|Secret Lane|private-id|conf_secret|place_order|cancel_order/);
});

test.each(["place_order", "cancel_order", "constructor", "__proto__", "shell"])("cannot request %s through local output", tool => {
  expect(() => parseLocalTurn({ tool, input: {} })).toThrow("unsupported action");
});

test("validates arguments and performs only the requested tool followed by a cart preview", async () => {
  expect(() => parseLocalTurn({ tool: "add_to_cart", input: { dish_id: "D001", quantity: -2 } })).toThrow();
  expect(() => parseLocalTurn({ tool: "search_restaurants", input: { user_id: "foreign" } })).toThrow();
  const run = vi.fn().mockResolvedValueOnce({ items: [{}] }).mockResolvedValueOnce({ error: { message: "Refused" } });
  const turn = parseLocalTurn({ tool: "add_to_cart", input: { dish_id: "D001" } });
  expect(await runLocalTurn(turn, run, false)).toBe("Refused");
  expect(run.mock.calls.map(([name]) => name)).toEqual(["add_to_cart", "preview_order"]);
});

const choice: LocalChoice = { provider: "local", id: "codex:", name: "Codex / default", model: "", confirm: false };
const code = "x".repeat(32);
const init = { headers: modelHeaders("user", choice), body: JSON.stringify({ messages: [] }), method: "POST" };

test("pairing code stays on loopback and no cookies or provider keys are sent there", async () => {
  vi.stubGlobal("sessionStorage", { getItem: () => code });
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ prompt: "Twiggy Genie\ntest" }))
    .mockResolvedValueOnce(Response.json({ text: '{"reply":"hello"}' })).mockResolvedValueOnce(new Response("stream"));
  vi.stubGlobal("fetch", mock);
  const response = await localFetch("user", vi.fn())("/api/chat", init);
  expect(await response.text()).toBe("stream");
  const [initial, local, final] = mock.mock.calls;
  expect(local![0]).toBe("http://127.0.0.1:43821/generate");
  expect(local![1].credentials).toBe("omit");
  expect(local![1].headers.Authorization).toBe("Bearer " + code);
  expect(local![1].headers["x-model-key"]).toBeUndefined();
  for (const call of [initial!, final!]) {
    expect(call[0]).toBe("/api/chat");
    expect(JSON.stringify([...call[1].headers, call[1].body])).not.toContain(code);
  }
  expect(JSON.parse(final![1].body).local.action.reply).toBe("hello");
});

test("confirmations never call an agent, and manual transfer uses exactly the pasted JSON", async () => {
  const mock = vi.fn().mockResolvedValueOnce(new Response("approval"))
    .mockResolvedValueOnce(Response.json({ prompt: "request" })).mockResolvedValueOnce(new Response("reply"));
  vi.stubGlobal("fetch", mock);
  const request = localFetch("user", handoff => handoff?.finish('{"reply":"hi"}'));
  expect(await (await request("/api/chat", init)).text()).toBe("approval");
  await request("/api/chat", { ...init, headers: modelHeaders("user", manual) });
  expect(mock).toHaveBeenCalledTimes(3);
  expect(JSON.parse(mock.mock.calls[2]![1].body).local.action.reply).toBe("hi");
});

test.each(["get_menu", "search_restaurants"])("retains %s references through a clarification", toolName => {
  const item = { dish_id: "D0003", name: "Dosa", price: 100, can_add: true, spice_level: 3 };
  const restaurant = { restaurant_id: "R001", name: "Cafe" };
  const structuredContent = toolName === "get_menu"
    ? { restaurant, dishes: [{ ...item, dish_id: "D0002", can_add: false }, item] }
    : { restaurants: [{ ...restaurant, can_order: true, matching_dishes: [item] }] };
  const prompt = localPrompt({ city: "Bengaluru" } as Profile, { items: [] } as unknown as Parameters<typeof localPrompt>[1], [
    { role: "assistant", parts: [{ type: "dynamic-tool", toolName, output: { structuredContent } }] },
    { role: "user", parts: [{ type: "text", text: "Is it spicy?" }] },
    { role: "assistant", parts: [{ type: "text", text: "Yes." }] },
    { role: "user", parts: [{ type: "text", text: "Add it" }] },
  ]);
  expect(prompt).toContain("R001");
  expect(prompt).toContain("D0003");
  expect(prompt).not.toContain("D0002");
});

test("restarted bridge clears the stale code without sending the request to another provider", async () => {
  const removeItem = vi.fn();
  const lost = vi.fn();
  vi.stubGlobal("sessionStorage", { getItem: () => code, removeItem });
  const mock = vi.fn().mockResolvedValueOnce(Response.json({ prompt: "Twiggy Genie\ntest" }))
    .mockResolvedValueOnce(Response.json({}, { status: 403 }));
  vi.stubGlobal("fetch", mock);
  const response = await localFetch("user", vi.fn(), lost)("/api/chat", init);
  expect(response.ok).toBe(false);
  expect(lost).toHaveBeenCalledOnce();
  expect(removeItem).toHaveBeenCalledWith("twiggy-bridge:user");
  expect(mock).toHaveBeenCalledTimes(2);
});

import { expect, test, vi } from "vitest";
import { harnessPrompt, parseHarnessTurn, runHarnessTurn } from "@/lib/harness-turn";
import type { Profile } from "@/lib/profile";
test("harness context omits IDs for authorization, precise addresses, and prior confirmations", () => {
  const prompt = harnessPrompt({
    name: "Private Name", address: "Secret Lane", city: "Bengaluru", userId: "private-id", diet: "veg",
    allergens: ["peanut"], budget: 300,
  } as Profile, { items: [] } as unknown as Parameters<typeof harnessPrompt>[1], [
    { role: "assistant", parts: [{ type: "dynamic-tool", toolName: "preview_order", output: { structuredContent: { confirmation_id: "conf_secret" } } }] },
    { role: "user", parts: [{ type: "text", text: "Dosa" }] },
  ]);
  expect(prompt).toContain("peanut");
  expect(prompt).toContain("Dosa");
  expect(prompt).not.toMatch(/Private Name|Secret Lane|private-id|conf_secret|place_order|cancel_order/);
});

test.each(["place_order", "cancel_order", "constructor", "__proto__", "shell"])("cannot request %s through harness output", tool => {
  expect(() => parseHarnessTurn({ tool, input: {} })).toThrow("unsupported action");
});

test("validates arguments and performs only the requested tool followed by a cart preview", async () => {
  expect(() => parseHarnessTurn({ tool: "add_to_cart", input: { dish_id: "D001", quantity: -2 } })).toThrow();
  expect(() => parseHarnessTurn({ tool: "search_restaurants", input: { user_id: "foreign" } })).toThrow();
  const run = vi.fn().mockResolvedValueOnce({ items: [{}] }).mockResolvedValueOnce({ error: { message: "Refused" } });
  const turn = parseHarnessTurn({ tool: "add_to_cart", input: { dish_id: "D001" } });
  expect(await runHarnessTurn(turn, run, false)).toBe("Refused");
  expect(run.mock.calls.map(([name]) => name)).toEqual(["add_to_cart", "preview_order"]);
});

test.each(["get_menu", "search_restaurants"])("retains %s references through a clarification", toolName => {
  const item = { dish_id: "D0003", name: "Dosa", price: 100, can_add: true, spice_level: 3 };
  const restaurant = { restaurant_id: "R001", name: "Cafe" };
  const structuredContent = toolName === "get_menu"
    ? { restaurant, dishes: [{ ...item, dish_id: "D0002", can_add: false }, item] }
    : { restaurants: [{ ...restaurant, can_order: true, matching_dishes: [item] }] };
  const prompt = harnessPrompt({ city: "Bengaluru" } as Profile, { items: [] } as unknown as Parameters<typeof harnessPrompt>[1], [
    { role: "assistant", parts: [{ type: "dynamic-tool", toolName, output: { structuredContent } }] },
    { role: "user", parts: [{ type: "text", text: "Is it spicy?" }] },
    { role: "assistant", parts: [{ type: "text", text: "Yes." }] },
    { role: "user", parts: [{ type: "text", text: "Add it" }] },
  ]);
  expect(prompt).toContain("R001");
  expect(prompt).toContain("D0003");
  expect(prompt).not.toContain("D0002");
});

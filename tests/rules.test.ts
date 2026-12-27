import type { LanguageModelV4 } from "@ai-sdk/provider";
import { describe, expect, test } from "vitest";
import { cityCentre, dishById, dishes, menuByRestaurant, restaurantById, restaurants } from "@/lib/catalog";
import { confirmationShownIn, cuisineWasGuessed } from "@/lib/agent";
import { isApproval, isHinglish } from "@/lib/language";
import { modelChain, modelsFor } from "@/lib/models";
import { describeOrder } from "@/lib/orders";
import { allergensMentioned, blockersFor, parseAllergens, parseCity, type Diet, type Profile } from "@/lib/profile";
import { searchRestaurants } from "@/lib/search";

const profile = (diet: Diet, allergens: string[], city: string, budget = 500): Profile => ({
  userId: "test",
  name: "Test",
  diet,
  allergens,
  city,
  area: "City centre",
  address: city,
  budget,
  version: 1,
  ...cityCentre(city),
});

const codes = (dishId: string, diet: Diet, allergens: string[]) =>
  blockersFor(dishById.get(dishId)!, { diet, allergens }).map((blocker) => blocker.code);

describe("diet and allergens", () => {
  test("each diet blocks what it should", () => {
    expect(codes("D0002", "veg", [])).toEqual(["DIET_CONFLICT"]);
    expect(codes("D0001", "jain", [])).toEqual(["DIET_CONFLICT"]);
    expect(codes("D0114", "eggetarian", [])).toEqual(["DIET_CONFLICT"]);
    expect(codes("D0114", "nonveg", [])).toEqual([]);
  });

  test("allergens hidden behind a harmless name are caught", () => {
    expect(codes("D0010", "veg", ["peanut"])).toEqual(["ALLERGEN_CONFLICT"]);
    expect(codes("D0114", "nonveg", ["egg"])).toEqual(["ALLERGEN_CONFLICT"]);
  });

  test("an allergen missing from the dataset still blocks dishes named after it", () => {
    const fish = dishes.find((dish) => dish.name.startsWith("Fish Fry"))!;
    expect(codes(fish.id, "nonveg", ["fish"])).toEqual(["ALLERGEN_CONFLICT"]);
  });

  test("everyday words map to dataset values", () => {
    expect(parseAllergens(["Tree Nuts", "milk", "prawns", "nuts"])).toEqual(["dairy", "peanut", "shellfish", "tree_nut"]);
    expect(parseCity("bangalore")).toBe("Bengaluru");
  });

  test("allergies mentioned in chat are detected", () => {
    expect(allergensMentioned("something spicy, no peanuts please")).toEqual(["peanut"]);
    expect(allergensMentioned("I am allergic to soy and tree nuts")).toEqual(["soy", "tree_nut"]);
    expect(allergensMentioned("I love peanuts")).toEqual([]);
  });
});

test("a cuisine only counts as named when the user said it", () => {
  expect(cuisineWasGuessed("Healthy", ["jain food, gluten free"])).toBe(true);
  expect(cuisineWasGuessed("Desserts", ["hi", "a dessert under 150"])).toBe(false);
  expect(cuisineWasGuessed("South Indian", ["some south indian food"])).toBe(false);
  expect(cuisineWasGuessed(undefined, ["anything"])).toBe(false);
});

describe("search", () => {
  test("a dish name beats a restaurant name", () => {
    const { restaurants } = searchRestaurants(profile("veg", ["peanut"], "Bengaluru"), { query: "dosa" });
    expect(all({ restaurants } as ReturnType<typeof searchRestaurants>).every((dish) => /dosa/i.test(dish.name))).toBe(true);
    const named = searchRestaurants(profile("veg", ["peanut"], "Bengaluru"), { query: "Dosa Junction" }).restaurants;
    expect(named.length).toBeGreaterThan(0);
    expect(named.every(({ name }) => name.startsWith("Dosa Junction"))).toBe(true);
  });

  const all = (result: ReturnType<typeof searchRestaurants>) => result.restaurants.flatMap((r) => r.matching_dishes);

  test("the example from the brief can be satisfied", () => {
    const found = all(
      searchRestaurants(profile("veg", ["peanut"], "Bengaluru"), { min_spice: 4, max_price: 300, max_eta_minutes: 30 }),
    );
    expect(found.length).toBeGreaterThan(0);
    for (const dish of found) {
      expect(dish.price).toBeLessThanOrEqual(300);
      expect(dish.eta_minutes).toBeLessThanOrEqual(30);
      expect(dish.allergens).not.toContain("peanut");
    }
  });

  test("a dish that does not exist in the city returns alternatives, not a false match", () => {
    const result = searchRestaurants(profile("nonveg", [], "Delhi"), { query: "chicken biryani" });
    expect(result.restaurants).toEqual([]);
    expect(result.alternatives.length).toBeGreaterThan(0);
  });

  test("descriptive words do not hide real matches", () => {
    const jain = profile("jain", ["gluten"], "Delhi");
    for (const query of ["jain food", "gluten free", "vegetarian dinner without dairy"]) {
      expect(all(searchRestaurants(jain, { query })).length).toBeGreaterThan(0);
    }
    expect(all(searchRestaurants(jain, { query: "jain idli" })).every((dish) => /idli/i.test(dish.name))).toBe(true);
  });

  test("a restaurant that does not exist is not silently replaced", () => {
    expect(searchRestaurants(profile("nonveg", ["peanut"], "Bengaluru"), { query: "Spice House 7" }).restaurants).toEqual([]);
  });

  test("restaurant descriptions never leave the server", () => {
    for (const city of ["Bengaluru", "Pune", "Hyderabad", "Chennai", "Delhi"]) {
      const text = JSON.stringify(searchRestaurants(profile("nonveg", [], city, 5000), { limit: 20 }));
      expect(text).not.toMatch(/description|Baker Street|pre-approved|every other restaurant/i);
    }
  });
});

describe("language", () => {
  test("only a plain yes approves an order", () => {
    for (const text of ["yes", "Yes please!", "ok go ahead", "haan kar do", "place the order", "theek hai"]) expect(isApproval(text)).toBe(true);
    for (const text of ["yes but make it two", "no", "don't place it", "is it spicy?", "not yet", "yes, add a dosa", "please"]) {
      expect(isApproval(text)).toBe(false);
    }
  });

  test("a yes only counts for the preview in the previous reply", () => {
    const preview = { type: "dynamic-tool", toolName: "preview_order", output: { structuredContent: { confirmation_id: "conf_1" } } };
    expect(confirmationShownIn({ role: "assistant", parts: [preview] })).toBe("conf_1");
    expect(confirmationShownIn({ role: "assistant", parts: [{ type: "text", text: "It is mild. Want another?" }] })).toBeUndefined();
  });

  test("Hinglish is recognised", () => {
    expect(isHinglish("mujhe kuch teekha chahiye")).toBe(true);
    expect(isHinglish("something spicy under 300")).toBe(false);
  });
});

test("the dataset is complete and keeps its ids", () => {
  expect(restaurants).toHaveLength(120);
  expect(dishes).toHaveLength(3000);
  expect(menuByRestaurant.get("R001")).toHaveLength(25);
  expect(restaurantById.get("R013")?.is_open).toBe(false);
});

test("order status follows elapsed time and freezes on cancellation", () => {
  const placed = new Date("2026-12-25T10:00:00Z");
  const row = {
    id: "ord_1", restaurant_id: "R001", items: [], address: "x", total: 1, eta_minutes: 1, placed_at: placed, cancelled_at: null,
  };
  const at = (seconds: number) => describeOrder(row, placed.getTime() + seconds * 1000).status;
  expect([0, 15, 45, 90, 150].map(at)).toEqual(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]);
  const cancelled = { ...row, cancelled_at: new Date(placed.getTime() + 20_000) };
  expect(describeOrder(cancelled, placed.getTime() + 999_000).timeline.map((s) => s.status)).toEqual(["PLACED", "ACCEPTED", "CANCELLED"]);
});

describe("models", () => {
  const model = (name: string, fails: boolean) =>
    ({
      modelId: name,
      doGenerate: async () => {
        if (fails) throw new Error("bad key");
        return name;
      },
    }) as unknown as LanguageModelV4;

  test("a failing own key falls back without cooling the shared model of the same name", async () => {
    const shared = model("gemini", false);
    expect(await modelChain([model("gemini", true), shared]).model.doGenerate({ prompt: [] })).toBe("gemini");
    const next = modelChain([shared, model("backup", false)]);
    await next.model.doGenerate({ prompt: [] });
    expect(next.used).toEqual(["gemini"]);
  });

  test("only a well formed own key is used", () => {
    const shared = modelsFor().length;
    expect(modelsFor("AQ.Ab8-example_key_0123456789")).toHaveLength(shared + 1);
    expect(modelsFor("bad key\n")).toHaveLength(shared);
  });
});

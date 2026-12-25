import { describe, expect, test } from "vitest";
import { cityCentre, dishById, dishes, menuByRestaurant, restaurantById, restaurants } from "@/lib/catalog";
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

describe("search", () => {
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

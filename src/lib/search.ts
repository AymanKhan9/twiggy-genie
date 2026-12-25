import { dishById, menuByRestaurant, restaurantById, restaurants, travelMinutes, type Dish, type Restaurant } from "./catalog";
import { RuleError } from "./errors";
import { blockersFor, knownAllergens, parseAllergens, parseCity, type Profile } from "./profile";

export type SearchInput = {
  query?: string;
  city?: string;
  cuisine?: string;
  veg_only?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta_minutes?: number;
  min_spice?: number;
  max_spice?: number;
  exclude_allergens?: string[];
  limit?: number;
};

const describedByFilters = new Set(
  "veg vegetarian vegan jain nonveg eggetarian food dish meal order something some any good nice best spicy mild light hot sweet cheap quick fast healthy breakfast lunch dinner snack no not non without free less more with and or for from the a an under below".split(" "),
);

const DISHES_PER_RESTAURANT = 4;
const ALTERNATIVES = 5;

const words = (text: string) =>
  text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => word.replace(/s$/, ""));

function dishView(dish: Dish, travel: number, profile: Profile) {
  const blockers = blockersFor(dish, profile);
  return {
    dish_id: dish.id,
    name: dish.name,
    price: dish.price,
    veg_type: dish.veg_type,
    jain_friendly: dish.jain_friendly,
    spice_level: dish.spice_level,
    allergens: dish.allergens,
    prep_minutes: dish.prep_minutes,
    rating: dish.rating,
    eta_minutes: dish.prep_minutes + travel,
    can_add: blockers.length === 0,
    blocked_by: blockers.map((blocker) => blocker.message),
  };
}

function restaurantView(restaurant: Restaurant, profile: Profile) {
  return {
    restaurant_id: restaurant.id,
    name: restaurant.name,
    city: restaurant.city,
    cuisine: restaurant.cuisine,
    rating: restaurant.rating,
    price_band: restaurant.price_band,
    open_hours: restaurant.open_hours,
    is_open: restaurant.is_open,
    can_order: restaurant.is_open && restaurant.city === profile.city,
    travel_minutes: travelMinutes(profile, restaurant),
  };
}

export function getMenu(profile: Profile, restaurantId: string) {
  const restaurant = restaurantById.get(restaurantId.toUpperCase());
  if (!restaurant) throw new RuleError("NOT_FOUND", `No restaurant has the id ${restaurantId}.`);
  const view = restaurantView(restaurant, profile);
  const menu = menuByRestaurant.get(restaurant.id) ?? [];
  return { restaurant: view, dishes: menu.map((dish) => dishView(dish, view.travel_minutes, profile)) };
}

export function searchRestaurants(profile: Profile, input: SearchInput) {
  const city = input.city ? parseCity(input.city) : profile.city;
  const maxPrice = input.max_price ?? profile.budget;
  const cuisine = input.cuisine?.toLowerCase();
  const allergenWords = new Set(knownAllergens.flatMap((allergen) => allergen.split("_")));
  const typed = words(input.query ?? "");
  const negated = typed.some((word) => ["no", "without", "free"].includes(word));
  const wanted = typed.filter((word) => !describedByFilters.has(word) && !(negated && allergenWords.has(word)));
  const diner = {
    ...profile,
    diet: input.veg_only && profile.diet !== "jain" ? ("veg" as const) : profile.diet,
    allergens: [...new Set([...profile.allergens, ...parseAllergens(input.exclude_allergens ?? [])])],
  };

  const local = restaurants
    .filter((r) => r.city === city && r.rating >= (input.min_rating ?? 0))
    .map((restaurant) => ({ restaurant, view: restaurantView(restaurant, profile) }));

  const eligible = (dish: Dish, travel: number) =>
    dish.price <= maxPrice &&
    dish.prep_minutes + travel <= (input.max_eta_minutes ?? Infinity) &&
    dish.spice_level >= (input.min_spice ?? 0) &&
    dish.spice_level <= (input.max_spice ?? 5) &&
    blockersFor(dish, diner).length === 0;

  const collect = (matches: (dish: Dish, restaurant: Restaurant) => boolean) =>
    local
      .map(({ restaurant, view }) => {
        const found = (menuByRestaurant.get(restaurant.id) ?? [])
          .filter((dish) => matches(dish, restaurant) && eligible(dish, view.travel_minutes))
          .sort((a, b) => b.rating - a.rating || a.price - b.price);
        return {
          ...view,
          match_count: found.length,
          matching_dishes: found
            .slice(0, DISHES_PER_RESTAURANT)
            .map((dish) => dishView(dish, view.travel_minutes, diner)),
        };
      })
      .filter((entry) => entry.match_count > 0)
      .sort((a, b) => Number(b.is_open) - Number(a.is_open) || b.rating - a.rating);

  const inCuisine = (r: Restaurant) => !cuisine || words(r.cuisine).join(" ") === words(cuisine).join(" ");
  const covers = (field: string) => {
    const present = new Set(words(field));
    return wanted.every((word) => present.has(word));
  };
  const byDish = collect((dish, restaurant) => inCuisine(restaurant) && covers(dish.name));
  const found =
    byDish.length > 0
      ? byDish
      : collect((_, restaurant) => inCuisine(restaurant) && (covers(restaurant.name) || covers(restaurant.cuisine)));

  const orderable = found.filter((entry) => entry.is_open);
  const alternatives =
    orderable.length > 0
      ? []
      : collect((dish, restaurant) => {
          const text = new Set(words(`${dish.name} ${restaurant.name}`));
          return wanted.some((word) => text.has(word)) || (cuisine !== undefined && inCuisine(restaurant));
        })
          .concat(collect(() => true))
          .filter((entry) => entry.is_open)
          .flatMap((entry) =>
            entry.matching_dishes.map((dish) => ({
              ...dish,
              restaurant_id: entry.restaurant_id,
              restaurant_name: entry.name,
            })),
          )
          .filter((dish, index, all) => all.findIndex((other) => other.dish_id === dish.dish_id) === index)
          .slice(0, ALTERNATIVES);

  return {
    restaurants: found.slice(0, input.limit ?? 6),
    total_restaurants: found.length,
    alternatives,
    applied_filters: {
      city,
      cuisine: input.cuisine ?? null,
      diet: diner.diet,
      excluded_allergens: diner.allergens,
      max_price: maxPrice,
    },
    note:
      orderable.length > 0
        ? "Only dishes that fit the user's diet, allergens and filters are listed."
        : "No open restaurant in this city matches the request. Say so before offering an alternative.",
  };
}

export function findDish(dishId: string): { dish: Dish; restaurant: Restaurant } {
  const dish = dishById.get(dishId.toUpperCase());
  const restaurant = dish && restaurantById.get(dish.restaurant_id);
  if (!dish || !restaurant) throw new RuleError("NOT_FOUND", `No dish has the id ${dishId}.`);
  return { dish, restaurant };
}

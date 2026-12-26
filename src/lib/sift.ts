import { dishes, restaurantById } from "./catalog";
import { personas } from "./personas";
import { blockersFor } from "./profile";

const SHOWN = 84;
const asha = personas.asha;
const local = dishes.filter((dish) => restaurantById.get(dish.restaurant_id)!.city === asha.city);

function removedAt(dish: (typeof dishes)[number]) {
  const codes = blockersFor(dish, asha).map((blocker) => blocker.code);
  if (codes.includes("DIET_CONFLICT")) return 1;
  if (codes.includes("ALLERGEN_CONFLICT")) return 2;
  if (!restaurantById.get(dish.restaurant_id)!.is_open) return 3;
  if (dish.price > 300 || dish.spice_level < 4) return 4;
  return 5;
}

const sorted = local.map((dish) => ({ id: dish.id, name: dish.name, type: dish.veg_type, removed: removedAt(dish) }));
const left = (stage: number) => sorted.filter((dish) => dish.removed > stage).length;

export const siftCounts = [0, 1, 2, 3, 4].map(left);

const rank = [0, 1, 2, 4, 3, 5];
const byName = new Map(sorted.toSorted((a, b) => rank[a.removed]! - rank[b.removed]!).map((dish) => [dish.name, dish]));
const unique = [...byName.values()];
const kept = unique.filter((dish) => dish.removed === 5);
const others = unique.filter((dish) => dish.removed < 5);
const step = others.length / (SHOWN - kept.length);
const sampled = Array.from({ length: SHOWN - kept.length }, (_, index) => others[Math.floor(index * step)]!);

const mixed = (id: string) => [...id].reverse().join("");

export const siftWall = [...kept, ...sampled].toSorted((a, b) => mixed(a.id).localeCompare(mixed(b.id)));

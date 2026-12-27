import { dishes, restaurantById } from "./catalog";
import { personas } from "./personas";
import { blockersFor } from "./profile";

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

const removed = local.map(removedAt);
const left = (stage: number) => removed.filter(step => step > stage).length;

export const siftCounts = [0, 1, 2, 3, 4].map(left);

export const examples = ["D0005", "D0901", "D2114", "D0455", "D1815"].map((id, stage) => {
  const dish = local.find(d => d.id === id && removedAt(d) > stage)!;
  return { name: dish.name, type: dish.veg_type, restaurant: restaurantById.get(dish.restaurant_id)!.name, price: dish.price };
});

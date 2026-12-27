import { BowlFoodIcon } from "@phosphor-icons/react/ssr";

// Illustrative servings. Never substitute a different dish for an unknown item.
const photos: [RegExp, string][] = [
  [/kadai paneer/i, "kadai"],
  [/dosa/i, "dosa"],
  [/schezwan fried rice/i, "rice"],
  [/bhel puri/i, "bhel"],
  [/biryani/i, "biryani"],
  [/pav bhaji/i, "pav"],
  [/idli/i, "idli"],
  [/chicken kathi roll/i, "roll"],
  [/veg manchurian/i, "manchurian"],
];

export function FoodPhoto({ name, eager = false }: { name: string; eager?: boolean }) {
  const image = photos.find(([pattern]) => pattern.test(name))?.[1];
  if (!image) return <span className="food-photo fallback" aria-hidden><BowlFoodIcon size={28} /></span>;
  return (
    <span aria-hidden className={image === "kadai" ? "food-photo handled" : "food-photo"}>
      <img alt="" loading={eager ? "eager" : "lazy"} decoding="async" src={`/menu/${image}.webp`} />
    </span>
  );
}

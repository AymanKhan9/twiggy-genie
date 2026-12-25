import { cities, cityCentre, type Dish, type Point } from "./catalog";
import { RuleError } from "./errors";

export const diets = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type Diet = (typeof diets)[number];

export type Profile = Point & {
  userId: string;
  name: string;
  diet: Diet;
  allergens: string[];
  city: string;
  area: string;
  address: string;
  budget: number;
  version: number;
};

export const knownAllergens = ["dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"];

const allergenAliases: Record<string, string[]> = {
  nut: ["peanut", "tree_nut"],
  groundnut: ["peanut"],
  moongphali: ["peanut"],
  treenut: ["tree_nut"],
  cashew: ["tree_nut"],
  almond: ["tree_nut"],
  milk: ["dairy"],
  lactose: ["dairy"],
  cheese: ["dairy"],
  wheat: ["gluten"],
  soya: ["soy"],
  prawn: ["shellfish"],
  shrimp: ["shellfish"],
  crab: ["shellfish"],
};

const cityAliases: Record<string, string> = {
  bangalore: "Bengaluru",
  bombay: "Mumbai",
  madras: "Chennai",
  "new delhi": "Delhi",
};

const dietAliases: Record<string, Diet> = {
  vegetarian: "veg",
  egg: "eggetarian",
  "non-veg": "nonveg",
  non_veg: "nonveg",
  "non-vegetarian": "nonveg",
};

const areaPoints: Record<string, Record<string, Point>> = {
  Bengaluru: {
    Indiranagar: { lat: 12.9784, lng: 77.6408 },
    Koramangala: { lat: 12.9352, lng: 77.6245 },
    Jayanagar: { lat: 12.925, lng: 77.5938 },
  },
  Chennai: {
    "T Nagar": { lat: 13.0418, lng: 80.2341 },
    Adyar: { lat: 13.0012, lng: 80.2565 },
    "Anna Nagar": { lat: 13.085, lng: 80.2101 },
  },
  Delhi: {
    "Connaught Place": { lat: 28.6315, lng: 77.2167 },
    "Hauz Khas": { lat: 28.5494, lng: 77.2001 },
    "Karol Bagh": { lat: 28.6519, lng: 77.1909 },
  },
  Hyderabad: {
    "Banjara Hills": { lat: 17.4126, lng: 78.4392 },
    "HITEC City": { lat: 17.4435, lng: 78.3772 },
    Charminar: { lat: 17.3616, lng: 78.4747 },
  },
  Mumbai: {
    Bandra: { lat: 19.0596, lng: 72.8295 },
    Andheri: { lat: 19.1136, lng: 72.8697 },
    Dadar: { lat: 19.0178, lng: 72.8478 },
  },
  Pune: {
    "Koregaon Park": { lat: 18.5362, lng: 73.8939 },
    Kothrud: { lat: 18.5074, lng: 73.8077 },
    "Viman Nagar": { lat: 18.5679, lng: 73.9143 },
  },
};

export const CITY_CENTRE = "City centre";

export const areasByCity = Object.fromEntries(
  cities.map((city) => [city, [CITY_CENTRE, ...Object.keys(areaPoints[city] ?? {})]]),
);

export function areaPoint(city: string, area: string): Point {
  return areaPoints[city]?.[area] ?? cityCentre(city);
}

const singular = (word: string) => word.replace(/s$/, "");

export function parseAllergen(raw: string): string[] {
  const key = singular(raw.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  return allergenAliases[key] ?? allergenAliases[key.replace("_", "")] ?? (key ? [key] : []);
}

export function parseAllergens(raw: string[]): string[] {
  return [...new Set(raw.flatMap(parseAllergen))].sort();
}

export function parseCity(raw: string): string {
  const key = raw.trim().toLowerCase();
  const city = cityAliases[key] ?? cities.find((c) => c.toLowerCase() === key);
  if (!city) throw new RuleError("UNKNOWN_CITY", `Twiggy serves ${cities.join(", ")}.`);
  return city;
}

export function parseDiet(raw: string): Diet {
  const key = raw.trim().toLowerCase();
  const diet = dietAliases[key] ?? diets.find((d) => d === key);
  if (!diet) throw new RuleError("UNKNOWN_DIET", `Diet must be one of ${diets.join(", ")}.`);
  return diet;
}

export function allergensMentioned(text: string): string[] {
  const negation = /\b(?:no|without|avoid|allergic to|allergy to|allergy:|free of)\s+([a-z\s,]+)/g;
  const nameable = new Set([...knownAllergens, ...Object.keys(allergenAliases)]);
  const phrases = [...text.toLowerCase().matchAll(negation)].map((match) => match[1] ?? "");
  return parseAllergens(
    phrases.flatMap((phrase) => {
      const words = phrase.replace(/tree nuts?/g, "tree_nut").split(/[\s,]+/).slice(0, 5);
      return words.filter((word) => nameable.has(singular(word)));
    }),
  );
}

export type Blocker = { code: "DIET_CONFLICT" | "ALLERGEN_CONFLICT"; message: string };

const dietAllows: Record<Diet, (dish: Dish) => boolean> = {
  nonveg: () => true,
  eggetarian: (dish) => dish.veg_type !== "nonveg",
  veg: (dish) => dish.veg_type === "veg",
  jain: (dish) => dish.veg_type === "veg" && dish.jain_friendly,
};

export function blockersFor(dish: Dish, profile: Pick<Profile, "diet" | "allergens">): Blocker[] {
  const blockers: Blocker[] = [];
  if (!dietAllows[profile.diet](dish)) {
    blockers.push({
      code: "DIET_CONFLICT",
      message: `${dish.name} does not fit a ${profile.diet} diet.`,
    });
  }
  const nameWords = dish.name.toLowerCase().split(/\W+/);
  const hits = profile.allergens.filter(
    (allergen) => dish.allergens.includes(allergen) || nameWords.includes(allergen),
  );
  if (hits.length > 0) {
    blockers.push({
      code: "ALLERGEN_CONFLICT",
      message: `${dish.name} contains ${hits.join(" and ").replaceAll("_", " ")}.`,
    });
  }
  return blockers;
}

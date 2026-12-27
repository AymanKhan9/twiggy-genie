import { z } from "zod";
import { dishes, restaurants } from "./catalog";
import { pool, transaction } from "./db";
import { RuleError } from "./errors";

type Taste = { key: string; text: string };
export type FoodMemory = { enabled: boolean; preferences: Taste[] };

const vocabulary = new Set([
  ...dishes.map(d => d.name), ...restaurants.map(r => r.cuisine),
  "spicy mild spice hot extra medium less more very low high level teekha tikha teekhi chatpata chatpati",
  "sweet salty tangy sour bitter crispy crunchy light healthy fried grilled cold fresh rich creamy oily oil",
  "sugar salt protein carbs calories vegetarian vegan veg nonveg non-veg jain egg eggs meat fish seafood",
  "onion onions garlic coriander cilantro capsicum mushroom mushrooms tomato tomatoes cheese tofu paneer",
  "chutney tamarind mint sauce ketchup pickle mayo mayonnaise curd yogurt butter milk ghee masala",
  "pizza pizzas pasta burgers burger fries tacos sushi ramen momo momos salad salads biryani rice noodles bread roti chapati paratha dal rajma chaat pani puri samosa idli dosa",
  "indian south north punjabi chinese italian thai japanese mexican korean continental street cuisine flavour flavor snack snacky",
  "food foods dishes dish meals meal snacks snack breakfast lunch dinner desserts dessert sandwiches",
  "drinks drink coffee tea chai juice chocolate mango vanilla ice cream cake fruit vegetables veggies khana khaana",
].flatMap(name => name.toLowerCase().match(/[a-z-]+/g) ?? []));
const modifiers = new Set("a an the my and with without for at to over in on of or really very little bit usually always only no not too".split(" "));

// Keep only short, declarative food preferences. Never copy arbitrary messages,
// instructions, medical claims, or one-off requests into a future chat.
export function tasteFrom(text: string): Taste | undefined {
  const line = text.trim().toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ")
    .replace(/^(?:please )?(?:remember|save)(?: that)?[,:]? /, "").replace(/[.!]+$/, "");
  const budget = line.match(/^my (?:usual |preferred )?budget is (?:under |around )?(?:₹|rs\.? ?)?(\d{2,4})(?: per meal)?$/);
  if (budget && Number(budget[1]) >= 50) return { key: "budget", text: "My usual budget is ₹" + budget[1] };
  if (line.length > 120) return;
  const favorite = line.match(/^my favou?rite ([a-z -]+) is (.+)$/);
  const english = line.match(/^i (?:usually |always |really )?(like|love|prefer|avoid|hate|dislike|don't like|do not like|no longer like) (.+)$/);
  const hindi = line.match(/^mujhe (.+?) (nahi |nahin )?pasand hai$/);
  const food = favorite?.[2] ?? english?.[2] ?? hindi?.[1];
  if (!food || food.length > 64) return;
  const words = food.split(" ");
  if (!words.some(w => vocabulary.has(w)) || !words.every(w => vocabulary.has(w) || modifiers.has(w))) return;
  if (favorite) {
    const category = favorite[1]!;
    if (category.length > 25 || !category.split(" ").every(w => vocabulary.has(w))) return;
    return { key: "favorite:" + category, text: "My favorite " + category + " is " + food };
  }
  const negative = hindi ? !!hindi[2] : !["like", "love", "prefer"].includes(english![1]!);
  const spice = /^(?:(?:extra|very|less|medium|mild|low|high) )?(?:mild|spicy|spice|teekha|tikha)(?: food| khana| meals)?$/.test(food);
  return { key: spice ? "spice" : "taste:" + food, text: (negative ? "I avoid " : "I prefer ") + food };
}

export function tastesFromMessage(message: string) {
  if (/\b(?:do not|don.t|never) (?:remember|save|store)\b/i.test(message)) return { tastes: [], standalone: false };
  const parts = message.trim().split(/[.!;]+\s+|,?\s+(?:and|but)\s+(?=i |my |mujhe )|,\s+(?=i |my |mujhe )/i);
  const tastes = parts.map(tasteFrom).filter((t): t is Taste => !!t);
  return { tastes, standalone: tastes.length > 0 && tastes.length === parts.length };
}

export async function readMemory(userId: string): Promise<FoodMemory> {
  const { rows } = await pool.query<FoodMemory>("select enabled, preferences from food_memory where user_id = $1", [userId]);
  return rows[0] ?? { enabled: true, preferences: [] };
}

export const memoryAction = z.discriminatedUnion("action", [
  z.object({ action: z.literal("toggle"), enabled: z.boolean() }),
  z.object({ action: z.literal("forget"), key: z.string().min(1).max(100) }),
  z.object({ action: z.literal("clear") }),
  z.object({ action: z.literal("add"), text: z.string().trim().min(1).max(120) }),
]);

export type MemoryAction = z.infer<typeof memoryAction>;

type Change = MemoryAction | { action: "learn"; tastes: Taste[] };

export async function updateMemory(userId: string, change: Change) {
  return transaction(async tx => {
    await tx.query("insert into food_memory (user_id) values ($1) on conflict do nothing", [userId]);
    const { rows } = await tx.query<FoodMemory>("select enabled, preferences from food_memory where user_id = $1 for update", [userId]);
    const memory = rows[0]!;
    if (change.action === "toggle") memory.enabled = change.enabled;
    else if (change.action === "clear") memory.preferences = [];
    else if (change.action === "forget") memory.preferences = memory.preferences.filter(p => p.key !== change.key);
    else {
      if (!memory.enabled) return memory;
      const additions = change.action === "learn" ? change.tastes : [tasteFrom(change.text)];
      for (const taste of additions) {
        if (!taste) throw new RuleError("INVALID_INPUT", "Try a short food preference like “I prefer crispy dosa” or “I avoid onions”.");
        memory.preferences = [taste, ...memory.preferences.filter(p => p.key !== taste.key)].slice(0, 24);
      }
    }
    await tx.query("update food_memory set enabled = $2, preferences = $3 where user_id = $1",
      [userId, memory.enabled, JSON.stringify(memory.preferences)]);
    return memory;
  });
}

export async function chatMemory(userId: string, text: string) {
  const { tastes, standalone } = tastesFromMessage(text);
  const memory = tastes.length ? await updateMemory(userId, { action: "learn", tastes }) : await readMemory(userId);
  const preferences = memory.enabled ? memory.preferences.map(p => p.text) : [];
  let reply: string | undefined;
  if (standalone) {
    reply = memory.enabled ? "Saved for future chats. " + tastes.map(p => p.text.replace(/^I /, "You ").replace(/^My /, "Your ")).join(". ") + "."
      : "I’ll keep that in mind for this chat. Food memory is off.";
  } else if (/^(what (?:do you remember about me|are my (?:food )?preferences)|show my (?:food )?memory)[.?!]*$/i.test(text.trim())) {
    reply = !memory.enabled ? "Food memory is off." : preferences.length
      ? "Your saved food preferences\n" + preferences.join("\n")
      : "You have no saved food preferences yet. Try saying “I prefer mild food”.";
  } else if (!tastes.length && /^(please )?(remember|save)\b/i.test(text) && !text.includes("?")) {
    reply = "I couldn't save that as a food preference. Try “I prefer mild food”. Set allergies and dietary restrictions in your profile.";
  }
  return { preferences, reply };
}

// Only run when the user asks to review older chats. Do not learn from model
// replies, tools, or receipts. Each suggestion must be saved individually.
export async function suggestTastes(userId: string) {
  const { rows } = await pool.query<{ text: string }>(
    `select part->>'text' as text
     from (select messages, updated_at from chats where user_id = $1 order by updated_at desc limit 50) c,
       jsonb_array_elements(c.messages) with ordinality as m(message, pos),
       jsonb_array_elements(message->'parts') part
     where message->>'role' = 'user' and part->>'type' = 'text' and length(part->>'text') <= 1000
     order by c.updated_at desc, pos desc limit 200`, [userId]);
  const suggestions = new Map<string, Taste>();
  for (const row of rows) {
    for (const taste of tastesFromMessage(row.text).tastes) {
      if (!suggestions.has(taste.key)) suggestions.set(taste.key, taste);
    }
  }
  return [...suggestions.values()].slice(0, 24);
}

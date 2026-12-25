const approvals = new Set(
  "yes yeah yep yup ok okay sure confirm confirmed approve approved place ahead proceed haan han haa kardo kar karo theek thik pakka bilkul".split(" "),
);
const fillers = new Set(
  "please pls the it my this that order now go do for me ji hai do de dena bhai again sounds good great perfect thanks thank you".split(" "),
);
const hinglish = new Set(
  "mujhe muje chahiye chaiye kuch kuchh bhai yaar haan nahi nahin karo kardo hai mein ke ka ki khana bhookh accha acha teekha mangwa mangao dikhao bata batao wala wali aur thoda jaldi".split(" "),
);

const tokens = (text: string) => text.toLowerCase().match(/[a-z0-9']+/g) ?? [];

export function isApproval(text: string): boolean {
  const said = tokens(text);
  return said.some((word) => approvals.has(word)) && said.every((word) => approvals.has(word) || fillers.has(word));
}

export function isHinglish(text: string): boolean {
  return tokens(text).filter((word) => hinglish.has(word)).length >= 2 || /^\s*haan\b/i.test(text);
}

export type MealTime = "breakfast" | "lunch" | "snack" | "dinner" | "late night";

export function mealTime(now = new Date()): MealTime {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Asia/Kolkata" }).format(now));
  if (hour >= 5 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snack";
  if (hour >= 19 && hour < 23) return "dinner";
  return "late night";
}

export const suggestionsByMeal: Record<MealTime, string[]> = {
  breakfast: ["Idli or dosa in 30 minutes", "A light breakfast under ₹250"],
  lunch: ["A filling thali for lunch", "Biryani for two"],
  snack: ["Something chatpata under ₹150", "Chaat in 30 minutes"],
  dinner: ["A North Indian dinner under ₹400", "Something spicy for dinner"],
  "late night": ["A quick late night snack", "Something sweet under ₹200"],
};

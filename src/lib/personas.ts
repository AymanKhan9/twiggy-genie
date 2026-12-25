import type { ProfileInput } from "./accounts";

export const personas: Record<"asha" | "rahul" | "meera", ProfileInput> = {
  asha: { name: "Asha", diet: "veg", allergens: ["peanut"], city: "Bengaluru", budget: 500 },
  rahul: { name: "Rahul", diet: "nonveg", allergens: ["shellfish"], city: "Chennai", budget: 800 },
  meera: { name: "Meera", diet: "jain", allergens: ["gluten"], city: "Mumbai", budget: 400 },
};

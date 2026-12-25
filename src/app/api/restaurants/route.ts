import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { RuleError } from "@/lib/errors";
import { route } from "@/lib/http";
import { searchRestaurants } from "@/lib/search";
import { searchInput } from "@/lib/tools";

const numeric = ["max_price", "min_rating", "max_eta_minutes", "min_spice", "max_spice", "limit"];

export const GET = route(async (request) => {
  const profile = await requireProfile(request.headers);
  const raw = Object.fromEntries(new URL(request.url).searchParams);
  const filters = Object.entries(raw).map(([key, value]) => {
    if (numeric.includes(key)) return [key, Number(value)];
    if (key === "veg_only") return [key, value === "true"];
    if (key === "exclude_allergens") return [key, value.split(",")];
    return [key, value];
  });
  const parsed = searchInput.safeParse(Object.fromEntries(filters));
  if (!parsed.success) throw new RuleError("INVALID_INPUT", z.prettifyError(parsed.error));
  return searchRestaurants(profile, parsed.data);
});

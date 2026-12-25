import { z } from "zod";
import { getProfile, saveProfile } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { readBody, route } from "@/lib/http";
import { areasByCity, diets, knownAllergens, parseAllergens, parseCity } from "@/lib/profile";

const profileInput = z.object({
  diet: z.enum(diets),
  allergens: z.array(z.string().max(40)).max(20),
  city: z.string(),
  area: z.string(),
  address: z.string().max(200).optional(),
  budget: z.number().int().min(50).max(20000),
});

export const GET = route(async (request) => {
  const user = await sessionUser(request.headers);
  return { profile: (await getProfile(user.id)) ?? null, name: user.name, areasByCity, knownAllergens };
});

export const PUT = route(async (request) => {
  const user = await sessionUser(request.headers);
  const body = await readBody(request, profileInput);
  const profile = await saveProfile(user.id, {
    ...body,
    name: user.name,
    city: parseCity(body.city),
    allergens: parseAllergens(body.allergens),
  });
  return { profile };
});

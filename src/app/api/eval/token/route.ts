import { z } from "zod";
import { createEvalUser, limitRate } from "@/lib/accounts";
import { clientIp, readBody, route } from "@/lib/http";
import { parseAllergens, parseCity, parseDiet } from "@/lib/profile";

const evalProfile = z.object({
  diet: z.string(),
  allergens: z.array(z.string()).default([]),
  city: z.string().default("Bengaluru"),
  budget: z.number().int().positive().default(500),
});

export const POST = route(async (request) => {
  await limitRate(`eval:${clientIp(request)}`, 120, 60);
  const body = await readBody(request, evalProfile);
  const token = await createEvalUser({
    diet: parseDiet(body.diet),
    allergens: parseAllergens(body.allergens),
    city: parseCity(body.city),
    budget: body.budget,
  });
  return { token };
});

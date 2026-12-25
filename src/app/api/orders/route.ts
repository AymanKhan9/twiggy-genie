import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { readBody, route } from "@/lib/http";
import { placeOrder } from "@/lib/orders";

export const POST = route(async (request) => {
  const profile = await requireProfile(request.headers);
  const { confirmation_id } = await readBody(request, z.object({ confirmation_id: z.string() }));
  return placeOrder(profile, confirmation_id);
});

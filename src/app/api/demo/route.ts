import { randomBytes } from "node:crypto";
import { z } from "zod";
import { limitRate, saveProfile } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { clientIp, readBody, route } from "@/lib/http";
import { personas } from "@/lib/personas";

export const POST = route(async (request) => {
  await limitRate(`demo:${clientIp(request)}`, 20, 600);
  const { persona } = await readBody(request, z.object({ persona: z.enum(["asha", "rahul", "meera"]) }));
  const { name, ...profile } = personas[persona];
  const { user } = await auth.api.signUpEmail({
    body: {
      name,
      email: `${persona}-${randomBytes(6).toString("hex")}@demo.twiggy.example`,
      password: randomBytes(18).toString("hex"),
    },
  });
  return { profile: await saveProfile(user.id, { name, ...profile }) };
});

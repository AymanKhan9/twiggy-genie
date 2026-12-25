import { requireProfile } from "@/lib/auth";
import { readBody, route } from "@/lib/http";
import { changeCart, viewCart } from "@/lib/orders";
import { cartInput } from "@/lib/tools";

export const GET = route(async (request) => viewCart(await requireProfile(request.headers)));

export const POST = route(async (request) =>
  changeCart(await requireProfile(request.headers), await readBody(request, cartInput)),
);

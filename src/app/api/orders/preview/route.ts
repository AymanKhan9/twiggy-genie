import { requireProfile } from "@/lib/auth";
import { route } from "@/lib/http";
import { previewOrder } from "@/lib/orders";

export const POST = route(async (request) => previewOrder(await requireProfile(request.headers)));

import { requireProfile } from "@/lib/auth";
import { route } from "@/lib/http";
import { cancelOrder, trackOrder } from "@/lib/orders";

type Context = { params: Promise<{ id: string }> };

export const GET = route(async (request, { params }: Context) =>
  trackOrder(await requireProfile(request.headers), (await params).id),
);

export const DELETE = route(async (request, { params }: Context) =>
  cancelOrder(await requireProfile(request.headers), (await params).id),
);

import { requireProfile } from "@/lib/auth";
import { route } from "@/lib/http";
import { getMenu } from "@/lib/search";

export const GET = route(async (request, { params }: { params: Promise<{ id: string }> }) =>
  getMenu(await requireProfile(request.headers), (await params).id),
);

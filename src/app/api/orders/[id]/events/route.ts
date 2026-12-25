import { requireProfile } from "@/lib/auth";
import { route } from "@/lib/http";
import { trackOrder } from "@/lib/orders";

export const maxDuration = 300;

const POLL_MS = 3000;

export const GET = route(async (request, { params }: { params: Promise<{ id: string }> }) => {
  const profile = await requireProfile(request.headers);
  const { id } = await params;
  let order = await trackOrder(profile, id);

  const stream = new ReadableStream({
    async start(controller) {
      const send = () => controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(order)}\n\n`));
      send();
      while (!request.signal.aborted && !["DELIVERED", "CANCELLED"].includes(order.status)) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        const next = await trackOrder(profile, id);
        const changed = next.status !== order.status;
        order = next;
        if (changed && !request.signal.aborted) send();
      }
      if (!request.signal.aborted) controller.close();
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform" },
  });
});

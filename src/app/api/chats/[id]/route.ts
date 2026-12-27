import { z } from "zod";
import { limitRate } from "@/lib/accounts";
import type { ChatMessage } from "@/lib/agent";
import { requireProfile } from "@/lib/auth";
import { deleteChat, getChat, saveChat } from "@/lib/chats";
import { RuleError } from "@/lib/errors";
import { readBody, route } from "@/lib/http";

type Context = { params: Promise<{ id: string }> };

const chatBody = z.object({
  offset: z.int().nonnegative().optional(),
  messages: z
    .array(
      z.looseObject({
        id: z.string(),
        role: z.enum(["user", "assistant"]),
        parts: z.array(z.looseObject({ type: z.string() })),
      }),
    )
    .min(1)
    .max(200),
});

const identify = async (request: Request, { params }: Context) => {
  const { userId } = await requireProfile(request.headers);
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) throw new RuleError("NOT_FOUND", "That chat does not exist.");
  return { userId, id: id.data };
};

export const GET = route(async (request, context: Context) => {
  const { userId, id } = await identify(request, context);
  return getChat(userId, id);
});

export const PUT = route(async (request, context: Context) => {
  const { userId, id } = await identify(request, context);
  await limitRate(`save:${userId}`, 60, 60);
  const { messages, offset } = await readBody(request, chatBody);
  return saveChat(userId, id, messages as unknown as ChatMessage[], offset);
});

export const DELETE = route(async (request, context: Context) => {
  const { userId, id } = await identify(request, context);
  return deleteChat(userId, id);
});

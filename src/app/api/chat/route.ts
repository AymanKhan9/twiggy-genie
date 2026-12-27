import { createMCPClient } from "@ai-sdk/mcp";
import { createUIMessageStream, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream, type UIMessageStreamWriter } from "ai";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { issueToken, limitRate } from "@/lib/accounts";
import { confirmationShownIn, cuisineWasGuessed, degradedText, instructions, keywordSearch, placedText, previewText, textOf, type ChatMessage } from "@/lib/agent";
import { requireProfile } from "@/lib/auth";
import { restoreMessages } from "@/lib/chats";
import { conversation, recallOrder, sessionOrders } from "@/lib/session-memory";
import { chatMemory } from "@/lib/food-memory";
import { RuleError } from "@/lib/errors";
import { readBody, route } from "@/lib/http";
import { isApproval, isHinglish } from "@/lib/language";
import { handleMcp } from "@/lib/mcp";
import { selectHarness } from "@/lib/harness";
import { harnessPrompt, runHarnessTurn } from "@/lib/harness-turn";
import { modelChain } from "@/lib/models";
import { chatModels } from "@/lib/chat-model";
import { usualDishes, viewCart } from "@/lib/orders";
import { allergensMentioned } from "@/lib/profile";

export const maxDuration = 120;

const MAX_STEPS = 8;
const CHAT_TOKEN_MINUTES = 10;
const MODEL_TIMEOUT = { totalMs: 60_000, chunkMs: 10_000 };

const endsTurn = new Set(["add_to_cart", "preview_order"]);

const chatInput = z.object({
  // Older tabs must not accidentally send a device-only request to a hosted model.
  local: z.never({ error: "This connection is no longer available. Reload and choose a model." }).optional(),
  chatId: z.uuid().optional(),
  offset: z.int().nonnegative().default(0),
  messages: z.array(z.object({ role: z.enum(["user", "assistant"]), parts: z.array(z.looseObject({ type: z.string() })) })).min(1).max(200),
});

type StructuredResult = { structuredContent?: Record<string, any>; isError?: boolean };

function writeText(writer: UIMessageStreamWriter, text: string) {
  const id = randomUUID();
  writer.write({ type: "text-start", id });
  writer.write({ type: "text-delta", id, delta: text });
  writer.write({ type: "text-end", id });
}

export const POST = route(async (request) => {
  const started = Date.now();
  const profile = await requireProfile(request.headers);
  const owner = request.headers.get("x-model-user");
  if (owner && owner !== profile.userId) throw new RuleError("UNAUTHENTICATED", "Your account changed. Reload the page.");
  await limitRate(`chat:${profile.userId}`, 20, 60);
  const input = await readBody(request, chatInput);
  const messages = await restoreMessages(profile.userId, input.chatId, input.offset, input.messages as ChatMessage[]);
  const latest = messages.at(-1)!;
  if (latest.role !== "user") throw new RuleError("INVALID_INPUT", "The last message must come from the user.");

  const userText = textOf(latest);
  const lastReply = messages.at(-2);
  const confirmationId = isApproval(userText) ? confirmationShownIn(lastReply) : undefined;
  const [orders, memory] = await Promise.all([
    confirmationId ? new Map() : sessionOrders(profile.userId, messages),
    !confirmationId && owner === profile.userId && !request.headers.has("authorization")
      ? chatMemory(profile.userId, userText) : undefined,
  ]);
  const answer = memory?.reply ?? recallOrder(userText, orders);
  if (answer) {
    const stream = createUIMessageStream({
      execute: ({ writer }) => {
        writer.write({ type: "start" });
        writeText(writer, answer);
        writer.write({ type: "message-metadata", messageMetadata: { models: [], steps: 0, latencyMs: Date.now() - started } });
      },
    });
    return createUIMessageStreamResponse({ stream });
  }
  const agent = confirmationId ? undefined : await selectHarness(request.headers, profile.userId);
  const selection = confirmationId || agent ? undefined : await chatModels(request.headers, profile.userId);
  const hinglish = isHinglish(userText);
  const userTexts = messages.filter((message) => message.role === "user").map(textOf);
  const mentioned = [...new Set(userTexts.flatMap(allergensMentioned))];
  const token = await issueToken(profile.userId, CHAT_TOKEN_MINUTES, mentioned);
  const mcp = await createMCPClient({
    transport: {
      type: "http",
      url: new URL("/mcp", request.url).href,
      headers: { Authorization: `Bearer ${token}` },
      fetch: (url, init) => handleMcp(new Request(url, init)),
    },
  });
  const { place_order, ...agentTools } = await mcp.tools();
  const search = agentTools.search_restaurants!;
  agentTools.search_restaurants = {
    ...search,
    execute: async (input: any, options) => {
      const result = (await search.execute!(input, options)) as StructuredResult;
      const orderable = result.structuredContent?.restaurants?.some((restaurant: any) => restaurant.can_order);
      if (orderable || !cuisineWasGuessed(input.cuisine, userTexts)) return result as any;
      const { cuisine, ...withoutGuess } = input;
      return search.execute!(withoutGuess, options);
    },
  };

  const stream = createUIMessageStream({
    onError: () => "Something went wrong. Your cart is safe, so please try again.",
    onEnd: () => mcp.close(),
    execute: async ({ writer }) => {
      const runTool = async (toolName: string, input: Record<string, unknown>) => {
        const toolCallId = randomUUID();
        writer.write({ type: "tool-input-available", toolCallId, toolName, input, dynamic: true });
        const tool = toolName === "place_order" ? place_order : agentTools[toolName];
        const output = (await tool!.execute!(input, { toolCallId, messages: [], context: {} })) as StructuredResult;
        writer.write({ type: "tool-output-available", toolCallId, output, dynamic: true });
        return output.structuredContent ?? {};
      };

      writer.write({ type: "start" });
      if (confirmationId) {
        const result = await runTool("place_order", { confirmation_id: confirmationId });
        writeText(writer, placedText(result, hinglish));
        writer.write({ type: "message-metadata", messageMetadata: { models: [], steps: 0, latencyMs: Date.now() - started } });
        return;
      }

      const cart = await viewCart(profile);
      if (agent) {
        let turn;
        try {
          turn = await agent.plan(harnessPrompt(profile, cart, messages, orders, memory?.preferences), request.signal);
        } catch (error) {
          if (!request.signal.aborted) writeText(writer, error instanceof RuleError ? error.message : "The agent could not respond. Reconnect or try again.");
          return;
        }
        request.signal.throwIfAborted();
        writeText(writer, await runHarnessTurn(turn, runTool, hinglish));
        writer.write({ type: "message-metadata", messageMetadata: {
          models: [agent.label], steps: 1, latencyMs: Date.now() - started,
        } });
        return;
      }
      const { model, used, usedShared } = modelChain(selection?.models);
      const usuals = await usualDishes(profile.userId);
      const result = streamText({
        model,
        providerOptions: { openai: { store: false, reasoningEffort: "minimal", strictJsonSchema: false } },
        maxRetries: 0,
        abortSignal: request.signal,
        timeout: MODEL_TIMEOUT,
        instructions: instructions(profile, cart, usuals, hinglish, memory?.preferences),
        messages: conversation(messages, orders).map(({ role, text }) => ({ role, content: text })),
        tools: agentTools,
        stopWhen: [
          isStepCount(MAX_STEPS),
          ({ steps }) => {
            const results = steps.at(-1)?.toolResults ?? [];
            const changesCart = results.some(({ toolName }) => endsTurn.has(toolName));
            return changesCart && results.every(({ output }) => !(output as StructuredResult).isError);
          },
        ],
        onError: () => {},
      });

      let failed = false;
      let spoke = false;
      let cartChanged = false;
      let preview: Record<string, any> | undefined;
      const toolNames = new Map<string, string>();
      for await (const chunk of toUIMessageStream({ stream: result.stream, sendStart: false, sendFinish: false, sendReasoning: false })) {
        if (chunk.type === "error") {
          failed = true;
          continue;
        }
        if (chunk.type === "tool-input-available") toolNames.set(chunk.toolCallId, chunk.toolName);
        if (chunk.type === "text-delta") spoke = true;
        if (chunk.type === "tool-output-available") {
          const output = chunk.output as StructuredResult;
          const toolName = toolNames.get(chunk.toolCallId);
          if (toolName === "add_to_cart" && !output.isError) cartChanged = output.structuredContent!.items.length > 0;
          if (toolName === "preview_order" && !output.isError) preview = output.structuredContent;
        }
        writer.write(chunk);
      }

      if (cartChanged) {
        const checked = await runTool("preview_order", {});
        preview = checked.error ? undefined : checked;
      }
      if (preview) {
        writeText(writer, previewText(preview as Parameters<typeof previewText>[0], hinglish));
      } else if (failed) {
        const keywords = keywordSearch(userText);
        const found = keywords && (await runTool("search_restaurants", keywords));
        writeText(writer, degradedText(found));
      } else if (!spoke) {
        writeText(writer, "I could not finish that. Could you say it another way?");
      }
      const usage = failed ? undefined : await result.usage;
      writer.write({
        type: "message-metadata",
        messageMetadata: {
          models: [...new Set(used)],
          keyFallback: selection?.personal && usedShared(),
          steps: used.length,
          inputTokens: usage?.inputTokens,
          outputTokens: usage?.outputTokens,
          latencyMs: Date.now() - started,
          degraded: failed,
        },
      });
    },
  });
  return createUIMessageStreamResponse({ stream });
});

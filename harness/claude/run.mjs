import { query } from "@anthropic-ai/claude-agent-sdk";

export async function run({ prompt, model, key }) {
  const stream = query({ prompt, options: {
    model, tools: [], strictMcpConfig: true, settingSources: [], permissionMode: "dontAsk",
    persistSession: false, maxTurns: 1, systemPrompt: "You are Twiggy's food assistant. Return the requested JSON only.",
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ANTHROPIC_API_KEY: key, CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1" },
  } });
  try {
    for await (const event of stream) {
      if (event.type === "result" && event.subtype === "success" && !event.is_error) return event.result;
    }
    throw Error("Claude Code failed");
  } finally { stream.close(); }
}

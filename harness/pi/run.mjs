import { Agent } from "@earendil-works/pi-agent-core";
import { createModels } from "@earendil-works/pi-ai";
import { googleProvider } from "@earendil-works/pi-ai/providers/google";

export async function run({ prompt, model, key }) {
  const models = createModels();
  models.setProvider(googleProvider());
  const selected = models.getModel("google", model);
  if (!selected) throw Error("unknown model");
  const agent = new Agent({
    initialState: { model: selected, tools: [], systemPrompt: "You are Twiggy's food assistant. Respond with only the requested JSON." },
    streamFn: models.streamSimple.bind(models),
    getApiKey: () => key,
  });
  await agent.prompt(prompt);
  const last = agent.state.messages.at(-1);
  if (last?.role !== "assistant" || last.stopReason === "error") throw Error("Pi failed");
  return last.content.filter(p => p.type === "text").map(p => p.text).join("");
}

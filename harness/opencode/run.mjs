import { createOpencode } from "@opencode-ai/sdk";

export async function run({ prompt, model, key }) {
  process.env.PATH = process.cwd() + "/node_modules/opencode-linux-x64-baseline/bin:" + process.env.PATH;
  process.env.GOOGLE_GENERATIVE_AI_API_KEY = key;
  process.env.OPENCODE_DISABLE_MODELS_FETCH = "1";
  process.env.OPENCODE_DISABLE_AUTOUPDATE = "1";
  const { client, server } = await createOpencode({ timeout: 15000, config: {
    enabled_providers: ["google"], permission: { "*": "deny" },
    agent: { twiggy: { mode: "primary", permission: { "*": "deny" }, prompt: "Return only the requested food action JSON." } },
  } });
  try {
    const { data: session } = await client.session.create({ body: { title: "Twiggy" } });
    const { data } = await client.session.prompt({ path: { id: session.id }, body: {
      model: { providerID: "google", modelID: model }, agent: "twiggy", parts: [{ type: "text", text: prompt }],
    } });
    if (data?.info?.error || !data?.parts) throw Error("OpenCode failed");
    return data.parts.filter(p => p.type === "text").map(p => p.text).join("");
  } finally { server.close(); }
}

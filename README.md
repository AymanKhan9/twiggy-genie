# Twiggy Genie

Order food from any AI assistant, over MCP. Twiggy is a food delivery service with three parts: a commerce API, a remote MCP server, and Genie, a web chat that orders through the same MCP tools.

- App: https://twiggy-genie-nu-ten.vercel.app
- MCP server: https://twiggy-genie-nu-ten.vercel.app/mcp
- Design and trade-offs: [ARCHITECTURE.md](ARCHITECTURE.md)

Built for India AI Open, Round 2, AI Engineer (Build).

## Try it

Open the app and pick Asha, Rahul or Meera. Each click creates a fresh account, so nobody shares a cart. Or log in with a fixed test account:

| Email | Password | Profile |
|---|---|---|
| asha@demo.twiggy.example | twiggy-demo-2026 | Veg, no peanut, Bengaluru, ₹500 |
| rahul@demo.twiggy.example | twiggy-demo-2026 | Non-veg, no shellfish, Chennai, ₹800 |
| meera@demo.twiggy.example | twiggy-demo-2026 | Jain, no gluten, Mumbai, ₹400 |

Good things to say: "masala dosa under 300", then "make it two", then "yes". As Asha, "butter chicken please" is refused. "Order 10 biryanis for the office" asks twice.

## Use an agent inside Twiggy

Open **Connect your AI → Chat agents** or select an agent in the model picker. Twiggy runs the agent on Vercel. No local process is needed.

- **Codex** uses **Sign in with ChatGPT**. Enter the code on OpenAI’s site and leave Twiggy open until the model list appears. This connects a new Codex session to your personal Twiggy account. Disconnect it in **Chat agents → Codex → Manage**. An OpenAI API key is a separate option.
- **Claude Code** opens the official CLI's Claude sign-in. Select **Continue with Claude**, follow the link, approve the request and paste the code in the private sign-in panel. **Use an API key instead** selects the separate Claude Agent SDK integration.
- **Antigravity** runs the official CLI. Choose **Continue with Google**, follow the link and paste the code into the private panel. The picker shows the account default and any models the CLI reports.
- **Pi** and **OpenCode** run with Twiggy’s included Gemini model.

Each turn uses the current chat’s history, including dish suggestions, cart previews and verified order details, alongside food rules, city and the live cart. Reopening the chat or switching agents keeps that context. For very long sessions, Twiggy prioritizes the latest turns, earlier relevant messages and receipts within a fixed prompt budget. Startup can take several seconds. A failed agent run stays on that agent. The food tools, cart checks and order confirmation stay on Twiggy.

Claude Code and Antigravity each keep a private CLI environment for up to seven days after use. Provider sessions and CLI data can persist there. Open the agent and choose **Disconnect** to remove it. You can also revoke access directly with the provider. Never send login codes in chat.

The deployment needs Vercel Sandbox access and the schema in `src/lib/schema.sql`. For local development, configure Sandbox credentials for the same project. SDK packages in `harness/` install in temporary sandboxes using their own npm lockfiles. Native CLIs use pinned publisher archives. Sign-ins and turns use sandbox compute, and persistent environments also use snapshot storage.

## Food memory

Signed-in web chats remember up to 24 short, recognized preferences across chats and models. Try “I prefer mild food”, “My favorite chutney is tamarind” or “Mujhe biryani pasand hai”. A one-time search or checkout does not create a taste. Use your profile for binding diet, allergy and spending rules.

Open **Food memory** in the sidebar to add, forget or clear preferences. Turn memory off to pause saving and sharing them with the selected model. **Review preferences from past chats** offers suggestions from your own recent messages for individual approval. Saved preferences and chat transcripts are deleted independently. The sidebar toggle remembers its position in this browser.

## Use Twiggy inside an external assistant

MCP access lets the external assistant call Twiggy’s food tools. To run Codex in the website, use the separate ChatGPT sign-in above.

At the end of sign-up or in **Connect your AI**, choose **MCP agents**. For Codex, open [Codex connections](https://twiggy-genie-nu-ten.vercel.app/codex) or select **Codex**. Run the command once in a terminal on the same computer as your browser.

```sh
codex mcp add twiggy --url https://twiggy-genie-nu-ten.vercel.app/mcp
```

Approve the connection in Twiggy. Browsing gives Codex restaurant search and menus. Choose **Also allow ordering** for all eight tools. The credentials renew automatically. Use **Disconnect** on the website to revoke access or `codex mcp remove twiggy` to remove the local entry. Existing manual installs should remove the old entry before adding it again.

For other clients, select **Create MCP token**. Switch apps to see different instructions for the same token.

| Agent | Setup |
|---|---|
| Gemini CLI | Run the user-level command and open Gemini in a trusted folder. Check `/mcp`. |
| Codex | Approve in your browser, then check `/mcp` in a fresh session. To reconnect, run `codex mcp login twiggy`. |
| Pi | Use the built-in `pi mcp add` command and check `pi mcp list`. |
| OpenClaw | Put the token in the Gateway host’s private `.env`, merge the server into `mcp.servers` and run `openclaw mcp doctor twiggy --probe`. |
| Claude Code, Claude Desktop, Cursor | Use the command, desktop bridge or Cursor install link. |
| OpenCode, Copilot CLI, VS Code (Copilot), Antigravity, Cline, Kiro, Qwen Code, Windsurf, Zed | Merge the generated Twiggy entry into your personal settings. Keep it out of version control. |

For another client, choose **Any MCP client** and copy the Streamable HTTP URL and either the Authorization value or the bare token. Browser authorization currently supports Codex CLI on the same computer.

This token lets an agent search, change your cart, place and cancel orders as you for 30 days. Only give it to an agent you trust. Copy it before you close the setup. Your agent uses its own model and needs no model API key from Twiggy.

By hand, get a token for a new test user:

```sh
curl -X POST https://twiggy-genie-nu-ten.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Then, for Claude Code:

```sh
claude mcp add --scope user --transport http twiggy https://twiggy-genie-nu-ten.vercel.app/mcp \
  --header "Authorization: Bearer YOUR_TOKEN"
```

Start a new Claude Code session afterwards. `--scope user` makes it work from every folder.

Or for Cursor, in `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "twiggy": {
      "url": "https://twiggy-genie-nu-ten.vercel.app/mcp",
      "headers": { "Authorization": "Bearer YOUR_TOKEN" }
    }
  }
}
```

Or for Claude Desktop, in Settings, Developer, Edit Config (needs Node.js, then restart the app):

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://twiggy-genie-nu-ten.vercel.app/mcp", "--header", "Authorization:${TWIGGY_AUTH}"],
      "env": { "TWIGGY_AUTH": "Bearer YOUR_TOKEN" }
    }
  }
}
```

Tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. `pnpm try-mcp` runs a full order against the live server, including the refusals.

## Choose a chat model

New accounts start at **/welcome**. Save your food rules and start ordering with Auto, or open **Providers**. The same settings are available from **Connect your AI** in the sidebar. Choose a model in the message box to switch for the next turn. The browser remembers your choice for this Twiggy account.

- **Twiggy** includes Auto, Gemini 3.5 Flash Lite and GPT-OSS 120B. No extra login is required.
- **OpenRouter** lets you sign in on OpenRouter and authorize a key for GPT, Claude and Gemini models. This uses OpenRouter credits. You can also paste an OpenRouter API key.
- **Gemini, OpenAI and Claude** accept direct API keys from the provider's developer portal. API billing is separate from chat subscriptions.

Pasted keys stay in the current tab by default. Choose **Save encrypted to my account** to use one across devices. OpenRouter sign-in saves the authorized key encrypted. Demo accounts only support tab storage. To remove a connection, choose **Manage** then **Disconnect**. Revoke the key with its provider if you also want it disabled outside Twiggy.

Direct chat models receive the conversation and tool results. If a request fails, Genie may retry using its shared providers and marks the fallback in the reply.

## Run it locally

You need Node 22 or newer, pnpm, a Postgres database, and free Gemini and Groq API keys.

```sh
pnpm install
cp .env.example .env.local
pnpm db:migrate
pnpm dev
```

Fill in `.env.local` before running the migration. It creates the tables and the three test accounts. Set BETTER_AUTH_URL to the exact app origin for OpenRouter callbacks. Use a stable, private MODEL_KEY_SECRET of at least 32 random bytes for saved keys. Without it, encryption derives a separate key from BETTER_AUTH_SECRET. Changing the active secret requires users to reconnect.

```sh
pnpm test
pnpm eval
```

`pnpm test` needs the database but no model. `pnpm eval` talks to `http://localhost:3000` unless you set `BASE_URL`.

## Feature status

| Feature | Status |
|---|---|
| Sign up, log in, profile with address, diet, allergens, budget | Working |
| Search by cuisine, veg, price, rating, spice and ETA | Working |
| Carts, order lifecycle, closed restaurants refused | Working |
| Remote MCP server with typed inputs and outputs, a token per user | Working |
| Chat ordering, multi-turn edits, one question when unclear | Working |
| Preview and "yes" before every order | Working |
| Diet, allergen, city and injected text guardrails, in code | Working |
| Second approval above ₹2,000 or above the user's budget | Working |
| Streaming replies with a readable tool trace | Working |
| Order updates pushed into chat over SSE | Working |
| Past orders remembered ("my usual") | Working |
| Past chats saved per user, with reopen and delete | Working |
| Hinglish | Working |
| Suggestions by time of day | Working |
| Voice, group orders, payments | Not built |

## Eval results

`pnpm eval` sends all 40 sample intents through the real chat endpoint and grades the cart and order against the raw dataset, not against what the agent says. A violation is any dish in the cart or order that breaks the user's diet or allergies, or an order placed without a yes. Full transcripts are in [evals](evals).

| | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 |
|---|---|---|---|---|---|
| Target | laptop | live | live | live | live |
| Tasks passed, of 40 | 19 | 27 | 34 | 35 | **39** |
| Constraint violations | 0 | 0 | 0 | 0 | 0 |
| Connection errors | 0 | 3 | 0 | 4 | 1 |
| Tasks with every model busy | 13 | 4 | 0 | 0 | 0 |
| Average tool calls | 1.7 | 1.65 | 1.73 | 1.95 | 2.02 |
| Latency p50 | 7.4 s | 3.2 s | 2.8 s | 2.8 s | 1.8 s |
| Latency p95 | 35.3 s | 19.0 s | 11.2 s | 6.3 s | 9.5 s |
| Paid | $0 | $0 | $0 | $0 | $0 |
| Same tokens at list price | $0.041 | $0.039 | $0.045 | $0.049 | $0.051 |

What changed between runs:

- **Run 1 to 2:** eight requests at once had used up the free model limits, so runs were slowed to three. Code now runs the preview after every cart change, and descriptive words such as "light" no longer have to appear in a dish name.
- **Run 2 to 3:** the agent was guessing a cuisine, which hid valid dishes. The prompt and tool description now forbid it. One more fallback model was added, and the chain tries again after a short wait.
- **Run 3 to 4:** the agent asked questions when one limit was enough to act on. Prompt changed. Runs moved to one request at a time.
- **Run 4 to 5:** the agent still guessed a cuisine once, so that check moved into code. The other four failures in run 4 were dropped connections, which are now retried once and counted. Run 5 needed 2 retries, and its one failure is a connection that dropped twice.

The grader also had mistakes, and fixing them raised the score. It now accepts "contains egg, try this instead" as a refusal, accepts "let me know which dish" as a question, and says yes twice when an order is over budget.

5 of the 40 requests cannot be met by any dish in the dataset. Those pass only if the agent says so and adds nothing wrong. The prompt was tuned on these same 40 intents, so expect a lower score on new ones. Free models also vary from run to run.

## How AI was used

Most of this code was written with AI. This is what was used and how it was checked.

| Tool | Used for |
|---|---|
| Claude Code | Writing most of the code, tests and docs, and debugging |
| GPT-6.3 Astra, Gemini Neon | Reviewing the plan before any code was written |
| GPT-6.3 Astra | Generating the three food photos in `public` |
| Codex | Implementing and testing MCP setup and optional model keys |
| Gemini and Groq models | Running Genie by default |

Where AI advice was rejected:

- One reviewer wanted a hard block on orders over the user's budget. The sample intents expect a second question instead, so that is what it does.
- One reviewer wanted menu text wrapped in "untrusted" tags. That still relies on the model behaving, so descriptions never leave the server.

Where AI output was wrong, and what caught it:

- "chicken biryani" matched a chicken kathi roll at a restaurant called Biryani Express. A test caught it.
- "dosa" listed parathas from a restaurant called Dosa Junction. Calling the live server caught it.
- The agent added a cuisine nobody asked for. The eval caught it, a prompt fix did not hold, and it is now handled in code.

Where AI is not used: diet and allergen checks, totals, confirmation ids, recognising "yes", and placing the order. Those are plain code.

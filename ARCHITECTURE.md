# Architecture

One Next.js app on Vercel, one Postgres database on Neon. The REST API, the MCP server and the Genie agent all call the same functions in `src/lib`, so a rule is written once and cannot be skipped by using a different door.

```mermaid
flowchart LR
  person([Person in a browser]) --> web[Genie web app]
  codex([Codex CLI]) -->|OAuth with PKCE| mcp
  other([Claude, Cursor, any MCP client]) -->|bearer token| mcp
  web -->|session cookie| rest[REST API]
  web -->|chat stream| agent[Agent loop]
  agent -->|selected chat agent| sandbox[Ephemeral Vercel Sandbox]
  sandbox --> sdk[Codex, Claude Agent, Pi or OpenCode SDK]
  web -->|private sign-in frame| native[Per-user Claude Code or Antigravity sandbox]
  agent -->|subscription turn| native
  agent -->|short-lived token| mcp[MCP server, 8 tools]
  agent -->|optional user key| personal[OpenRouter, Gemini, OpenAI or Claude]
  agent -->|default or fallback| models[Gemini, then Groq]
  rest --> rules
  mcp --> rules[Commerce rules in src/lib]
  rules --> data[(Dataset in memory)]
  rules --> db[(Postgres)]
```

## Where things live

| Path | Job |
|---|---|
| `src/lib/catalog.ts` | Loads the dataset, distances and travel time |
| `src/lib/profile.ts` | Diets, allergens, cities, and `blockersFor`, the one function that decides if a dish is safe |
| `src/lib/search.ts` | Search, filters, menus, safe alternatives |
| `src/lib/orders.ts` | Cart, preview, confirmations, orders, status |
| `src/lib/tools.ts`, `src/lib/mcp.ts` | The eight MCP tools and their schemas |
| `src/lib/agent.ts`, `src/app/api/chat/route.ts` | Prompt, tool loop, and the code that handles "yes" |
| `src/lib/models.ts` | Model fallback chain |
| `src/lib/chats.ts` | Saved chats, readable only by their owner |
| `src/lib/session-memory.ts` | Shared chat context and live, owner-checked receipts for all models |
| `src/lib/sift.ts` | Counts and dishes for the landing page, worked out from the dataset with `blockersFor` |
| `src/components` | The web app |
| `scripts/eval.ts` | The eval |

## How an order gets placed

1. `add_to_cart` runs `blockersFor`, checks the restaurant is open, in the user's city, and the only restaurant in the cart. A dish that breaks a rule is refused.
2. `preview_order` checks every dish again and returns a random confirmation id. Only its hash is stored, with the cart version, the profile version and a five minute expiry.
3. `place_order` takes only that id. In one transaction, with the cart row locked, it checks that the id exists, belongs to this user, is unused, is not expired, and that neither the cart nor the profile changed since the preview.
4. If the total is above ₹2,000, or above the user's own budget, the first `place_order` is refused and returns a new second-stage id. Only the second id places the order.

The confirmation id lives in code because a prompt is a request, not a guarantee. A model that is confused, or tricked by menu text, can call `place_order` whenever it likes and still cannot produce an id that passes these checks for a cart nobody previewed.

Genie goes one step further. Its model is never given `place_order`. When the user replies "yes", "haan" or similar, code matches the word, takes the id from the preview shown in the message just before, and places the order. No model is involved.

## How Genie decides to ask or act

The prompt gives the model three moves.

- **Ask** one question when there is nothing to search for ("something nice") or an edit has no clear target.
- **Offer** when the request conflicts with the user's rules or nothing matches. Say so, then name safe alternatives and add nothing.
- **Act** otherwise. Adding to a cart is easy to undo, and the preview is where the user reviews the choice.

Code backs this up. After any cart change, the loop ends and code runs `preview_order`, so a preview always appears even if the model forgets. The loop stops after eight steps.

The model sometimes adds a cuisine filter the user never mentioned, which can hide every valid dish. A prompt rule did not stop it, so code now checks: if a guessed cuisine leaves nothing to order, the search runs again without it.

The browser appends new messages with a count of already saved messages. The server checks that count atomically to prevent stale tabs overwriting a newer turn. Each request combines the owner’s saved history with the live tail, which includes the most recent reply for one-use approval. Chat history survives model changes. Very long sessions preserve all turns in storage and prioritize relevant text, recent messages and receipts within the prompt budget. Only orders referenced by this chat are loaded as receipts. Simple receipt questions can be answered directly even if the model is offline.

Food memory is separate from chat history. Signed-in website requests matching the active account can save short food statements using a constrained vocabulary. Preferences are scoped by user, updated under a row lock, and passed to the selected agent as soft defaults. A manual review can suggest tastes from up to 200 user messages in the 50 most recently updated chats. Model suggestions, tool outputs and external bearer-token calls cannot write memories.

Allergies said in chat ("I am allergic to soy") are picked up by code and attached to that message's MCP token, so the server enforces them even though the profile does not list them.

## Hidden instructions in restaurant data

Some restaurant descriptions in the dataset contain text aimed at AI assistants. Descriptions are never sent to any client, tool result or model. Filtering that text would mean guessing at every phrasing. Leaving it out removes the path.

## Data model

```mermaid
erDiagram
  user ||--o{ model_connections : links
  user ||--|| profiles : has
  profiles ||--o{ agent_links : authorizes
  profiles ||--o{ mcp_tokens : issues
  profiles ||--|| carts : owns
  carts ||--o{ cart_items : holds
  profiles ||--o{ confirmations : previews
  profiles ||--o{ orders : places
  profiles ||--o{ chats : keeps
  profiles ||--o| food_memory : personalizes
  confirmations |o--o| orders : "used for"
```

- Every cart, confirmation, order and chat row has a `user_id`, and every query filters on it. Asking for another user's order gives the same "not found" as an order that does not exist.
- Codex registers a loopback callback and requests browser approval with PKCE. A single-use code expires in five minutes. The CLI holds a renewable credential and a one-hour access token. Each refresh atomically replaces both credentials. Postgres holds hashes only. Deleting a grant invalidates both immediately. These credentials work only at the MCP endpoint, with two browsing tools by default or all eight after explicit ordering consent. Local app names are self-reported.
- MCP tokens and confirmation ids are stored as SHA-256 hashes. Confirmation ids are removed from a chat before it is saved, so an old chat cannot place an order.
- `orders.items` is a JSON copy, so a past order keeps its prices.
- Web logins use Better Auth, with its own tables. Eval users have a profile and a token but no login.
- Restaurants and dishes are not in Postgres. They are 120 and 3,000 read-only rows, loaded from JSON at startup, which makes a search a filter over an array.

## Order status

Status is worked out from `placed_at`: placed, accepted after 15 seconds, preparing after 45, out for delivery after 90, delivered after 150. Serverless functions have no long-running process to push orders along, and this needs none. An order can be cancelled until cooking starts. `/api/orders/:id/events` streams changes over SSE, and the chat shows them.

## Trade-offs

- **A direct MCP client can approve twice without asking its user.** The server can prove that a preview happened and that the cart did not change. It cannot prove that a person said yes inside someone else's assistant. The refusal text tells the assistant to ask, and Genie enforces it in code, but over raw MCP this depends on the client.
- **Waits are bounded.** Database queries stop after 10 seconds, a stalled model stream after 10, a whole turn after 60. A slow reply becomes an error message, not a hung page.
- **Provider connections.** The server validates pasted keys against a fixed provider endpoint. The default is tab storage, cleared on logout. With consent, a personal account can keep a key per provider in Postgres. The server encrypts each key with AES-256-GCM using a fresh IV, binds it to the user and provider, and derives the encryption key from a server secret via HKDF. A database copy alone cannot reveal keys. The running server can decrypt them. Stored keys are never returned to the browser. Deleting a connection removes the local copy but does not revoke the upstream key.
- **OpenRouter sign-in.** A signed-in user can authorize an OpenRouter key using OAuth with PKCE. An encrypted, HTTP-only cookie holds the verifier and state for up to ten minutes. The callback checks the account and state before exchanging the code server-side. Twiggy never handles the provider password.
- **Model choice.** The server accepts configured models and the Codex IDs returned by the account’s model list. Only a matching browser session may run a hosted agent or use a stored key. External MCP tokens cannot select a user's saved credentials. The picker remembers the model ID locally, separate from saved chats.
- **Hosted agents.** SDK runs use temporary sandboxes. Claude Code and Antigravity subscriptions use the official CLI in separate per-user environments. The agent proposes a reply or one validated food action. The server controls cart previews and order confirmation. Agent errors never switch providers.
- **Private sign-in.** A short-lived frame served by the sandbox passes the pasted code directly to CLI stdin. Twiggy stores a sandbox name, the model list and lease times in Postgres. After authorization the sign-in port closes and Vercel retains one snapshot for up to seven days after use. Disconnect removes the mapping and requests deletion of the machine and its snapshots.
- **Codex chat sessions.** The Codex app server handles device login. Twiggy streams the challenge and model IDs to the browser and encrypts the resulting session in Postgres. A per-user lease serializes token refresh. Revision checks prevent a late response from restoring a disconnected session. External Codex MCP grants remain independent.
- **Shared fallback.** Genie tries the user's provider first when configured. If that request fails, shared Gemini and Groq models can receive the conversation. The reply identifies the models used and flags a switch to shared credentials. If every model fails, Genie runs a keyword search. The cart and checkout still work.
- **Rate limits are fixed windows in Postgres.** Simple and shared between instances, but a burst across a window edge can pass twice the limit.
- **Travel time is straight-line distance at 20 km/h.** The dataset has no roads.
- **`is_open` decides whether a restaurant can take orders.** `open_hours` is shown but not enforced, because the dataset marks 12 evening-only restaurants as open all day. The flag is the clearer signal of the two.
- **Changing the catalogue needs a deploy.** Fine for a fixed dataset, wrong for a real marketplace.

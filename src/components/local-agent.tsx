"use client";

import { useState, type FormEvent } from "react";
import { z } from "zod";
import { auto, type Choice } from "@/lib/model-key";
import type { Accounts } from "./model-key";

const address = "http://127.0.0.1:43821";
const keyName = (userId: string) => "twiggy-bridge:" + userId;
const agent = z.object({
  id: z.string().regex(/^[\w-]+:[\w./:+-]{0,100}$/),
  name: z.string().max(30).regex(/^[\w -]+$/),
  model: z.string().max(100).regex(/^[\w./:+-]*$/),
  confirm: z.boolean(),
});
export type LocalChoice = Omit<Choice, "provider"> & { provider: "local"; confirm: boolean };
export type Selection = Choice | LocalChoice;
export const manual: LocalChoice = { id: "manual", name: "Copy and paste", provider: "local", model: "", confirm: false };
export const disconnected: LocalChoice = { id: "offline", name: "Agent disconnected", provider: "local", model: "", confirm: false };
class Disconnected extends Error {}
export const unpair = (userId: string) => sessionStorage.removeItem(keyName(userId));

async function bridge(key: string, path: string, body: object, signal: AbortSignal) {
  if (!/^[\w-]{32}$/.test(key)) throw Error("Enter the private code printed by the local companion.");
  const res = await fetch(address + path, {
    method: "POST", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal,
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify(body),
  }).catch(() => { throw new Disconnected("Start the companion, then reconnect in Local agents. Allow local network access in Chrome or Edge."); });
  if (res.status === 409) throw Error("The local agent is busy. Wait for it to finish.");
  if (res.status === 403) throw new Disconnected("The pairing code changed. Reconnect in Local agents.");
  if (!res.ok) {
    const { reason } = await res.json().catch(() => ({}));
    if (reason === "login") throw Error("The agent’s login expired. Sign in again in its CLI.");
    if (reason === "upgrade") throw Error("The provider no longer supports this client. Update it or choose another agent.");
    if (reason === "quota") throw Error("The provider’s usage limit was reached. Try another model.");
    if (reason === "Request declined") throw Error("The request was declined in the terminal.");
    throw Error("The agent did not finish. Check its terminal, sign-in and model access.");
  }
  return res.json();
}

export async function localChoices(userId: string, code?: string): Promise<LocalChoice[]> {
  const key = code ?? sessionStorage.getItem(keyName(userId));
  if (!key) return [];
  const data = await bridge(key, "/models", {}, AbortSignal.timeout(12000));
  const models = z.array(agent).min(1).max(500).parse(data.models);
  if (code) sessionStorage.setItem(keyName(userId), key);
  return models.map(item => ({
    provider: "local", id: item.id, model: item.model, confirm: item.confirm,
    name: item.name + (item.model ? " / " + item.model : " / default"),
  }));
}

export type Handoff = { prompt: string; finish: (answer: string) => void };
const failure = (message: string) => Response.json({ error: { message } }, { status: 400 });

export function localFetch(userId: string, show: (handoff?: Handoff) => void, onDisconnect?: () => void): typeof fetch {
  return async (url, init) => {
    const headers = new Headers(init?.headers);
    const id = headers.get("x-local-agent");
    if (!id) return fetch(url, init);
    const label = headers.get("x-local-label");
    headers.delete("x-local-agent");
    headers.delete("x-local-label");
    const body = JSON.parse(String(init?.body));
    const start = Date.now();
    const request = (action?: unknown) => fetch(url, {
      ...init, headers, body: JSON.stringify({ ...body, local: { label, action, latency: Date.now() - start } }),
    });
    const response = await request();
    // An explicit checkout confirmation goes directly to the normal server-side flow.
    if (!response.ok || !response.headers.get("content-type")?.includes("application/json")) return response;
    const { prompt } = await response.json();
    const signal = init?.signal ?? new AbortController().signal;
    signal.throwIfAborted();
    let raw: string;
    if (id === manual.id) {
      raw = await new Promise<string>(resolve => {
        const cancel = () => { show(); resolve(""); };
        signal.addEventListener("abort", cancel, { once: true });
        show({ prompt, finish(value) { signal.removeEventListener("abort", cancel); show(); resolve(value); } });
      });
      if (!raw) return failure("Agent handoff cancelled.");
    } else {
      try {
        const key = sessionStorage.getItem(keyName(userId));
        if (!key) return failure("Reconnect your agent under Local agents.");
        const result = await bridge(key, "/generate", { prompt, id }, signal);
        raw = result.text;
      } catch (e) {
        signal.throwIfAborted();
        if (e instanceof Disconnected) { unpair(userId); onDisconnect?.(); }
        return failure((e as Error).message);
      }
    }
    signal.throwIfAborted();
    let action: unknown;
    try { action = JSON.parse(raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")); }
    catch { return failure("The agent returned an unreadable reply. Try a different model."); }
    return request(action);
  };
}

export function HandoffForm({ handoff }: { handoff: Handoff }) {
  const [answer, setAnswer] = useState("");
  const [copied, setCopied] = useState(false);
  return <form className="fields" onSubmit={e => { e.preventDefault(); handoff.finish(answer); }}>
    <p>Copy this request into your agent, then paste its JSON reply here. Review it before continuing. A cart change can take effect.</p>
    <textarea aria-label="Request to copy" readOnly value={handoff.prompt} rows={5} />
    <button type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(handoff.prompt); setCopied(true); } catch { setCopied(false); }
    }}>{copied ? "Copied" : "Copy request"}</button>
    <label>Agent response<textarea required maxLength={12000} value={answer} onChange={e => setAnswer(e.target.value)} rows={5} /></label>
    <button className="primary">Use response</button>
  </form>;
}

export function LocalAgents({ accounts }: { accounts: Accounts }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pair = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const list = await localChoices(accounts.userId, code.trim());
      accounts.setAgents(list);
      accounts.select(list[0]!);
      setCode("");
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="agent-steps local-agents">
    <h3>Use your agent in Twiggy chat</h3>
    <p>The agent runs on this computer using its own login. It receives recent messages, food rules, city and cart items. Provider charges may apply.</p>
    {accounts.agents.length ? <>
      <strong role="status">Paired in this tab</strong>
      <label>Agent and model
        <select value={accounts.choice.id} onChange={e => {
          const next = accounts.agents.find(a => a.id === e.target.value);
          if (next) accounts.select(next);
        }}>
          <option disabled value={accounts.choice.provider !== "local" || accounts.choice.id === manual.id ? accounts.choice.id : ""}>Choose a local model</option>
          {accounts.agents.map(a => <option value={a.id} key={a.id}>{a.name}{a.confirm ? " · terminal approval" : ""}</option>)}
        </select>
      </label>
      <p>Switch in the message box. Keep the terminal open. Some agents ask for approval there before each request.</p>
      <button type="button" onClick={() => {
        unpair(accounts.userId);
        accounts.setAgents([]);
        if (accounts.choice.provider === "local") accounts.select(auto);
      }}>Disconnect this tab</button>
    </> : <>
      <p>1. <a download="twiggy-bridge.mjs" href="/twiggy-bridge.mjs">Download the companion</a> on a computer with Node.js 22+ and a signed-in CLI. Use Chrome or Edge and allow local network access.</p>
      <p>2. In the download folder, run this command and keep it open.</p>
      <pre>node twiggy-bridge.mjs{typeof location !== "undefined" && ["localhost", "127.0.0.1"].includes(location.hostname) ? " " + location.origin : ""}</pre>
      <form className="fields" onSubmit={pair}>
        <label>3. Private pairing code
          <input required type="password" value={code} autoComplete="off" spellCheck={false} onChange={e => setCode(e.target.value)} />
        </label>
        {error && <p className="problem" role="alert">{error}</p>}
        <button className="primary" disabled={!accounts.ready || busy}>{busy ? "Pairing…" : "Pair this tab"}</button>
      </form>
    </>}
    <details><summary>Supported clients and permissions</summary>
      <p>Codex, Claude Code, Pi, Gemini CLI and OpenCode use restricted tool settings. Availability depends on your installed version, login and plan.</p>
      <p>Antigravity, OpenClaw, Copilot CLI, Cursor, Kiro, Qwen Code and Cline require explicit opt-in on your computer. These clients may use their own tools, including files and commands. Only enable a client you have configured for safe use.</p>
      <p>For example, to enable Antigravity on macOS or Linux, run the following and review each prompt in your terminal.</p>
      <pre>TWIGGY_TRUSTED_CLIS=agy node twiggy-bridge.mjs</pre>
    </details>
    <details><summary>Using an editor or another agent?</summary>
      <p>For Claude Desktop, VS Code, Windsurf, Zed or any agent without a supported CLI, transfer each request and response manually. MCP agents lets you order inside those apps.</p>
      <button type="button" onClick={() => accounts.select(manual)}>{accounts.choice.id === manual.id ? "Copy and paste selected" : "Use copy and paste"}</button>
    </details>
  </section>;
}

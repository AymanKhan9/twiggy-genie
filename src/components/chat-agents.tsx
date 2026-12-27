"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon, PlugsConnectedIcon } from "@phosphor-icons/react/ssr";
import { harnessChoices, type Choice } from "@/lib/model-key";
import type { Accounts } from "./model-key";

function CodexLogin({ accounts }: { accounts: Accounts }) {
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<{ code: string; url: string }>();
  const [error, setError] = useState("");
  const linked = accounts.codex.length > 0;
  useEffect(() => () => active.current?.abort(), []);

  async function connect() {
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/codex-session", {
        method: linked ? "DELETE" : "POST", signal: controller.signal,
        headers: { "x-model-user": accounts.userId }, redirect: "error",
      });
      if (!res.ok) throw Error((await res.json()).error.message);
      if (linked) return accounts.updateCodex([]);
      const reader = res.body!.pipeThrough(new TextDecoderStream()).getReader();
      let pending = "";
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) throw Error("Sign-in ended. Please try again.");
        pending += chunk.value;
        const lines = pending.split("\n");
        pending = lines.pop()!;
        for (const line of lines) {
          const event = JSON.parse(line);
          if (event.error) throw Error(event.error);
          if (event.code) setChallenge(event);
          if (event.models) return accounts.updateCodex(event.models);
        }
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not connect.");
    } finally {
      setBusy(false);
      setChallenge(undefined);
      active.current = null;
    }
  }

  return <div className="provider-form">
    {linked ? <>
      <p>ChatGPT connected for Codex. Choose a model below or switch in chat. Disconnecting removes the saved session from Twiggy.</p>
      <label>Codex model
        <select value={accounts.choice.provider === "chatgpt" ? accounts.choice.model : ""}
          onChange={e => accounts.select(harnessChoices(accounts.codex).find(c => c.provider === "chatgpt" && c.model === e.target.value)!)}>
          <option value="" disabled>Choose a model</option>
          {accounts.codex.map(id => <option key={id} value={id}>{id}</option>)}
        </select>
      </label>
    </> : !accounts.canSave ? <p>Use a personal Twiggy account to sign in with ChatGPT.</p> : <>
      <p>Use your ChatGPT plan for Codex in this chat. Twiggy saves the Codex session encrypted until you disconnect. This is separate from MCP access.</p>
      {challenge && <div className="device-code" role="status">
        <p>Enter this code on OpenAI’s page. Only approve a request you started here. Keep this tab open.</p>
        <strong>{challenge.code}</strong>
        <a className="button primary" href={challenge.url} target="_blank" rel="noreferrer">Continue to OpenAI ↗</a>
        <small>Waiting for approval. If prompted, enable device code login in ChatGPT security settings.</small>
      </div>}
    </>}
    {accounts.canSave && (busy
      ? <><span role="status">{linked ? "Disconnecting…" : !challenge ? "Starting Codex…" : ""}</span>
        {!linked && <button type="button" onClick={() => active.current?.abort()}>Cancel sign-in</button>}</>
      : <button className={linked ? "" : "primary"} type="button" onClick={connect}>{linked ? "Disconnect Codex chat" : "Sign in with ChatGPT"}</button>)}
    {error && <p className="problem" role="alert">{error}</p>}
  </div>;
}

export function ChatAgents({ accounts, initial, addKey }: { accounts: Accounts; initial?: Choice; addKey: (choice: Choice) => void }) {
  const [expanded, setExpanded] = useState(initial?.provider === "chatgpt");
  const options = harnessChoices(accounts.codex);
  const selected = accounts.choice;
  return <section className="accounts" aria-label="Chat agents">
    <p>Run an agent in Twiggy chat. Each request runs in an isolated sandbox with your recent messages, food preferences and cart.</p>
    {accounts.problem && <p role="alert" className="problem">{accounts.problem}</p>}
    {!accounts.ready ? <p>Loading connections…</p> : options.filter(c => c.provider !== "chatgpt" || c === options[0]).map(item => {
      const { provider } = item;
      const chatgpt = provider === "chatgpt";
      const connected = chatgpt ? !!accounts.codex.length : provider === "twiggy" || accounts.account.includes(provider) || accounts.tab.includes(provider);
      const current = chatgpt ? selected.provider === "chatgpt" : selected.id === item.id;
      const detail = chatgpt ? connected ? "ChatGPT connected" : "Use your ChatGPT plan" :
        provider === "twiggy" ? "Gemini · Included" : (provider === "anthropic" ? "Anthropic" : "OpenAI") + (connected ? " · API connected" : " API key required");
      return <div className="provider-row" key={chatgpt ? "chatgpt" : item.id}>
        <div>
          <span className="provider-mark">{current ? <CheckIcon /> : <PlugsConnectedIcon />}</span>
          <span><strong>{chatgpt ? "Codex" : item.name}</strong><small>{detail}</small></span>
          {chatgpt ? <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Hide" : connected ? "Manage" : "Sign in"}</button> :
            <button type="button" disabled={current} onClick={() => connected ? accounts.select(item) : addKey(item)}>{current ? "Selected" : connected ? "Use" : "Add key"}</button>}
        </div>
        {chatgpt && expanded && <CodexLogin accounts={accounts} />}
      </div>;
    })}
  </section>;
}

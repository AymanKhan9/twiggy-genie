"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeftIcon, ArrowUpRightIcon, CaretRightIcon, CheckIcon, CheckCircleIcon, CodeBlockIcon,
  CodeIcon, PiIcon, PlanetIcon, TerminalWindowIcon } from "@phosphor-icons/react/ssr";
import { harnessChoices, type Choice } from "@/lib/model-key";
import type { Accounts } from "./model-key";

const services = {
  codex: { name: "Codex", login: "ChatGPT", icon: TerminalWindowIcon, api: "agent:codex-api" },
  claude: { name: "Claude Code", login: "Claude", icon: CodeIcon, api: "agent:claude" },
  antigravity: { name: "Antigravity", login: "Google", icon: PlanetIcon, api: "" },
};
type Service = keyof typeof services;

function AgentMark({ id }: { id: Service | "pi" | "opencode" }) {
  const Icon = id === "pi" ? PiIcon : id === "opencode" ? CodeBlockIcon : services[id].icon;
  return <span className={"agent-mark " + id}><Icon weight="bold" size={22} aria-hidden /></span>;
}

function AccountDetail({ id, accounts, back, addKey }: {
  id: Service; accounts: Accounts; back: () => void; addKey: (choice: Choice) => void;
}) {
  const { name, login, api } = services[id];
  const active = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<{ code: string; url: string }>();
  const [frame, setFrame] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState(false);
  const options = harnessChoices(accounts.codex, accounts.native);
  const models = options.filter(item => (id === "codex" ? item.provider === "chatgpt" : item.native === id) && item.model);
  const keyOption = options.find(c => c.id === api);
  const path = id === "codex" ? "/api/codex-session" : "/api/native-session";
  const headers = { "x-model-user": accounts.userId, "x-agent": id };
  const linked = models.length > 0;
  useEffect(() => () => active.current?.abort(), []);

  function update(list: string[]) {
    if (id === "codex") accounts.updateCodex(list);
    else accounts.updateNative(id, list);
    if (!list.length) back();
  }

  async function connect() {
    const controller = new AbortController();
    active.current = controller;
    if (id !== "codex" && !linked) controller.signal.addEventListener("abort", () => {
      void fetch(path, { method: "DELETE", headers: { ...headers, "x-cancel": "yes" }, keepalive: true }).catch(() => {});
    }, { once: true });
    setBusy(true);
    setError("");
    try {
      const res = await fetch(path, { method: linked ? "DELETE" : "POST", signal: controller.signal, headers, redirect: "error" });
      if (!res.ok) throw Error((await res.json()).error.message);
      if (linked) return update([]);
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
          if (event.frame) setFrame(event.frame);
          if (event.models) return update(event.models);
        }
      }
    } catch (reason) {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "Could not connect.");
    } finally {
      setBusy(false);
      setChallenge(undefined);
      setFrame("");
      active.current = null;
    }
  }

  return <div className="agent-detail">
    <button className="agent-back" type="button" onClick={back} disabled={busy && linked}><ArrowLeftIcon /> All agents</button>
    <div className="agent-heading"><AgentMark id={id} /><div><h3>{name}</h3>
      <small>{linked ? login + " connected" : "Sign in with " + login}</small></div></div>
    {linked ? <>
      <p className="agent-caption">Choose a model for your next message</p>
      <div className="agent-models">{models.map(item =>
        <button key={item.id} type="button" aria-pressed={accounts.choice.id === item.id} onClick={() => accounts.select(item)}>
          {item.model === "default" ? "Account default" : item.model}
          {accounts.choice.id === item.id && <CheckIcon weight="bold" />}</button>)}</div>
      {confirm ? <div className="agent-actions">
        <button type="button" disabled={busy} onClick={() => setConfirm(false)}>Keep connected</button>
        <button type="button" className="danger" disabled={busy} onClick={connect}>{busy ? "Disconnecting…" : "Confirm disconnect"}</button>
      </div> : <button type="button" className="agent-back danger" onClick={() => setConfirm(true)}>Disconnect {name}</button>}
    </> : !accounts.canSave ? <p>Sign in to a personal Twiggy account to connect your subscription.</p> : busy ? <>
      {frame ? <iframe className="agent-signin" title={name + " private sign-in"} src={frame} referrerPolicy="no-referrer"
        sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox" /> :
        challenge ? <div className="device-code" role="status">
          <p>Use this code on OpenAI’s page and keep this tab open.</p>
          <strong>{challenge.code}</strong>
          <a className="button primary" href={challenge.url} target="_blank" rel="noreferrer">Continue to OpenAI <ArrowUpRightIcon /></a>
          <small>Waiting for approval. Enable device code login in ChatGPT security settings if prompted.</small>
        </div> : <p role="status" className="working">Starting your private {name} session…</p>}
      <button type="button" className="agent-back" onClick={() => active.current?.abort()}>Cancel sign-in</button>
    </> : <>
      {id === "codex" ? <p>Twiggy saves your Codex session encrypted. Your ChatGPT plan determines the available models.</p> :
        <p>Open {login}, approve access, then paste the code into your private {name} session. It stays signed in for up to seven days after use.</p>}
      <button className="primary" type="button" onClick={connect}>{id === "codex" ? "Sign in with ChatGPT" : "Continue with " + login} <ArrowUpRightIcon /></button>
    </>}
    {error && <p className="problem" role="alert">{error}</p>}
    {keyOption && !busy && <button type="button" className="agent-back" onClick={() => addKey(keyOption)}>Use an API key instead <CaretRightIcon /></button>}
  </div>;
}

export function ChatAgents({ accounts, initial, addKey }: { accounts: Accounts; initial?: Choice; addKey: (choice: Choice) => void }) {
  const [detail, setDetail] = useState<Service | undefined>(initial?.native ?? (initial?.provider === "chatgpt" ? "codex" : undefined));
  const options = harnessChoices(accounts.codex, accounts.native);
  const current = accounts.choice;
  if (!accounts.ready) return <p role="status">Loading connections…</p>;
  if (detail) return <AccountDetail id={detail} accounts={accounts} back={() => setDetail(undefined)} addKey={item => {
    if (item.provider !== "twiggy" && item.provider !== "chatgpt" && (accounts.account.includes(item.provider) || accounts.tab.includes(item.provider))) {
      accounts.select(item); setDetail(undefined);
    } else addKey(item);
  }} />;
  return <section className="agent-directory" aria-label="Chat agents">
    {accounts.problem && <p role="alert" className="problem">{accounts.problem}</p>}
    <h3 className="agent-caption">Your subscriptions</h3>
    {(["codex", "claude", "antigravity"] as const).map(id => {
      const { name, login } = services[id];
      const linked = id === "codex" ? !!accounts.codex.length : !!accounts.native[id]?.length;
      const selected = id === "codex" ? current.provider === "chatgpt" : current.native === id;
      return <button type="button" key={id} className="agent-row" aria-label={name + (linked ? " settings" : " sign in")} onClick={() => setDetail(id)}>
        <AgentMark id={id} />
        <span><strong>{name}</strong><small>{selected ? current.model === "default" ? "Account default" : current.model : linked ? login + " connected" : "Sign in with " + login}</small></span>
        {selected ? <span className="agent-in-use"><CheckCircleIcon weight="fill" /> In use</span> :
          <span className="agent-action">{linked ? "Manage" : "Sign in"} <CaretRightIcon /></span>}
      </button>;
    })}
    <h3 className="agent-caption">Included with Twiggy</h3>
    {(["pi", "opencode"] as const).map(id => {
      const item = options.find(c => c.harness === id)!;
      return <button key={id} type="button" className="agent-row" aria-pressed={current.id === item.id} onClick={() => accounts.select(item)}>
        <AgentMark id={id} /><span><strong>{item.name}</strong><small>Gemini 3.5 Flash Lite</small></span>
        {current.id === item.id ? <span className="agent-in-use"><CheckCircleIcon weight="fill" /> In use</span> : <span className="agent-action">Use <CaretRightIcon /></span>}
      </button>;
    })}
    <p className="agent-foot">Your agent sees this chat’s messages, dish suggestions and orders, plus your food preferences and current cart.</p>
  </section>;
}

"use client";

import { useEffect, useState } from "react";
import { agents, agentSetup, type Agent } from "@/lib/agent-setup";
import { api, messageOf } from "./api";
import type { Choice } from "@/lib/model-key";
import { ChatAgents } from "./chat-agents";
import { ModelKey, type Accounts } from "./model-key";

function Snippet({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState("Copy");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("Copied");
    } catch {
      setCopied("Select and copy");
    }
    setTimeout(() => setCopied("Copy"), 1500);
  };
  return (
    <div className="snippet">
      <div>
        <h3>{label}</h3>
        <button type="button" className="link" onClick={copy}>
          {copied}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}

export function Steps({ app, token, url }: { app: Agent; token: string; url?: string }) {
  const setup = agentSetup(app, url ?? location.origin + "/mcp", token);
  return (
    <div className="agent-steps">
      <h3>{app} setup</h3>
      {setup.install && <a className="button primary" href={setup.install}>Add to Cursor</a>}
      <p>{setup.instructions}</p>
      {setup.snippets.some(({ label }) => label.endsWith(".json")) && (
        <p>Keep your existing settings. Merge only the twiggy entry into the matching section.</p>
      )}
      {setup.snippets.map(({ label, text }) => <Snippet key={label} label={label} text={text} />)}
      <p>{setup.check}</p>
      <p>Try asking “Find me a masala dosa on Twiggy.”</p>
    </div>
  );
}

type Link = { id: string; createdAt: string; canOrder: boolean };

export function CodexLinks() {
  const [links, setLinks] = useState<Link[]>([]);
  const [allowed, setAllowed] = useState<boolean>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const load = async () => {
      try {
        const data = await api<{ links: Link[]; allowed: boolean }>("/api/agent-links");
        setLinks(data.links);
        setAllowed(data.allowed);
        setError("");
      } catch (e) { setError(messageOf(e)); }
    };
    void load();
    window.addEventListener("focus", load);
    return () => window.removeEventListener("focus", load);
  }, []);
  const disconnect = async (id: string) => {
    setBusy(true);
    try {
      await api("/api/agent-links", "DELETE", { id });
      setLinks((current) => current.filter((item) => item.id !== id));
      setError("");
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };
  if (allowed === undefined) return <p role="status">{error || "Checking Codex connections…"}</p>;
  return <>
    {error && <p className="problem" role="alert">{error}</p>}
    {allowed === false ? <p>Sign in with a personal account to keep Codex connected.</p> : <>
      {links.map((link) => (
        <div className="agent-link" key={link.id}>
          <div><strong>Codex MCP access · {link.canOrder ? "Browsing and orders" : "Browsing only"}</strong>
            <small>Linked {new Date(link.createdAt).toLocaleString()}</small></div>
          <button type="button" disabled={busy} onClick={() => disconnect(link.id)}>Disconnect</button>
        </div>
      ))}
      {links.length ? (
        <details><summary>Connect another computer</summary><Steps app="Codex" token="" /></details>
      ) : <>
        <p>Connect once and choose what Codex can do. Access renews until you disconnect here.</p>
        <Steps app="Codex" token="" />
      </>}
    </>}
  </>;
}

function Assistant({ active }: { active: boolean }) {
  const [app, setApp] = useState<Agent>("Codex");
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    setError("");
    try {
      setToken((await api<{ token: string }>("/api/token", "POST")).token);
    } catch (reason) {
      setError(messageOf(reason));
    }
    setBusy(false);
  };

  return (
    <section className="connect">
      <h2>Order from your agent</h2>
      <p>MCP lets an external agent use Twiggy tools. To chat with Codex here, sign in under Chat agents.</p>
      <fieldset>
        <legend>Which app do you use?</legend>
        <div className="choices agent-choices">
          {agents.map((name) => (
            <label key={name}>
              <input type="radio" name="app" checked={app === name} onChange={() => setApp(name)} />
              <span>{name}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {error && (
        <p className="problem" role="alert">
          {error}
        </p>
      )}
      {app === "Codex" ? active && <CodexLinks /> : <>
        <p>This 30-day token lets your agent place and cancel orders. Copy it before closing and keep it out of shared files.</p>
        {token ? (
          <Steps key={app} app={app} token={token} />
        ) : (
          <button type="button" className="primary" disabled={busy} onClick={create}>
            {busy ? "Creating token…" : "Create MCP token"}
          </button>
        )}
      </>}
    </section>
  );
}

export function Connect({ accounts, initial }: { accounts: Accounts; initial?: Choice }) {
  const [mode, setMode] = useState<"agents" | "mcp" | "key">(initial && !initial.native && initial.provider !== "chatgpt" ? "key" : "agents");
  const [requested, setRequested] = useState(initial);
  return (
    <div className="connections">
      <div className="modes" role="group" aria-label="AI setup">
        <button type="button" aria-pressed={mode === "agents"} onClick={() => setMode("agents")}>Chat agents</button>
        <button type="button" aria-pressed={mode === "key"} onClick={() => setMode("key")}>Providers</button>
        <button type="button" aria-pressed={mode === "mcp"} onClick={() => setMode("mcp")}>MCP agents</button>
      </div>
      {mode === "agents" && <ChatAgents accounts={accounts} initial={initial} addKey={item => { setRequested(item); setMode("key"); }} />}
      <div hidden={mode !== "mcp"}><Assistant active={mode === "mcp"} /></div>
      <div hidden={mode !== "key"}><ModelKey key={requested?.id} accounts={accounts} initial={requested} /></div>
    </div>
  );
}

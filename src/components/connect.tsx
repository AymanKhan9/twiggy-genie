"use client";

import { useState } from "react";
import { agents, agentSetup, type Agent } from "@/lib/agent-setup";
import { api, messageOf } from "./api";
import type { Choice } from "@/lib/model-key";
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

function Steps({ app, token }: { app: Agent; token: string }) {
  const setup = agentSetup(app, location.origin + "/mcp", token);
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

function Assistant() {
  const [app, setApp] = useState<Agent>("Any MCP client");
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
      <h2>Connect your agent to Twiggy</h2>
      <p>Pick your app to get its MCP setup. You can switch apps without creating another token.</p>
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
      <p>This 30-day token lets your agent place and cancel orders. Copy it before closing and keep it out of shared files.</p>
      {token ? (
        <Steps key={app} app={app} token={token} />
      ) : (
        <button type="button" className="primary" disabled={busy} onClick={create}>
          {busy ? "Creating token…" : "Create MCP token"}
        </button>
      )}
    </section>
  );
}

export function Connect({ accounts, initial }: { accounts: Accounts; initial?: Choice }) {
  const [mode, setMode] = useState<"mcp" | "key">("key");
  return (
    <div className="connections">
      <div className="modes" role="group" aria-label="AI setup">
        <button type="button" aria-pressed={mode === "key"} onClick={() => setMode("key")}>Providers</button>
        <button type="button" aria-pressed={mode === "mcp"} onClick={() => setMode("mcp")}>MCP agents</button>
      </div>
      <div hidden={mode !== "mcp"}><Assistant /></div>
      <div hidden={mode !== "key"}><ModelKey accounts={accounts} initial={initial} /></div>
    </div>
  );
}

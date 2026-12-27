"use client";

import { useState } from "react";
import { api, messageOf } from "./api";
import { ModelKey } from "./model-key";

function Snippet({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState("Copy");
  const copy = async () => {
    setCopied(await navigator.clipboard.writeText(text).then(() => "Copied", () => "Select and copy it"));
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

const apps = ["Claude Code", "Claude Desktop", "Cursor", "Another app"] as const;
type App = (typeof apps)[number];

const tryIt = <li>Ask it: "Find me a masala dosa on Twiggy."</li>;

function Steps({ app, token }: { app: App; token: string }) {
  const url = `${location.origin}/mcp`;
  const bearer = `Bearer ${token}`;

  if (app === "Claude Code") {
    const command = `claude mcp add --scope user --transport http twiggy ${url} --header "Authorization: ${bearer}"`;
    return (
      <ol>
        <li>
          Run this in your terminal. It works from any folder.
          <Snippet label="Command" text={command} />
        </li>
        <li>Start a new Claude Code session. Sessions that are already open will not see Twiggy.</li>
        {tryIt}
      </ol>
    );
  }

  if (app === "Claude Desktop") {
    const twiggy = {
      command: "npx",
      args: ["-y", "mcp-remote", url, "--header", "Authorization:${TWIGGY_AUTH}"],
      env: { TWIGGY_AUTH: bearer },
    };
    return (
      <ol>
        <li>Install Node.js if you do not have it.</li>
        <li>
          In Claude Desktop, open Settings, Developer, Edit Config, and add this. If the file already has settings, keep
          them and add only the mcpServers part.
          <Snippet label="claude_desktop_config.json" text={JSON.stringify({ mcpServers: { twiggy } }, null, 2)} />
        </li>
        <li>Quit Claude Desktop fully and open it again.</li>
        {tryIt}
      </ol>
    );
  }

  if (app === "Cursor") {
    const twiggy = { url, headers: { Authorization: bearer } };
    const install = `cursor://anysphere.cursor-deeplink/mcp/install?name=twiggy&config=${encodeURIComponent(btoa(JSON.stringify(twiggy)))}`;
    return (
      <ol>
        <li>
          <a className="button" href={install}>
            Add to Cursor
          </a>
        </li>
        <li>Press Install when Cursor asks.</li>
        {tryIt}
        <li>
          If the button does nothing, add this to the file yourself.
          <Snippet label="~/.cursor/mcp.json" text={JSON.stringify({ mcpServers: { twiggy } }, null, 2)} />
        </li>
      </ol>
    );
  }

  return (
    <>
      <p>
        Use any app that takes a remote MCP server with a custom header. Apps that only offer OAuth sign-in will not
        work yet.
      </p>
      <Snippet label="Server address" text={url} />
      <Snippet label="Authorization header" text={bearer} />
    </>
  );
}

function Assistant() {
  const [app, setApp] = useState<App>("Claude Code");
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
      <h2>Order from Claude, Cursor or another app</h2>
      <p>It orders as you, with the same food rules. Your Twiggy key lasts 30 days and is shown once, so keep it private.</p>
      <fieldset>
        <legend>Which app do you use?</legend>
        <div className="choices">
          {apps.map((name) => (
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
      {token ? (
        <Steps app={app} token={token} />
      ) : (
        <button type="button" disabled={busy} onClick={create}>
          {busy ? "Creating your key" : "Create my key and show the steps"}
        </button>
      )}
    </section>
  );
}

export function Connect() {
  return (
    <>
      <Assistant />
      <ModelKey />
    </>
  );
}

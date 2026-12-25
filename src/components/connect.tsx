"use client";

import { useState } from "react";
import { api, messageOf } from "./api";

function Snippet({ label, text }: { label: string; text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };
  return (
    <div className="snippet">
      <div>
        <h3>{label}</h3>
        <button type="button" className="link" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}

export function Connect() {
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

  if (!token) {
    return (
      <>
        <p>
          Claude, Cursor or any other MCP client can order as you, with the same rules Genie follows. The token below
          lasts 30 days and is shown once.
        </p>
        {error && (
          <p className="problem" role="alert">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy} onClick={create}>
          {busy ? "Creating token" : "Create token"}
        </button>
      </>
    );
  }

  const url = `${location.origin}/mcp`;
  const headers = { Authorization: `Bearer ${token}` };
  return (
    <>
      <Snippet label="Claude Code" text={`claude mcp add --transport http twiggy ${url} --header "Authorization: Bearer ${token}"`} />
      <Snippet label="Cursor, in .cursor/mcp.json" text={JSON.stringify({ mcpServers: { twiggy: { url, headers } } }, null, 2)} />
      <Snippet label="Anything else: Streamable HTTP with a bearer token" text={`${url}\n${token}`} />
    </>
  );
}

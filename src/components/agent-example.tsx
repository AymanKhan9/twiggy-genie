"use client";

import { useState } from "react";
import { agents, agentSetup, type Agent } from "@/lib/agent-setup";

export function AgentExample() {
  const [app, setApp] = useState<Agent>("Codex");
  const [copied, setCopied] = useState("");
  const setup = agentSetup(app, "https://twiggy-genie-nu-ten.vercel.app/mcp", "YOUR_TOKEN");
  return (
    <div className="agent-example">
      <label>
        Your assistant
        <select value={app} onChange={(event) => { setCopied(""); setApp(event.target.value as Agent); }}>
          {agents.map((name) => <option key={name}>{name}</option>)}
        </select>
      </label>
      <p>{setup.instructions}</p>
      {setup.snippets.some(snippet => snippet.text.includes("YOUR_TOKEN")) && (
        <p>Replace <code>YOUR_TOKEN</code> with a private token from Connect your AI → MCP agents. Only share it with an assistant you trust.</p>
      )}
      {setup.snippets.map(({ label, text }) => (
        <div key={label}>
          <h3>{label}<button onClick={async () => {
            try { await navigator.clipboard.writeText(text); setCopied(text); }
            catch { setCopied("failed"); }
          }}>{copied === text ? "Copied" : "Copy"}</button></h3>
          {copied === "failed" && <p role="alert">Select and copy the command below.</p>}
          <pre>{text}</pre>
        </div>
      ))}
      {app === "Codex" && <a href="/codex">Set up Codex →</a>}
    </div>
  );
}

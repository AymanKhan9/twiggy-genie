"use client";

import { useState } from "react";
import { agents, agentSetup, type Agent } from "@/lib/agent-setup";

export function AgentExample() {
  const [app, setApp] = useState<Agent>("Codex");
  const setup = agentSetup(app, "https://twiggy-genie-nu-ten.vercel.app/mcp", "YOUR_TOKEN");
  return (
    <div className="agent-example">
      <label>
        Setup example
        <select value={app} onChange={(event) => setApp(event.target.value as Agent)}>
          {agents.map((name) => <option key={name}>{name}</option>)}
        </select>
      </label>
      {setup.snippets.map(({ label, text }) => (
        <div key={label}>
          <h3>{label}</h3>
          <pre>{text}</pre>
        </div>
      ))}
      {app === "Codex" && <a href="/codex">Set up Codex →</a>}
    </div>
  );
}

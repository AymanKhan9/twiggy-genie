"use client";

import { useState } from "react";
import { api, messageOf } from "./api";
import { ProfileForm, type ProfileOptions } from "./profile-form";

export function FinishProfile({ options }: { options: ProfileOptions }) {
  return <ProfileForm options={options} onSaved={() => location.reload()} />;
}

type Props = { params: Record<string, string>; userId: string; email: string };

export function AgentConsent({ params, userId, email }: Props) {
  const [orders, setOrders] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const respond = async (allow: boolean) => {
    setBusy(true);
    try {
      const decision = allow ? orders ? "order" : "browse" : "deny";
      const { url } = await api<{ url: string }>("/api/agent-links", "POST", { params, userId, decision });
      location.assign(url);
    } catch (reason) {
      setError(messageOf(reason));
      setBusy(false);
    }
  };
  return <>
    <p>Signed in as <strong>{email}</strong></p>
    <p>Only continue if you just started setup in Codex on this computer. A local app identifying itself as Codex wants to search restaurants and read menus using your location and food rules.</p>
    <label className="order-access">
      <input type="checkbox" checked={orders} onChange={(e) => setOrders(e.target.checked)} disabled={busy} />
      <span><strong>Also allow ordering</strong><br />View and edit your cart, see delivery details, place, track and cancel orders.</span>
    </label>
    <p>Access renews until you disconnect in Connect your AI → MCP agents → Codex.</p>
    {error && <p className="problem" role="alert">{error}</p>}
    <div className="saved">
      <button disabled={busy} onClick={() => respond(false)}>Cancel</button>
      <button disabled={busy} className="primary" onClick={() => respond(true)}>
        {orders ? "Allow browsing and orders" : "Allow browsing"}
      </button>
    </div>
  </>;
}

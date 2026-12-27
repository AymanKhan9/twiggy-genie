"use client";

import { useEffect, useState } from "react";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import type { FoodMemory, MemoryAction } from "@/lib/food-memory";
import { messageOf } from "./api";

type State = FoodMemory & { suggestions?: FoodMemory["preferences"] };

async function requestMemory(userId: string, action?: MemoryAction | "review"): Promise<State> {
  const write = action && action !== "review";
  const response = await fetch("/api/food-memory" + (action === "review" ? "?review" : ""), {
    headers: { "x-model-user": userId, "Content-Type": "application/json" },
    method: write ? "POST" : "GET",
    body: write ? JSON.stringify(action) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message ?? "Could not load food memory.");
  return data;
}

export function MemorySettings({ userId }: { userId: string }) {
  const [memory, setMemory] = useState<State>();
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    requestMemory(userId).then(data => { if (active) setMemory(data); }, e => { if (active) setError(messageOf(e)); });
    return () => { active = false; };
  }, [userId]);

  async function change(action: MemoryAction | "review") {
    setBusy(true);
    setError("");
    setConfirm(false);
    try {
      const data = await requestMemory(userId, action);
      if (action !== "review" && action.action === "add") {
        setDraft("");
        data.suggestions = memory?.suggestions;
      }
      setMemory(data);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }

  if (!memory) return <p role="status">{error || "Loading preferences…"}</p>;
  const suggestions = memory.suggestions?.filter(item => !memory.preferences.some(p => p.key === item.key));
  return (
    <div className="memory-settings">
      <div>
        <div className="memory-row">
          <h3>Remember across chats</h3>
          <button type="button" role="switch" aria-label="Remember across chats" aria-checked={memory.enabled}
            disabled={busy} onClick={() => change({ action: "toggle", enabled: !memory.enabled })} />
        </div>
        <p>{memory.enabled ? "Genie saves food preferences you mention and shares them with your selected model in future chats."
          : "Genie won’t save or use these preferences until you turn memory back on."}</p>
      </div>
      {memory.enabled && <form className="fields" onSubmit={e => { e.preventDefault(); change({ action: "add", text: draft }); }}>
        <label htmlFor="memory-input">Add a preference</label>
          <div className="memory-row">
            <input id="memory-input" placeholder="I prefer mild food" maxLength={120} value={draft} onChange={e => setDraft(e.target.value)} />
            <button className="primary" disabled={busy || !draft.trim()}>Save</button>
          </div>
      </form>}
      {error && <p className="problem" role="alert">{error}</p>}
      <section>
        <div className="memory-row">
          <h3>Saved preferences ({memory.preferences.length})</h3>
          {memory.preferences.length > 0 && <button className="link" disabled={busy}
            onClick={() => confirm ? change({ action: "clear" }) : setConfirm(true)}>{confirm ? "Confirm clear" : "Clear all"}</button>}
        </div>
        {memory.preferences.length === 0 && <p>Try telling Genie “I love biryani” in a chat.</p>}
        <ul>{memory.preferences.map(({ key, text }) => <li className="memory-row" key={key}>
          {text}
          <button className="icon" aria-label={"Forget " + text} title="Forget" disabled={busy}
            onClick={() => change({ action: "forget", key })}><TrashIcon size={18} /></button>
        </li>)}</ul>
      </section>
      {memory.enabled && <section>
        {suggestions ? <>
          <h3>From past chats</h3>
          {!suggestions.length && <p>No new preferences found in your recent chats.</p>}
          <ul>{suggestions.map(({ key, text }) => <li className="memory-row" key={key}>
            {text}
            <button className="icon" title="Save" aria-label={"Save " + text} disabled={busy}
              onClick={() => change({ action: "add", text })}><PlusIcon size={18} /></button>
          </li>)}</ul>
        </> : <button type="button" className="link" disabled={busy} onClick={() => change("review")}>Review preferences from past chats</button>}
      </section>}
      <p>Deleting a chat keeps saved preferences. Removing a preference keeps the original chat. Manage allergies and diet in your profile.</p>
    </div>
  );
}

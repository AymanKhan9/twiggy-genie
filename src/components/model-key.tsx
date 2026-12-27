"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { parseModelKey, providers, type Provider } from "@/lib/model-key";
import { messageOf } from "./api";

const storageKey = (userId: string) => `twiggy-model-key:${userId}`;

function savedModelKey(userId: string) {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(userId)) ?? "null");
    return parseModelKey(value?.provider, value?.key);
  } catch {
    return undefined;
  }
}

export function modelHeaders(userId: string) {
  const saved = savedModelKey(userId);
  if (saved) return { "x-model-user": userId, "x-model-provider": saved.provider, "x-model-key": saved.key };
}

export function forgetModelKey(userId: string) {
  sessionStorage.removeItem(storageKey(userId));
  localStorage.removeItem("twiggy-gemini-key");
}

export function ModelKey({ userId }: { userId: string }) {
  const [provider, setProvider] = useState<Provider>("gemini");
  const [saved, setSaved] = useState<Provider>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef<AbortController | null>(null);
  const { name, model, keys } = providers[provider];

  useEffect(() => {
    setSaved(savedModelKey(userId)?.provider);
    return () => pending.current?.abort();
  }, [userId]);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const key = String(new FormData(event.currentTarget).get("key")).trim();
    const credential = parseModelKey(provider, key);
    if (!credential) return setError(`Check that you pasted a ${name} API key for this provider.`);
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/model-key", {
        method: "POST",
        headers: { "x-model-provider": provider, "x-model-key": key },
        redirect: "error",
        signal: controller.signal,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message ?? "Unable to check your key.");
      if (data.userId !== userId) throw new Error("Your account changed. Reload the page.");
      if (controller.signal.aborted) return;
      sessionStorage.setItem(storageKey(userId), JSON.stringify(credential));
      setSaved(provider);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="connect">
      <h2>Use your API key in Genie</h2>
      <p>Genie works without a key. With one, your provider may charge for chat. If it fails, Genie tries Twiggy’s shared models.</p>
      {saved ? (
        <p className="saved" role="status">
          {providers[saved].name} · {providers[saved].model}
          <button type="button" className="link" onClick={() => {
            forgetModelKey(userId);
            setProvider(saved);
            setSaved(undefined);
          }}>
            Remove key
          </button>
        </p>
      ) : (
        <form className="fields" onSubmit={save}>
          <fieldset disabled={busy}>
            <legend>Provider</legend>
            <div className="choices">
              {(Object.keys(providers) as Provider[]).map((id) => (
                <label key={id}>
                  <input type="radio" name="provider" checked={provider === id} onChange={() => {
                    setError("");
                    setProvider(id);
                  }} />
                  <span>{providers[id].name}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label>
            {name} API key
            <input key={provider} name="key" type="password" autoComplete="off" spellCheck={false} required minLength={20} maxLength={512} disabled={busy} />
            <small>
              <a href={keys} target="_blank" rel="noreferrer">Get a {name} key</a> with access to {model}.
            </small>
          </label>
          <small>
            Your key stays in this tab until you remove it, sign out or close the tab. Twiggy sends it to {name} through
            our server for verification and chat. We don’t save it on the server.
          </small>
          {error && <p className="problem" role="alert">{error}</p>}
          <button className="primary" disabled={busy}>{busy ? "Checking key…" : "Verify and save key"}</button>
        </form>
      )}
    </section>
  );
}

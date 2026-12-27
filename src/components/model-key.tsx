"use client";

import { CheckIcon, ArrowUpRightIcon, KeyIcon, PlugsConnectedIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState, type FormEvent } from "react";
import { auto, choices, harnessChoices, parseModelKey, providers, providerIds, type Choice, type NativeAgent, type NativeModels, type Provider } from "@/lib/model-key";
import { api, messageOf } from "./api";

const storageKey = (userId: string, provider?: Provider) => `twiggy-model-key:${userId}${provider ? ":" + provider : ""}`;
const preference = (userId: string) => `twiggy-choice:${userId}`;

const pending = (userId: string) => `twiggy-openrouter-choice:${userId}`;

function savedModelKey(userId: string, provider?: Provider) {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey(userId, provider)) ?? "null");
    return parseModelKey(value?.provider, value?.key);
  } catch {
    return undefined;
  }
}

export function modelHeaders(userId: string, choice?: Choice) {
  const provider = choice?.provider;
  const saved = provider === "twiggy" || provider === "chatgpt" ? undefined : savedModelKey(userId, provider);
  const headers: Record<string, string> = { "x-model-user": userId };
  if (choice) headers["x-model-choice"] = choice.id;
  if (saved && (!provider || saved.provider === provider)) {
    headers["x-model-provider"] = saved.provider;
    headers["x-model-key"] = saved.key;
  }
  return choice || saved ? headers : undefined;
}

export function forgetModelKey(userId: string) {
  try {
    for (const provider of providerIds) sessionStorage.removeItem(storageKey(userId, provider));
    sessionStorage.removeItem(storageKey(userId));
    sessionStorage.removeItem(pending(userId));
    localStorage.removeItem("twiggy-gemini-key");
  } catch {}
}

type Links = { userId: string; linked: Provider[]; canSave: boolean; codex: string[]; native: NativeModels };

export function useModelAccounts(userId: string, linkedRouter = false) {
  const [account, setAccount] = useState<Provider[]>([]);
  const [tab, setTab] = useState<Provider[]>([]);
  const [canSave, setCanSave] = useState(false);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState("");
  const [choice, setChoice] = useState(auto);
  const [native, setNative] = useState<NativeModels>({});
  const [codex, setCodex] = useState<string[]>([]);

  const select = (next: Choice) => {
    setChoice(next);
    try { localStorage.setItem(preference(userId), next.id); } catch {}
  };

  useEffect(() => {
    let active = true;
    const legacy = savedModelKey(userId);
    if (legacy) {
      sessionStorage.setItem(storageKey(userId, legacy.provider), JSON.stringify(legacy));
      sessionStorage.removeItem(storageKey(userId));
    }
    const local = providerIds.filter((id) => savedModelKey(userId, id)?.provider === id);
    setTab(local);
    api<Links>("/api/model-key").then((data) => {
      if (!active) return;
      if (data.userId !== userId) throw new Error("Account changed. Reload this page.");
      setAccount(data.linked);
      setCodex(data.codex);
      setNative(data.native);
      setCanSave(data.canSave);
      let id = legacy?.provider ?? "";
      try { id = localStorage.getItem(preference(userId)) ?? id; } catch {}
      if (linkedRouter && data.linked.includes("openrouter")) {
        const requested = sessionStorage.getItem(pending(userId));
        sessionStorage.removeItem(pending(userId));
        if (choices.some((item) => item.provider === "openrouter" && item.id === requested)) id = requested!;
      }
      const next = [...choices, ...harnessChoices(data.codex, data.native)].find((item) => item.id === id);
      if (next && (next.native || next.provider === "chatgpt" ? !!next.model :
        next.provider === "twiggy" || local.includes(next.provider) || data.linked.includes(next.provider))) select(next);
    }).catch(() => {
      if (active) setProblem("Could not load saved connections. Reload to try again.");
    }).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, [userId, linkedRouter]);

  const update = (provider: Provider, mode: "account" | "tab" | "remove", requested?: Choice) => {
    setAccount((items) => [...items.filter((item) => item !== provider), ...(mode === "account" ? [provider] : [])]);
    setTab((items) => [...items.filter((item) => item !== provider), ...(mode === "tab" ? [provider] : [])]);
    if (mode !== "remove") select(requested?.provider === provider ? requested : choices.find((item) => item.provider === provider)!);
    else if (choice.provider === provider) select(auto);
  };
  function updateCodex(models: string[]) {
    setCodex(models);
    if (models.length) select(harnessChoices(models)[0]!);
    else if (choice.provider === "chatgpt") select(auto);
  }
  function updateNative(agent: NativeAgent, models: string[]) {
    setNative(current => ({ ...current, [agent]: models }));
    if (models.length) select(harnessChoices([], { [agent]: models }).find(item => item.native === agent)!);
    else if (choice.native === agent) select(auto);
  }
  return { native, updateNative, userId, account, tab, canSave, ready, problem, choice, select, update, codex, updateCodex };
}

export type Accounts = ReturnType<typeof useModelAccounts>;

export function ModelKey({ accounts, initial }: { accounts: Accounts; initial?: Choice }) {
  const { userId, account, tab, canSave, ready, problem, update } = accounts;
  const [open, setOpen] = useState<Provider | undefined>(initial?.provider === "twiggy" || initial?.provider === "chatgpt" ? undefined : initial?.provider);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function request(path: string, method: string, headers: Record<string, string>) {
    const response = await fetch(path, { method, headers: { ...headers, "x-model-user": userId }, redirect: "error" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message ?? "Unable to connect.");
    return data;
  }

  async function perform(action: () => Promise<void>) {
    setError("");
    setBusy(true);
    try {
      await action();
      setOpen(undefined);
    } catch (reason) {
      setError(messageOf(reason));
    } finally {
      setBusy(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>, provider: Provider) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const key = String(form.get("key")).trim();
    const remember = form.has("remember");
    const credential = parseModelKey(provider, key);
    if (!credential) return setError(`Check that you pasted a ${providers[provider].name} API key.`);
    void perform(async () => {
      const result = await request("/api/model-key", "POST", {
        "x-model-key": key, "x-model-provider": provider, "x-model-save": remember ? "yes" : "no",
      });
      if (result.userId !== userId) throw new Error("Reload your account.");
      if (!remember) sessionStorage.setItem(storageKey(userId, provider), JSON.stringify(credential));
      update(provider, remember ? "account" : "tab", initial);
    });
  }

  function disconnect(provider: Provider) {
    void perform(async () => {
      if (account.includes(provider)) await request("/api/model-key", "DELETE", { "x-model-provider": provider });
      sessionStorage.removeItem(storageKey(userId, provider));
      update(provider, "remove");
    });
  }

  return (
    <section className="accounts" aria-label="Model providers">
      <p>{initial?.harness ? "This agent uses your provider API credits. Twiggy runs it in an isolated sandbox with no fallback to shared models." :
        "Connect a provider to use your own credits. For direct models, Twiggy may retry with shared models if a request fails."}</p>
      {problem && <p role="alert" className="problem">{problem}</p>}
      {!ready && <p role="status">Loading connections…</p>}
      {ready && providerIds.map((id) => {
        const { name, keys } = providers[id];
        const connected = tab.includes(id) || account.includes(id);
        const router = id === "openrouter";
        const detail = router ? "GPT, Claude and Gemini" : choices.find((item) => item.id === id)!.name;
        return (
          <div key={id} className="provider-row">
            <div>
              <span className="provider-mark">{connected ? <CheckIcon weight="bold" /> : router ? <PlugsConnectedIcon /> : <KeyIcon />}</span>
              <span><strong>{name}</strong><small>{connected ? tab.includes(id) ? "This tab only" : "Connected across devices" : detail}</small></span>
              <button type="button" disabled={busy} aria-expanded={open === id}
                onClick={() => { setOpen(open === id ? undefined : id); setError(""); }}>
                {open === id ? "Close" : connected ? "Manage" : router && canSave ? "Sign in" : "Add key"}
              </button>
            </div>
            {open === id && (connected ? (
              <div className="provider-form">
                <p>Disconnect to remove this key from Twiggy. You can also <a href={keys} target="_blank" rel="noreferrer">revoke it at {name}</a>.</p>
                <button type="button" disabled={busy} onClick={() => disconnect(id)}>Disconnect {name}</button>
              </div>
            ) : (
              <div className="provider-form">
                {initial?.provider === id && <strong>Connect to use {initial.name}</strong>}
                {router && canSave && <>
                  <p>Sign in on OpenRouter to authorize a key. Twiggy saves it encrypted to your account. Usage draws from your OpenRouter credits.</p>
                  <button type="button" className="primary" disabled={busy} onClick={() => perform(async () => {
                    const { url } = await request("/api/openrouter", "POST", {});
                    sessionStorage.setItem(pending(userId), initial?.provider === "openrouter" ? initial.id : "openrouter");
                    location.assign(url);
                  })}>Continue with OpenRouter <ArrowUpRightIcon /></button>
                </>}
                <form className="fields" onSubmit={(event) => save(event, id)}>
                  <label>{name} API key
                    <input type="password" name="key" autoComplete="off" spellCheck={false} minLength={20} maxLength={512} required disabled={busy} />
                    <small><a href={keys} target="_blank" rel="noreferrer">Get a key from {name}</a> · API charges may apply.</small>
                  </label>
                  {canSave && <label className="remember"><input type="checkbox" name="remember" /> Save encrypted to my account</label>}
                  <small>Unsaved keys stay in this tab until logout or tab close. Our server forwards the key to {name} for verification and chat.</small>
                  <button disabled={busy}>{busy ? "Connecting…" : "Verify and connect"}</button>
                </form>
              </div>
            ))}
            {open === id && error && <p className="problem" role="alert">{error}</p>}
          </div>
        );
      })}
    </section>
  );
}

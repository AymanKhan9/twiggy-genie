"use client";

import { useEffect, useRef, useState } from "react";
import { CaretUpDownIcon, CheckIcon, MagnifyingGlassIcon, PlugsConnectedIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { choices, harnessChoices, providers, providerIds, type Choice } from "@/lib/model-key";
import type { Accounts } from "./model-key";

type Props = { accounts: Accounts; busy: boolean; manage: (choice?: Choice) => void };

export function ModelPicker({ accounts, busy, manage }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { choice, account, tab } = accounts;
  const label = (provider: Choice["provider"]) => provider === "twiggy" ? "Twiggy" : provider === "chatgpt" ? "ChatGPT" : providers[provider].name;
  const available = (provider: Choice["provider"]) => provider === "chatgpt" ? accounts.codex.length > 0 : provider === "twiggy" || account.includes(provider) || tab.includes(provider);
  const options = [...harnessChoices(accounts.codex, accounts.native), ...choices];
  const matches = options.filter((item) => {
    const term = search.toLowerCase().trim();
    return (item.name + " " + (item.native === "antigravity" ? "Google" : label(item.provider)) + " " + item.model).toLowerCase().includes(term);
  });
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (item: Choice) => {
    close();
    if (item.native ? !item.model : !available(item.provider)) manage(item);
    else accounts.select(item);
  };
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!anchor.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  useEffect(() => {
    if (open) anchor.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: "nearest" });
  }, [open, index, search]);

  return (
    <div className="model-picker" ref={anchor} onBlur={(e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
    }} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <button type="button" ref={trigger} aria-label={`Choose model, ${choice.native || choice.harness ? "Agent" : label(choice.provider)} ${choice.name}`}
        aria-haspopup="dialog" aria-expanded={open} disabled={busy || !accounts.ready}
        onClick={() => { setSearch(""); setIndex(Math.max(0, options.findIndex(c => c.id === choice.id))); setOpen(!open); }}>
        <span>{choice.native || choice.harness ? "Agent" : choice.provider === "gemini" ? "Google" : label(choice.provider)}</span> <b>{choice.name}</b> <CaretUpDownIcon />
      </button>
      {open && (
        <div className="model-menu" role="dialog" aria-label="Choose model">
          <label><MagnifyingGlassIcon />
            <input autoFocus aria-label="Search models" placeholder="Search models" value={search} autoComplete="off"
              onChange={(e) => { setIndex(0); setSearch(e.target.value); }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  if (matches[index]) pick(matches[index]);
                }
                if (matches.length && ["ArrowDown", "ArrowUp"].includes(event.key)) {
                  event.preventDefault();
                  setIndex((i) => (i + (event.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
                }
              }} />
          </label>
          <div className="model-list">
            {matches.length === 0 && <p>No matching model</p>}
            {(["agents", "twiggy", ...providerIds] as const).map((provider) => {
              const items = matches.filter(item => provider === "agents" ? item.native || item.harness : !item.native && !item.harness && item.provider === provider);
              if (!items.length) return null;
              const title = provider === "agents" ? "Chat agents" : label(provider);
              return <section key={provider} aria-label={title}>
                <h3>{title} <span>{provider === "agents" ? "Hosted" : provider === "twiggy" ? "Included" : available(provider) ? "Connected" : "Connect"}</span></h3>
                {items.map((item) => (
                  <button key={item.id} type="button" aria-pressed={choice.id === item.id}
                    data-active={item === matches[index]} onClick={() => pick(item)}>
                    {item.name}
                    {choice.id === item.id ? <CheckIcon weight="bold" /> : (item.native ? !item.model : !available(item.provider)) ? <PlusIcon /> : (item.native || item.harness) && <small>{!item.native && item.provider === "twiggy" ? "Included" : "Connected"}</small>}
                  </button>
                ))}
              </section>;
            })}
          </div>
          <button type="button" onClick={() => { close(); manage(); }}><PlugsConnectedIcon /> Manage connections</button>
        </div>
      )}
    </div>
  );
}

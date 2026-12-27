"use client";

import { useEffect, useRef, useState } from "react";
import { CaretUpDownIcon, CheckIcon, MagnifyingGlassIcon, PlugsConnectedIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { choices, providers, providerIds, type Choice } from "@/lib/model-key";
import { manual, type Selection } from "./local-agent";
import type { Accounts } from "./model-key";

type Props = { accounts: Accounts; busy: boolean; manage: (choice?: Choice | "local") => void };

export function ModelPicker({ accounts, busy, manage }: Props) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [index, setIndex] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const { choice, account, tab } = accounts;
  const label = (provider: Selection["provider"]) => provider === "twiggy" ? "Twiggy" : provider === "local" ? "Local" : providers[provider].name;
  const available = (provider: Selection["provider"]) => provider === "twiggy" || provider === "local" || account.includes(provider) || tab.includes(provider);
  const options = [...choices, ...accounts.agents, ...(choice.id === manual.id ? [manual] : [])];
  const matches = options.filter((item) => {
    const term = search.toLowerCase().trim();
    return (item.name + " " + label(item.provider) + " " + item.model).toLowerCase().includes(term);
  });
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  const pick = (item: Selection) => {
    close();
    if (item.provider !== "local" && item.provider !== "twiggy" && !available(item.provider)) manage(item);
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
      <button type="button" ref={trigger} aria-label={`Choose model, ${label(choice.provider)} ${choice.name}`}
        aria-haspopup="dialog" aria-expanded={open} disabled={busy || !accounts.ready}
        onClick={() => { setSearch(""); setIndex(Math.max(0, options.findIndex(item => item.id === choice.id))); setOpen(!open); }}>
        <span>{choice.provider === "gemini" ? "Google" : label(choice.provider)}</span> {choice.name} <CaretUpDownIcon />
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
            {(["twiggy", ...providerIds, "local"] as const).map((provider) => {
              const items = matches.filter((item) => item.provider === provider);
              if (!items.length) return null;
              return <section key={provider} aria-label={label(provider)}>
                <h3>{label(provider)} <span>{provider === "twiggy" ? "Included" : available(provider) ? "Connected" : "Connect"}</span></h3>
                {items.map((item) => (
                  <button key={item.id} type="button" aria-pressed={choice.id === item.id}
                    data-active={item === matches[index]} onClick={() => pick(item)}>
                    {item.name}{item.provider === "local" && item.confirm && " · approve in terminal"}
                    {choice.id === item.id ? <CheckIcon weight="bold" /> : !available(provider) && <PlusIcon />}
                  </button>
                ))}
              </section>;
            })}
          </div>
          <button type="button" onClick={() => { close(); manage("local"); }}><PlugsConnectedIcon /> Local agents</button>
          <button type="button" onClick={() => { close(); manage(); }}><PlugsConnectedIcon /> Manage providers</button>
        </div>
      )}
    </div>
  );
}

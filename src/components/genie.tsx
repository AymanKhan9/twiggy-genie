"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { Profile } from "@/lib/profile";
import { api, messageOf, readable, type Cart, type Order } from "./api";
import { Bill } from "./bill";
import { Connect } from "./connect";
import { Message, orderMessage, type GenieMessage } from "./message";
import { ProfileForm, type ProfileOptions } from "./profile-form";

const HISTORY = 12;

const transport = new DefaultChatTransport<GenieMessage>({
  api: "/api/chat",
  prepareSendMessagesRequest: ({ messages }) => ({ body: { messages: messages.slice(-HISTORY) } }),
});

function chatProblem(error: Error) {
  try {
    return JSON.parse(error.message).error.message as string;
  } catch {
    return "Genie could not be reached. Your cart is safe, so please try again.";
  }
}

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} onClose={onClose} aria-label={title}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="link" onClick={() => ref.current?.close()}>
          Close
        </button>
      </header>
      {children}
    </dialog>
  );
}

type Props = { profile: Profile; options: ProfileOptions; initialCart: Cart; suggestions: string[] };

export function Genie({ profile, options, initialCart, suggestions }: Props) {
  const storageKey = `twiggy-chat:${profile.userId}`;
  const [cart, setCart] = useState(initialCart);
  const [open, setOpen] = useState<"profile" | "connect">();
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const [restored, setRestored] = useState(false);
  const log = useRef<HTMLDivElement>(null);
  const { messages, setMessages, sendMessage, status, error, stop } = useChat<GenieMessage>({ transport });
  const busy = status === "submitted" || status === "streaming";

  const refreshCart = useCallback(() => api<Cart>("/api/cart").then(setCart, () => {}), []);

  const toolsDone = messages
    .at(-1)
    ?.parts.filter((part) => part.type === "dynamic-tool" && part.state === "output-available").length;

  useEffect(() => {
    if (toolsDone) refreshCart();
  }, [toolsDone, refreshCart]);

  useEffect(() => {
    const saved = localStorage.getItem(storageKey);
    if (saved) setMessages(JSON.parse(saved));
    setRestored(true);
  }, [storageKey, setMessages]);

  useEffect(() => {
    if (restored && !busy) localStorage.setItem(storageKey, JSON.stringify(messages.slice(-40)));
  }, [restored, busy, messages, storageKey]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const say = (text: string) => {
    if (!text.trim() || busy) return;
    setProblem("");
    setDraft("");
    sendMessage({ text: text.trim() });
  };

  const changeCart = async (change: { dish_id: string; quantity?: number; action?: "add" | "set" | "remove" }) => {
    setProblem("");
    try {
      setCart(await api<Cart>("/api/cart", "POST", change));
    } catch (reason) {
      setProblem(messageOf(reason));
    }
  };

  const orderPlaced = (order: Order) => {
    setMessages((current) => [...current, orderMessage(order)]);
    refreshCart();
  };

  const logOut = async () => {
    await api("/api/auth/sign-out", "POST", {});
    localStorage.removeItem(storageKey);
    location.assign("/");
  };

  const limits = [
    readable(profile.diet),
    ...profile.allergens.map((allergen) => `no ${readable(allergen)}`),
    profile.city,
    `₹${profile.budget}`,
  ];

  return (
    <div className="app">
      <header className="top">
        <p className="wordmark">Twiggy Genie</p>
        <button className="limits" onClick={() => setOpen("profile")} aria-label="Edit profile">
          <strong>{profile.name}</strong> <span>{limits.join(", ")}</span>
        </button>
        <nav>
          <button className="link" onClick={() => setOpen("connect")}>
            Connect your AI
          </button>
          <button className="link" onClick={logOut}>
            Log out
          </button>
        </nav>
      </header>

      <main className="chat">
        <div className="log" ref={log} aria-live="polite">
          {messages.length === 0 && (
            <div className="hello">
              <h1>What are you eating, {profile.name}?</h1>
              <p>Say a dish, a mood, a price or a time. English or Hinglish, both work.</p>
              <ul>
                {suggestions.map((text) => (
                  <li key={text}>
                    <button onClick={() => say(text)}>{text}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {messages.map((message, index) => (
            <Message
              key={message.id}
              message={message}
              current={index === messages.length - 1 && !busy}
              onSay={say}
              onAdd={(dish_id) => changeCart({ dish_id })}
            />
          ))}
          {status === "submitted" && <p className="working">Genie is thinking</p>}
          {(error || problem) && (
            <p className="problem" role="alert">
              {problem || chatProblem(error!)}
            </p>
          )}
        </div>
        <form
          className="composer"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            say(draft);
          }}
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            aria-label="Message Genie"
            placeholder="Kuch spicy under 300"
            maxLength={1000}
            autoFocus
          />
          {busy ? (
            <button type="button" onClick={stop}>
              Stop
            </button>
          ) : (
            <button className="primary" disabled={!draft.trim()}>
              Send
            </button>
          )}
        </form>
      </main>

      <Bill cart={cart} onChange={changeCart} onPlaced={orderPlaced} />

      {open === "profile" && (
        <Dialog title="Your profile" onClose={() => setOpen(undefined)}>
          <ProfileForm profile={profile} options={options} onSaved={() => location.reload()} />
        </Dialog>
      )}
      {open === "connect" && (
        <Dialog title="Connect your AI" onClose={() => setOpen(undefined)}>
          <Connect />
        </Dialog>
      )}
    </div>
  );
}

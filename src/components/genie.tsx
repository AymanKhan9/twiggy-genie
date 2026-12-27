"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUpIcon, ListIcon, NotePencilIcon, StopIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { ChatSummary } from "@/lib/chats";
import type { Profile } from "@/lib/profile";
import { api, messageOf, type Cart, type Order } from "./api";
import { Bill } from "./bill";
import { Connect } from "./connect";
import type { Choice } from "@/lib/model-key";
import { ModelPicker } from "./model-picker";
import { forgetModelKey, modelHeaders, useModelAccounts } from "./model-key";
import { Message, orderMessage, type GenieMessage } from "./message";
import { MemorySettings } from "./memory-settings";
import { PastChats } from "./past-chats";
import { ProfileForm, type ProfileOptions } from "./profile-form";

const chatSync = (chat: SavedChat) => ({ count: chat.messages.length, pending: Promise.resolve() });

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
        <button type="button" className="icon" aria-label="Close" onClick={() => ref.current?.close()}>
          <XIcon size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}

export type SavedChat = { id: string; messages: GenieMessage[] };

type Props = {
  profile: Profile;
  options: ProfileOptions;
  initialCart: Cart;
  initialChats: ChatSummary[];
  initialChat: SavedChat;
  suggestions: string[];
};

export function Genie({ profile, options, initialCart, initialChats, initialChat, suggestions }: Props) {
  const [cart, setCart] = useState(initialCart);
  const [chats, setChats] = useState(initialChats);
  const [chat, setChat] = useState(initialChat);
  const [open, setOpen] = useState<"profile" | "connect" | "past" | "memory">();
  const [collapsed, setCollapsed] = useState(false);
  const sidebarKey = "twiggy-sidebar:" + profile.userId;
  useEffect(() => {
    try { setCollapsed(localStorage.getItem(sidebarKey) === "collapsed"); } catch {}
  }, [sidebarKey]);
  const toggleSidebar = () => {
    setCollapsed(!collapsed);
    try { localStorage.setItem(sidebarKey, collapsed ? "expanded" : "collapsed"); } catch {}
  };
  const [draft, setDraft] = useState("");
  const [problem, setProblem] = useState("");
  const unsaved = useRef(false);
  const sync = useRef(chatSync(initialChat));
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);
  const accounts = useModelAccounts(profile.userId);
  const [initialChoice, setInitialChoice] = useState<Choice>();
  const manage = (item?: Choice) => { setInitialChoice(item); setOpen("connect"); };
  const transport = useMemo(() => new DefaultChatTransport<GenieMessage>({
    api: "/api/chat",
    prepareSendMessagesRequest: ({ id, messages, headers }) => {
      // Keep the immediate reply live. Saved previews have no confirmation ID.
      const offset = Math.min(sync.current.count, Math.max(0, messages.length - 2));
      return { body: { chatId: id, offset, messages: messages.slice(offset) }, headers };
    },
  }), []);
  const { messages, setMessages, sendMessage, status, error, stop } = useChat<GenieMessage>({
    id: chat.id,
    messages: chat.messages,
    transport,
  });
  const busy = status === "submitted" || status === "streaming";

  const refreshCart = useCallback(() => api<Cart>("/api/cart").then(setCart, () => {}), []);

  const toolsDone = messages
    .at(-1)
    ?.parts.filter((part) => part.type === "dynamic-tool" && part.state === "output-available").length;

  useEffect(() => {
    if (toolsDone) refreshCart();
  }, [toolsDone, refreshCart]);

  useEffect(() => {
    if (busy || !unsaved.current || messages.length === 0) return;
    unsaved.current = false;
    const session = sync.current;
    session.pending = session.pending.then(async () => {
      const offset = session.count;
      if (offset >= messages.length) return;
      const saved = await api<ChatSummary>(`/api/chats/${chat.id}`, "PUT", { offset, messages: messages.slice(offset) });
      session.count = messages.length;
      setChats((current) => [saved, ...current.filter((entry) => entry.id !== saved.id)]);
      if (sync.current === session) {
        window.history.replaceState(null, "", `/?chat=${saved.id}`);
      }
    }).catch((error) => {
      if (sync.current === session) setProblem(error.code === "CHAT_CHANGED" ? error.message : "This chat could not be saved. Your cart and orders are safe.");
    });
  }, [busy, messages, chat.id]);

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const say = (text: string) => {
    if (!text.trim() || busy) return;
    if (!accounts.ready) return setProblem("Please wait while your model settings load.");
    setProblem("");
    setDraft("");
    unsaved.current = true;
    sendMessage({ text: text.trim() }, { headers: modelHeaders(profile.userId, accounts.choice) });
  };

  const show = (next: SavedChat, path: string) => {
    sync.current = chatSync(next);
    unsaved.current = false;
    setChat(next);
    setProblem("");
    setOpen(undefined);
    window.history.replaceState(null, "", path);
    composer.current?.focus();
  };

  const newChat = () => show({ id: crypto.randomUUID(), messages: [] }, "/");

  const openChat = async (id: string) => {
    if (id === chat.id) return setOpen(undefined);
    try {
      show(await api<SavedChat>(`/api/chats/${id}`), `/?chat=${id}`);
    } catch (reason) {
      setProblem(messageOf(reason));
      setOpen(undefined);
    }
  };

  const deleteChat = async (id: string) => {
    try {
      await api(`/api/chats/${id}`, "DELETE");
      setChats((current) => current.filter((entry) => entry.id !== id));
      if (id === chat.id) newChat();
    } catch (reason) {
      setProblem(messageOf(reason));
    }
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
    unsaved.current = true;
    setMessages((current) => [...current, orderMessage(order)]);
    refreshCart();
  };

  const logOut = async () => {
    await api("/api/auth/sign-out", "POST", {});
    forgetModelKey(profile.userId);
    location.assign("/");
  };

  return (
    <div className={collapsed ? "app collapsed" : "app"}>
      <PastChats
        profile={profile}
        chats={chats}
        currentId={chat.id}
        busy={busy}
        open={open === "past"}
        onClose={() => setOpen(undefined)}
        onNew={newChat}
        onOpen={openChat}
        onDelete={deleteChat}
        collapsed={collapsed}
        onToggle={toggleSidebar}
        onMemory={() => setOpen("memory")}
        onProfile={() => setOpen("profile")}
        onConnect={() => manage()}
        onLogOut={logOut}
      />

      <main className="chat">
        <header className="top">
          <button className="icon" aria-label="Past chats" onClick={() => setOpen("past")}>
            <ListIcon size={22} />
          </button>
          <p className="wordmark">Twiggy Genie</p>
          <button className="icon" aria-label="New chat" onClick={newChat} disabled={busy}>
            <NotePencilIcon size={22} />
          </button>
        </header>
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
          {status === "submitted" && <p className="working">{accounts.choice.native || accounts.choice.harness ? "Running " + accounts.choice.name + "…" : "Genie is thinking"}</p>}
          {(error || problem) && (
            <p className="problem" role="alert">
              {problem || chatProblem(error!)}
            </p>
          )}
        </div>
        <div className="composer">
          <form className="composer-box"
            onSubmit={(event: FormEvent) => {
              event.preventDefault();
              say(draft);
            }}
          >
            <input
              ref={composer}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              aria-label="Message Genie"
              placeholder="Kuch spicy under 300"
              maxLength={1000}
              autoFocus
            />
            <ModelPicker accounts={accounts} busy={busy} manage={manage} />
            {busy ? (
              <button type="button" className="icon" aria-label="Stop" onClick={stop}>
                <StopIcon size={20} weight="fill" />
              </button>
            ) : (
              <button className="icon primary" aria-label="Send" disabled={!draft.trim()}>
                <ArrowUpIcon size={20} weight="bold" />
              </button>
            )}
          </form>
        </div>
      </main>

      <Bill cart={cart} onChange={changeCart} onPlaced={orderPlaced} />

      {open === "memory" && (
        <Dialog title="Food memory" onClose={() => setOpen(undefined)}>
          <MemorySettings userId={profile.userId} />
        </Dialog>
      )}
      {open === "profile" && (
        <Dialog title="Your profile" onClose={() => setOpen(undefined)}>
          <ProfileForm profile={profile} options={options} onSaved={() => location.reload()} />
        </Dialog>
      )}
      {open === "connect" && (
        <Dialog title="Connect your AI" onClose={() => setOpen(undefined)}>
          <Connect accounts={accounts} initial={initialChoice} />
        </Dialog>
      )}
    </div>
  );
}

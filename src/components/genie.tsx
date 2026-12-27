"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { ArrowUpIcon, ArrowRightIcon, WarningCircleIcon, MapPinIcon, SlidersHorizontalIcon, ListIcon, NotePencilIcon, StopIcon, XIcon } from "@phosphor-icons/react/ssr";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { ChatSummary } from "@/lib/chats";
import type { Profile } from "@/lib/profile";
import { allergenName, api, messageOf, type Cart, type Order } from "./api";
import { FoodPhoto } from "./food-photo";
import { Bill, readableDiet } from "./bill";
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
    const message = JSON.parse(error.message).error.message as string;
    return message.replace(" Your cart is safe, so please try again.", "");
  } catch {
    return "Genie could not be reached.";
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

function suggestionDish(text: string) {
  if (text.startsWith("My usual")) return text;
  if (/biryan/i.test(text)) return "Biryani";
  if (/breakfast/i.test(text)) return "Idli";
  if (/chaat/i.test(text)) return "Bhel Puri";
  if (/chatpata|snack/i.test(text)) return "Pav Bhaji";
  if (/dinner under/i.test(text)) return "Kadai Paneer";
  if (/spicy/i.test(text)) return "Veg Manchurian";
  return text;
}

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
  const [tracked, setTracked] = useState<Order>();
  const [changing, setChanging] = useState(false);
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
  const { messages, setMessages, sendMessage, status, error, clearError, stop } = useChat<GenieMessage>({
    id: chat.id,
    messages: chat.messages,
    transport,
  });
  const busy = status === "submitted" || status === "streaming";

  const latestOrderIndex = messages.findLastIndex(message => message.parts.some(part =>
    part.type === "dynamic-tool" && ["place_order", "track_order", "cancel_order"].includes(part.toolName)
    && part.state === "output-available" && (part.output as any)?.structuredContent?.order_id));
  const last = messages.at(-1);
  const findingDishes = status === "streaming" && last?.role === "assistant" && last.parts.some(part =>
    part.type === "dynamic-tool" && ["search_restaurants", "get_menu"].includes(part.toolName)
    && (part.state === "input-streaming" || part.state === "input-available"));
  const failedText = error && last?.role === "user" ? last.parts.find(part => part.type === "text")?.text : undefined;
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
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [messages, busy, problem, error]);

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
    setTracked(undefined);
    clearError();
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
    if (changing) return;
    setChanging(true);
    setProblem("");
    try {
      setCart(await api<Cart>("/api/cart", "POST", change));
    } catch (reason) {
      setProblem(messageOf(reason));
    } finally {
      setChanging(false);
    }
  };

  // The order API omits diet information. Keep the exact approved cart for this receipt.
  const [receipt, setReceipt] = useState<{ id: string; items: Cart["items"] }>();
  const orderPlaced = (order: Order, items: Cart["items"]) => {
    setReceipt({ id: order.order_id, items });
    unsaved.current = true;
    setMessages((current) => [...current, orderMessage(order)]);
    refreshCart();
  };

  const logOut = async () => {
    await api("/api/auth/sign-out", "POST", {});
    forgetModelKey(profile.userId);
    location.assign("/");
  };

  const miniRules = (
    <button className="mini-rules" onClick={() => setOpen("profile")} aria-label="Edit diet, allergies and budget">
      {[readableDiet(profile), ...profile.allergens.map(a => "No " + allergenName(a)), "₹" + profile.budget + " budget"].join(" · ")}
      <SlidersHorizontalIcon size={18} />
    </button>
  );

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
        {miniRules}
        <div className="log" ref={log} aria-live="polite">
          {messages.length === 0 && (
            <div className="hello">
              <div className="greeting">
                <div>
                  <div className="place"><MapPinIcon size={20} />{profile.area}, {profile.city}</div>
                  <h1>What are you craving, <span>{profile.name}?</span></h1>
                </div>
                <div className="daily-plate" aria-hidden />
              </div>
              <p>Tell Genie in English or Hinglish. You’ll see the bill before you order.</p>
              <div className="daily">
                <ul>
                  {suggestions.map((text) => (
                    <li key={text}>
                      <button disabled={!accounts.ready} onClick={() => say(text)}>
                        <FoodPhoto name={suggestionDish(text)} />
                        <span>{text.startsWith("Order 10") && <small>Try the budget check</small>}{text.replace(/under ₹/gi, match => match.replace(" ", "\u00a0"))}</span><ArrowRightIcon size={20} />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {messages.map((message, index) => (
            <Message
              key={message.id}
              message={message}
              unanswered={messages[index + 1]?.role === "user"}
              current={index === messages.length - 1 && !busy}
              findingDishes={index === messages.length - 1 && findingDishes}
              cart={cart}
              allergies={profile.allergens}
              receipt={receipt}
              onTrack={index === latestOrderIndex ? setTracked : undefined}
              pastOffers={index < latestOrderIndex}
              changing={changing}
              onSay={say}
              onAdd={(dish_id) => changeCart({ dish_id })}
            />
          ))}
          {status === "submitted" && (
            <p className="working" role="status">
              {accounts.choice.native || accounts.choice.harness ? "Running " + accounts.choice.name + "…" : "Genie is thinking…"}
              <span className="text-placeholder" aria-hidden />
            </p>
          )}
          {(error || problem) && (
            <p className="problem" role="alert">
              <span><WarningCircleIcon size={20} />{problem || chatProblem(error!)}</span>
              {!problem && failedText && !draft && (
                <button className="retry" onClick={() => {
                  setDraft(failedText);
                  clearError();
                  composer.current?.focus();
                }}>Edit and retry</button>
              )}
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
              placeholder={cart.items.length ? "Change your order…" : tracked ? "Ask about your order…" : messages.length ? "What else?" : "Kuch spicy under ₹300"}
              maxLength={1000}
            />
            <ModelPicker accounts={accounts} busy={busy} manage={manage} />
            {busy ? (
              <button type="button" className="icon" aria-label="Stop" onClick={stop}>
                <StopIcon size={20} weight="fill" />
              </button>
            ) : (
              <button className="icon primary" aria-label="Send" disabled={!draft.trim() || !accounts.ready}>
                <ArrowUpIcon size={20} weight="bold" />
              </button>
            )}
          </form>
        </div>
      </main>

      <Bill
        onEditRules={() => setOpen("profile")}
        refreshCart={refreshCart}
        profile={profile}
        tracked={tracked}
        receiptItems={receipt && receipt.id === tracked?.order_id ? receipt.items : undefined}
        changing={changing}
        cart={cart}
        onChange={changeCart}
        onPlaced={orderPlaced}
      />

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

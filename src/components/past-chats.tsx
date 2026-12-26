"use client";

import { PlugsConnectedIcon, PlusIcon, SignOutIcon, SlidersHorizontalIcon, TrashIcon, XIcon } from "@phosphor-icons/react/ssr";
import type { ChatSummary } from "@/lib/chats";
import type { Profile } from "@/lib/profile";
import { readable } from "./api";

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" });

function groupOf(updatedAt: string) {
  const midnight = new Date().setHours(0, 0, 0, 0);
  const time = Date.parse(updatedAt);
  if (time >= midnight) return "Today";
  if (time >= midnight - 86_400_000) return "Yesterday";
  return day.format(time);
}

type Props = {
  profile: Profile;
  chats: ChatSummary[];
  currentId: string;
  busy: boolean;
  open: boolean;
  onClose: () => void;
  onNew: () => void;
  onOpen: (id: string) => void;
  onDelete: (id: string) => void;
  onProfile: () => void;
  onConnect: () => void;
  onLogOut: () => void;
};

export function PastChats(props: Props) {
  const { profile, chats, currentId, busy, open } = props;
  const groups = Map.groupBy(chats, (chat) => groupOf(chat.updatedAt));
  const limits = [readable(profile.diet), ...profile.allergens.map((allergen) => `no ${readable(allergen)}`), profile.city, `₹${profile.budget}`];

  return (
    <>
      {open && <button className="scrim" aria-label="Close past chats" onClick={props.onClose} />}
      <aside className={open ? "past open" : "past"} aria-label="Past chats">
        <header>
          <p className="wordmark">Twiggy Genie</p>
          <button className="icon close" aria-label="Close past chats" onClick={props.onClose}>
            <XIcon size={20} />
          </button>
        </header>
        <button className="new" onClick={props.onNew} disabled={busy}>
          <PlusIcon size={18} weight="bold" /> New chat
        </button>
        <nav aria-label="Past chats">
          {chats.length === 0 && <p className="none">Your chats will be saved here.</p>}
          {[...groups].map(([label, group]) => (
            <section key={label}>
              <h2 suppressHydrationWarning>{label}</h2>
              <ul>
                {group.map((chat) => (
                  <li key={chat.id}>
                    <button
                      className="title"
                      disabled={busy}
                      aria-current={chat.id === currentId ? "true" : undefined}
                      onClick={() => props.onOpen(chat.id)}
                    >
                      {chat.title}
                    </button>
                    <button className="icon" disabled={busy} aria-label={`Delete chat: ${chat.title}`} onClick={() => props.onDelete(chat.id)}>
                      <TrashIcon size={18} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
        <footer>
          <button className="limits" onClick={props.onProfile} aria-label="Edit your food rules">
            <strong>{profile.name}</strong>
            <SlidersHorizontalIcon size={18} />
            <span>{limits.join(", ")}</span>
          </button>
          <button onClick={props.onConnect}>
            <PlugsConnectedIcon size={18} /> Connect your AI
          </button>
          <button onClick={props.onLogOut}>
            <SignOutIcon size={18} /> Log out
          </button>
        </footer>
      </aside>
    </>
  );
}

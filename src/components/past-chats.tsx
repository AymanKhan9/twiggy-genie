"use client";

import { BrainIcon, SidebarSimpleIcon, PlugsConnectedIcon, PlusIcon, SignOutIcon, SlidersHorizontalIcon, TrashIcon, XIcon } from "@phosphor-icons/react/ssr";
import type { ChatSummary } from "@/lib/chats";
import type { Profile } from "@/lib/profile";
import { useDrawer } from "./use-drawer";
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
  collapsed: boolean;
  onToggle: () => void;
  onMemory: () => void;
  onProfile: () => void;
  onConnect: () => void;
  onLogOut: () => void;
};

export function PastChats(props: Props) {
  const { profile, chats, currentId, busy, open } = props;
  const drawer = useDrawer(open, 80, props.onClose);
  const toggle = props.collapsed ? "Expand sidebar" : "Collapse sidebar";
  const groups = Map.groupBy(chats, (chat) => groupOf(chat.updatedAt));
  const limits = [readable(profile.diet), ...profile.allergens.map((allergen) => `no ${readable(allergen)}`), `₹${profile.budget}`];

  return (
    <>
      {open && <button className="scrim" tabIndex={-1} aria-label="Close past chats" onClick={props.onClose} />}
      <aside ref={drawer} className={open ? "past open" : "past"} aria-label="Past chats">
        <header>
          <p className="wordmark">Twiggy Genie</p>
          <button className="icon sidebar-toggle" onClick={props.onToggle} title={toggle} aria-label={toggle}
            aria-expanded={!props.collapsed} aria-controls="chat-history">
            <SidebarSimpleIcon size={21} />
          </button>
          <button className="icon close" aria-label="Close past chats" onClick={props.onClose}>
            <XIcon size={20} />
          </button>
        </header>
        <button className="new" aria-label="New chat" title="New chat" onClick={props.onNew} disabled={busy}>
          <PlusIcon size={18} weight="bold" /> <span>New chat</span>
        </button>
        <nav id="chat-history" aria-label="Past chats">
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
          <button className="limits" title="Edit your food rules" onClick={props.onProfile} aria-label="Edit your food rules">
            <strong>{profile.name}</strong>
            <SlidersHorizontalIcon size={18} />
            <span className="sidebar-details">{limits.join(" · ")}</span>
            <span className="sidebar-place">{profile.city}</span>
          </button>
          <button onClick={props.onMemory} title="Food memory" aria-label="Food memory">
            <BrainIcon size={18} /> <span>Food memory</span>
          </button>
          <button onClick={props.onConnect} title="Connect your AI" aria-label="Connect your AI">
            <PlugsConnectedIcon size={18} /> <span>Connect your AI</span>
          </button>
          <button onClick={props.onLogOut} title="Log out" aria-label="Log out">
            <SignOutIcon size={18} /> <span>Log out</span>
          </button>
        </footer>
      </aside>
    </>
  );
}

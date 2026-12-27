import { useEffect, useEffectEvent, useRef } from "react";

// Both drawers are ordinary columns above their respective breakpoints.
export function useDrawer(open: boolean, maxWidth: number, close: () => void) {
  const ref = useRef<HTMLElement>(null);
  const dismiss = useEffectEvent(close);
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return;
    const narrow = matchMedia("(max-width: " + maxWidth + "rem)");
    if (!narrow.matches) { dismiss(); return; }
    const origin = document.activeElement;
    const others = [...panel.parentElement!.children].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== panel && el.matches(".past, .chat, .bill"),
    );
    others.forEach(el => { el.inert = true; });
    panel.querySelector<HTMLButtonElement>(".close, .tab")?.focus();
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") dismiss(); };
    const resize = () => dismiss();
    document.addEventListener("keydown", escape);
    narrow.addEventListener("change", resize);
    return () => {
      others.forEach(el => { el.inert = false; });
      document.removeEventListener("keydown", escape);
      narrow.removeEventListener("change", resize);
      if (origin instanceof HTMLElement) origin.focus({ preventScroll: true });
    };
  }, [open, maxWidth]);
  return ref;
}

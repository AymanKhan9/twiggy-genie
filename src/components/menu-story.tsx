"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowRightIcon, CheckIcon, LockKeyIcon, WarningCircleIcon } from "@phosphor-icons/react/ssr";
import { FoodPhoto } from "./food-photo";
import { DishMark } from "./dish-mark";
import { Bowl, Brush, Chilli, Leaves } from "./table-art";
import type { examples } from "@/lib/sift";

const filters = ["Bengaluru menu", "Vegetarian", "No peanuts listed", "Open kitchens", "Spicy, under ₹300"];
const lines = ["Kuch spicy under ₹300", "Make it two", "Thoda less spicy", "Show me the bill"];
type Example = (typeof examples)[number];

// Markers cover the sticky travel. Only the one crossing the viewport centre
// advances the scene. Keyboard and pointer controls work even without pinning.
function useChapter(labels: string[]) {
  const root = useRef<HTMLElement>(null);
  const [step, select] = useState(0);
  useEffect(() => {
    const markers = root.current!.querySelectorAll<HTMLElement>("[data-step]");
    let centre: IntersectionObserver | undefined;
    let pinned: boolean | undefined;
    function watch() {
      centre?.disconnect();
      const moving = Boolean(markers[0]?.offsetHeight);
      // Leave the result visible when the chapter is a static, manual demo.
      if (moving !== pinned) select(moving ? 0 : markers.length - 1);
      pinned = moving;
      if (!moving) return;
      const margin = Math.floor((innerHeight - 2) / 2);
      centre = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.boundingClientRect.height) {
            select(Number((entry.target as HTMLElement).dataset.step));
          }
        }
      }, { rootMargin: '-' + margin + 'px 0px' });
      for (const marker of markers) centre.observe(marker);
    }
    watch();
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    motion.addEventListener("change", watch);
    window.addEventListener("resize", watch);
    return () => {
      centre?.disconnect();
      motion.removeEventListener("change", watch);
      window.removeEventListener("resize", watch);
    };
  }, []);
  const jump = (index: number) => {
    const marker = root.current!.querySelectorAll<HTMLElement>("[data-step]")[index]!;
    if (marker.offsetHeight) marker.scrollIntoView({ block: "center", behavior: "instant" });
    select(index);
  };
  const markers = <div className="milestones" aria-hidden>{labels.map((label,i) => <div key={label} data-step={i} />)}</div>;
  return { root, step, jump, markers };
}

export function MenuStory({ counts, examples }: { counts: number[]; examples: Example[] }) {
  const { root, step, jump, markers } = useChapter(filters);
  const dish = examples[step]!;
  return <section className="sift" id="rules" ref={root} aria-label="How Genie narrows a menu">
    {markers}
    <div className="sift-stage">
      <div>
        <h2>From {counts[0]} dishes<br />to <span>{counts.at(-1)} matches.<Brush /></span></h2>
        <p>Asha wants something spicy under ₹300. She’s vegetarian and allergic to peanuts.</p>
        <ol style={{ "--step": step } as CSSProperties}>{filters.map((label,i) => <li key={label}>
          <button aria-pressed={i === step} onClick={() => jump(i)}>
            <span>{i <= step && <CheckIcon size={18} weight="bold" />}</span>{label}
            <strong>{counts[i]}</strong>
          </button>
        </li>)}</ol>
      </div>
      <figure>
        <div className="turntable" aria-hidden>
          <span className="dial" />
          {examples.map((item, i) => <div className="serving" key={item.name}
            data-position={i === step ? "here" : i < step ? "past" : "next"}>
            <FoodPhoto name={item.name} />
          </div>)}
        </div>
        <figcaption key={dish.name}>
          <DishMark type={dish.type} />
          <div><strong>{dish.name}</strong><small>{dish.restaurant}</small></div>
          ₹{dish.price}
        </figcaption>
      </figure>
    </div>
  </section>;
}

export function OrderStory({ regular, milder, budget }: { regular: Example; milder: Example; budget: number }) {
  const { root, step, jump, markers } = useChapter(lines);
  const dish = step < 2 ? regular : milder;
  const quantity = step === 0 ? 1 : 2;
  const total = dish.price * quantity;
  const over = total > budget;
  const last = step === lines.length - 1;
  const replies = [
    `Kadai Paneer, ₹${regular.price}. It’s a ${regular.spice} out of 5 for spice.`,
    `Two come to ₹${total}. That’s ₹${total - budget} over your budget.`,
    `Switched to the Special. Milder at ${milder.spice}/5, same price.`,
    "Here’s the bill. I’ll wait for your go-ahead.",
  ];
  return <section className="turns" id="bill" ref={root} aria-label="Asha’s example conversation">
    {markers}
    <div className="sequence">
      <Leaves /><Chilli />
      <div>
        <h2>Change your mind<br /><span>mid-order.</span></h2>
        <p className="genie-reply"><Bowl /><span key={step}>{replies[step]}</span></p>
        <ol aria-label="Choose a message from Asha">{lines.map((line, i) => <li key={line}>
          <button aria-pressed={step === i} onClick={() => jump(i)}>
            <ArrowRightIcon size={24} />{line}
          </button>
        </li>)}</ol>
      </div>
      <div className="ticket-frame">
        <div className="ticket">
          <header><h3>{dish.restaurant}</h3><span>Sample bill</span></header>
          <div className="ticket-item" key={dish.name}>
            <div className="portions">
              <FoodPhoto name={dish.name} />
              {quantity === 2 && <FoodPhoto name={dish.name} />}
            </div>
            <div><strong>{dish.name}</strong><span>Spice {dish.spice}/5 · No peanuts listed</span>
              <span>{quantity} × ₹{dish.price}</span></div>
          </div>
          <div className="ticket-delivery"><span>Delivery to City centre</span><span>Free</span></div>
          <div className="ticket-total"><span>Total</span><strong key={total}>₹{total}</strong></div>
          <div role="status" aria-atomic="true">
            <span className="sr-only">{quantity} × {dish.name}, ₹{total}. </span>
            {over ? <p className="over"><WarningCircleIcon />₹{total - budget} over Asha’s ₹{budget} budget. She’ll need to confirm twice.</p>
              : <p><CheckIcon />Within Asha’s ₹{budget} budget.</p>}
            <strong key={step} className={last ? "approval" : undefined}><LockKeyIcon />{last ? "Waiting for Asha’s approval" : "Nothing ordered yet"}</strong>
          </div>
        </div>
      </div>
    </div>
  </section>;
}

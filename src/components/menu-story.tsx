"use client";

import { useEffect, useRef, useState } from "react";
import { CheckIcon } from "@phosphor-icons/react/ssr";
import { FoodPhoto } from "./food-photo";
import { DishMark } from "./dish-mark";

const labels = ["Bengaluru menu", "Vegetarian", "No peanuts listed", "Open kitchens", "Spicy, under ₹300"];
type Example = { name: string; price: number; restaurant: string; type: string };

export function MenuStory({ counts, examples }: { counts: number[]; examples: Example[] }) {
  const root = useRef<HTMLElement>(null);
  const [step, select] = useState(0);
  useEffect(() => {
    const markers = root.current!.querySelectorAll<HTMLElement>("[data-step]");
    // Each marker occupies a fifth of the sticky travel. Read the centre line
    // using a narrow observer root, recomputed on resize.
    let centre: IntersectionObserver;
    function watch() {
      centre?.disconnect();
      const margin = Math.floor((innerHeight - 2) / 2);
      centre = new IntersectionObserver(entries => {
        for (const entry of entries) if (entry.isIntersecting) select(Number((entry.target as HTMLElement).dataset.step));
      }, { rootMargin: '-' + margin + 'px 0px' });
      markers.forEach(marker => centre.observe(marker));
    }
    watch();
    window.addEventListener("resize", watch);
    return () => { centre.disconnect(); window.removeEventListener("resize", watch); };
  }, []);
  const dish = examples[step]!;
  return <section className="sift" id="rules" ref={root} aria-label="How Genie narrows a menu">
    <div className="milestones" aria-hidden>{labels.map((label,i) => <div key={label} data-step={i} />)}</div>
    <div className="sift-stage">
      <div>
        <h2>From {counts[0]} dishes<br /> to {counts.at(-1)} matches.</h2>
        <p>Asha wants something spicy under ₹300. She’s vegetarian and allergic to peanuts.</p>
        <ol>{labels.map((label,i) => <li key={label}>
          <button aria-pressed={i === step} onClick={() => {
            const marker = root.current!.querySelectorAll<HTMLElement>("[data-step]")[i]!;
            if (marker.offsetHeight) marker.scrollIntoView({ block: "center", behavior: "instant" });
            select(i);
          }}>
            <span>{i <= step && <CheckIcon size={18} />}</span>{label}<strong>{counts[i]}</strong>
          </button>
        </li>)}</ol>
      </div>
      <figure key={step}>
        <FoodPhoto name={dish.name} />
        <figcaption><DishMark type={dish.type} /><div><strong>{dish.name}</strong><small>{dish.restaurant}</small></div>₹{dish.price}</figcaption>
      </figure>
    </div>
  </section>;
}

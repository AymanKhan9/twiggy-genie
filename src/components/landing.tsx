import { GithubLogoIcon, LockKeyIcon } from "@phosphor-icons/react/ssr";
import Image from "next/image";
import Link from "next/link";
import type { CSSProperties } from "react";
import { personas } from "@/lib/personas";
import { siftCounts, siftWall } from "@/lib/sift";
import appDark from "../../public/app-dark.webp";
import appLight from "../../public/app-light.webp";
import thali from "../../public/thali.jpg";
import tiffin from "../../public/tiffin.jpg";
import { DishMark } from "./dish-mark";
import { Personas } from "./personas";

const cuts = [
  { title: "dishes on Bengaluru menus.", note: "Asha is hungry and wants something spicy under ₹300." },
  { title: "are vegetarian.", note: "She eats veg, so meat and egg are gone." },
  { title: "have no peanuts.", note: "She is allergic. The server refuses these even if the AI asks for them." },
  { title: "are from open kitchens.", note: "A closed restaurant cannot take an order." },
  { title: "are spicy and under ₹300.", note: "Now Genie picks one and shows her the bill." },
];

const turns = [
  { said: "Kuch spicy under 300", done: "Finds a dish near you and puts it in the cart." },
  { said: "Make it two", done: "Changes the quantity and nothing else." },
  { said: "Swap it for something milder", done: "Finds a gentler dish that still fits your rules." },
  { said: "Haan, order karo", done: "Only now is the order placed." },
];

const command = `claude mcp add --scope user --transport http twiggy \\
  https://twiggy-genie-nu-ten.vercel.app/mcp \\
  --header "Authorization: Bearer YOUR_TOKEN"`;

const stage = (index: number) => ({ "--stage": index }) as CSSProperties;

export function Landing() {
  return (
    <div className="landing">
      <header className="site-nav">
        <Link href="/" className="wordmark">
          Twiggy Genie
        </Link>
        <nav>
          <a href="#rules">How it works</a>
          <a href="#mcp">Connect your AI</a>
        </nav>
        <Link href="/login" className="button">
          Log in
        </Link>
      </header>

      <main>
        <section className="hero">
          <div className="hero-copy">
            <h1>Order dinner by saying it.</h1>
            <p>Genie knows your diet, allergies and budget, and never orders until you say yes.</p>
            <a href="#start" className="button primary">
              Try it now
            </a>
          </div>
          <div className="hero-plate">
            <Image src={thali} alt="A vegetarian thali on a round steel plate, seen from above" priority sizes="(max-width: 56rem) 110vw, 60vw" />
          </div>
        </section>

        <section className="sift" id="rules" aria-label="How Genie narrows a menu">
          <div className="sift-stage">
            <ol className="cuts">
              {cuts.map((cut, index) => (
                <li key={cut.title} style={stage(index)}>
                  <h2>
                    <b>{siftCounts[index]}</b> {cut.title}
                  </h2>
                  <p>{cut.note}</p>
                </li>
              ))}
            </ol>
            <ul className="wall" aria-hidden="true">
              {siftWall.map((dish) => (
                <li key={dish.id} className={dish.removed === 5 ? "kept" : "cut"} style={stage(dish.removed)}>
                  <DishMark type={dish.type} />
                  {dish.name}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="turns">
          <h2>Change your mind as often as you like.</h2>
          <ol>
            {turns.map((turn) => (
              <li key={turn.said}>
                <q>{turn.said}</q>
                <p>{turn.done}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="proof">
          <h2>Nothing happens behind your back.</h2>
          <p>Every search, cart change and refusal is written in the chat. Open any line to see the exact call.</p>
          <picture className="proof-shot">
            <Image className="on-light" src={appLight} alt="Genie finding a spicy dish, with the bill beside the chat" sizes="(max-width: 80rem) 100vw, 76rem" />
            <Image className="on-dark" src={appDark} alt="Genie finding a spicy dish, with the bill beside the chat" sizes="(max-width: 80rem) 100vw, 76rem" />
          </picture>
        </section>

        <section className="mcp" id="mcp">
          <div className="mcp-copy">
            <h2>Already have an AI? Let it order.</h2>
            <p>
              Genie works through eight MCP tools. Your own assistant can use the same ones with a token from your
              account, under the same rules.
            </p>
            <pre>{command}</pre>
          </div>
          <div className="tools">
            <div>
              <h3>Look around</h3>
              <code>search_restaurants</code>
              <code>get_menu</code>
            </div>
            <div>
              <h3>Build the cart</h3>
              <code>add_to_cart</code>
              <code>view_cart</code>
            </div>
            <div className="gate">
              <h3>Order</h3>
              <code>preview_order</code>
              <p>
                <LockKeyIcon size={20} weight="fill" /> Gives a one-time confirmation id. Without it, no order.
              </p>
              <code>place_order</code>
              <code>track_order</code>
              <code>cancel_order</code>
            </div>
          </div>
        </section>

        <section className="start" id="start">
          <Image src={tiffin} alt="Steel tiffin tins filled with biryani, dal and pickle" fill sizes="(max-width: 90rem) 100vw, 86rem" />
          <div>
            <h2>Who&rsquo;s hungry?</h2>
            <p>Pick a person and start ordering. No account needed.</p>
            <Personas personas={personas} />
          </div>
        </section>
      </main>

      <footer className="site-foot">
        <p className="wordmark">Twiggy Genie</p>
        <p>A demo with sample menus. No real food is cooked or charged.</p>
        <a href="https://github.com/AymanKhan9/twiggy-genie">
          <GithubLogoIcon size={20} /> Source on GitHub
        </a>
      </footer>
    </div>
  );
}

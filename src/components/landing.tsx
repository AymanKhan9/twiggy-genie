import { ArrowRightIcon, CaretRightIcon, GithubLogoIcon, LockKeyIcon } from "@phosphor-icons/react/ssr";
import Image from "next/image";
import Link from "next/link";
import { MenuStory } from "./menu-story";
import { FoodPhoto } from "./food-photo";
import { personas } from "@/lib/personas";
import { siftCounts, examples } from "@/lib/sift";
import thali from "../../public/thali.jpg";
import tiffin from "../../public/tiffin.jpg";
import { AgentExample } from "./agent-example";
import { DishMark } from "./dish-mark";
import { Personas } from "./personas";

const turns = [
  ["Kuch spicy under 300", "Genie finds a dish that fits your rules."],
  ["Make it two", "Only the quantity and total change."],
  ["Something milder?", "Genie finds a gentler option and shows the new bill."],
  ["Haan, order karo", "You approve the exact cart before Genie places the order."],
];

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
            <p>Genie knows your diet, allergies and budget. It never orders until you say yes.</p>
            <a href="#start" className="button primary">
              Try it now <ArrowRightIcon size={20} />
            </a>
          </div>
          <div className="hero-plate">
            <Image src={thali} alt="A vegetarian thali on a round steel plate, seen from above" priority sizes="(max-width: 56rem) 110vw, 60vw" />
          </div>
        </section>

        <MenuStory counts={siftCounts} examples={examples} />

        <section className="turns">
          <div className="sequence">
            <h2>Change your mind as often as you like.</h2>
            <ol>{turns.map(([said, done]) => <li key={said}><q>{said}</q><p>{done}</p></li>)}</ol>
          </div>
        </section>

        <section className="proof">
          <h2>Nothing happens behind your back.</h2>
          <p>Check the dish, price and delivery details. Open each step to see what Genie checked for Asha.</p>
          <div className="sample">
            <FoodPhoto name={examples[4]!.name} />
            <div>
              <h3><DishMark type="veg" /> {examples[4]!.name} <span>₹{examples[4]!.price}</span></h3>
              <p>{examples[4]!.restaurant}, Bengaluru</p>
              <details open><summary><CaretRightIcon size={20} />Checked her food rules</summary><p>Vegetarian, with dairy listed. No peanuts listed. Dishes that break her rules are blocked.</p></details>
              <details><summary><CaretRightIcon size={20} />Checked her budget</summary><p>One serving costs ₹{examples[4]!.price} with free delivery. That’s ₹{300 - examples[4]!.price} below her ₹300 request.</p></details>
              <details><summary><CaretRightIcon size={20} />Waiting for her yes</summary><p>Only Asha can approve this bill. Changing the cart means she’ll need to approve it again.</p></details>
            </div>
          </div>
        </section>

        <section className="mcp" id="mcp">
          <div className="mcp-copy">
            <h2>Bring your own AI.</h2>
            <p>
              Use Gemini CLI, Codex, Pi, OpenClaw or another MCP client. Get your personal token in “Connect your AI” after signup.
            </p>
            <AgentExample />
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
                <LockKeyIcon size={20} /> Each order needs a one-time confirmation ID for that exact cart.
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

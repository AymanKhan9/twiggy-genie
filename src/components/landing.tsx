import { ArrowRightIcon, ArrowDownIcon, ArrowUpRightIcon, CaretRightIcon, GithubLogoIcon, LockKeyIcon, PepperIcon, ForkKnifeIcon, ChatCircleIcon } from "@phosphor-icons/react/ssr";
import Image from "next/image";
import Link from "next/link";
import { MenuStory, OrderStory } from "./menu-story";
import { personas } from "@/lib/personas";
import { siftCounts, examples, milder } from "@/lib/sift";
import thali from "../../public/thali.jpg";
import tiffin from "../../public/tiffin.jpg";
import { AgentExample } from "./agent-example";
import { Bowl, Brush, Chilli, DeliveryRoute, Flourish, Leaves } from "./table-art";
import { Personas } from "./personas";
import "../app/landing.css";

const tools = [
  ["Find food", "search_restaurants", "get_menu"],
  ["Change the cart", "add_to_cart", "view_cart"],
  ["Review and approve", "preview_order", "place_order"],
  ["Follow the order", "track_order", "cancel_order"],
];

export function Landing() {
  const chosen = examples[4]!;
  return (
    <div className="landing">
      <header className="site-nav">
        <Link href="/" className="wordmark"><Bowl />Twiggy Genie</Link>
        <nav aria-label="On this page">
          <a href="#rules">How it works</a>
          <a href="#bill">The bill</a>
          <a href="#mcp">Connect your AI</a>
        </nav>
        <Link href="/login" className="button">Log in <ArrowUpRightIcon size={18} /></Link>
      </header>
      <main>
        <div className="spread">
          <section className="hero">
            <div className="cover-copy">
              <h1><span>Order dinner</span><br /><span>by <span>saying it.<Brush /></span></span></h1>
              <p>Chat in English or Hinglish. Genie checks your diet, allergies and budget. It never orders until you say yes.</p>
              <div className="cover-actions">
                <a href="#start" className="button primary">Try Twiggy Genie <ArrowRightIcon size={22} /></a>
                <a href="#rules">Follow an order <ArrowDownIcon size={18} /></a>
              </div>
            </div>
            <div className="cloth" aria-hidden />
            <div className="order-strip" aria-hidden>
              <div>{[0, 1, 2].map(i => <span key={i}>
                <PepperIcon /> Kuch spicy under ₹300 <ForkKnifeIcon /> Make it two
                <ChatCircleIcon /> Thoda less spicy <Bowl /> Show me the bill
              </span>)}</div>
            </div>
          </section>
          <div className="platter-track">
            <div className="platter-pin">
              <div className="platter">
                <Leaves /><Chilli /><Flourish />
                <Image src={thali} alt="A vegetarian thali with rice, dal, roti and sides on a steel plate"
                  preload decoding="sync" sizes="(max-width: 48rem) 84vw, 50vw"
                  placeholder={thali.blurDataURL?.startsWith("data:image/") ? thali.blurDataURL as `data:image/${string}` : "blur"} />
              </div>
            </div>
          </div>
          <MenuStory counts={siftCounts} examples={examples} />
        </div>

        <OrderStory regular={chosen} milder={milder} budget={personas.asha.budget} />

        <section className="proof">
          <div>
            <h2>Nothing happens<br />behind your back.</h2>
            <p>Check what’s in your meal and what it costs. Once you approve, follow it from kitchen to door in chat.</p>
            <DeliveryRoute />
          </div>
          <div className="checks">
            <details open><summary><CaretRightIcon />Diet and allergies</summary>
              <p>Both Kadai Paneer options are vegetarian and list dairy. Neither lists peanuts. Genie blocks dishes that conflict with Asha’s food rules.</p>
            </details>
            <details><summary><CaretRightIcon />Price and delivery</summary>
              <p>₹{chosen.price} with free delivery to City centre, Bengaluru. That’s ₹{300 - chosen.price} below her ₹300 request. Two servings exceed her ₹{personas.asha.budget} budget, so Genie asks twice.</p>
            </details>
            <details><summary><CaretRightIcon />Approval and tracking</summary>
              <p>Only Asha can approve her exact cart. Any edit needs fresh approval. After she orders, she can follow each update in chat and cancel while the kitchen still allows it.</p>
            </details>
            <details><summary><CaretRightIcon />Chat history and food memory</summary>
              <p>Reopen a chat to pick up where you left off. Say “I prefer mild food” to save a preference across chats. Review, delete or pause it in Food memory. Set allergies and other firm limits in your profile.</p>
            </details>
          </div>
        </section>
        <section className="mcp" id="mcp">
          <div className="mcp-copy">
            <h2>Bring your own AI.</h2>
            <p>Use the included chat, sign in to an agent or add your own API key in Connect your AI. To order from another app, connect it to Twiggy over MCP.</p>
            <AgentExample />
          </div>
          <div className="tools">
            <h3>What your agent can do</h3>
            {tools.map(([label, first, second]) => <div key={label}>
              <strong>{label}</strong><span><code>{first}</code><code>{second}</code></span>
            </div>)}
            <p><LockKeyIcon size={20} /> Each order needs a one-time confirmation ID for the exact cart.</p>
          </div>
        </section>
        <section className="start" id="start">
          <Image src={tiffin} alt="Steel tiffin tins filled with biryani, dal and pickle" fill sizes="(max-width: 90rem) 100vw, 86rem" />
          <div>
            <h2>Who&rsquo;s hungry?</h2>
            <p>Pick a profile to try a demo order. No signup or payment.</p>
            <Personas personas={personas} />
          </div>
        </section>
      </main>
      <footer className="site-foot">
        <p className="wordmark"><Bowl />Twiggy Genie</p>
        <p>Sample menus. No real food is cooked or charged.</p>
        <a href="https://github.com/AymanKhan9/twiggy-genie"><GithubLogoIcon size={20} /> Source on GitHub</a>
      </footer>
    </div>
  );
}

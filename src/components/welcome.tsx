"use client";

import Image from "next/image";
import { ArrowRightIcon, CheckIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import thali from "../../public/thali.jpg";
import { Connect } from "./connect";
import { useModelAccounts } from "./model-key";
import { ProfileForm, type ProfileOptions } from "./profile-form";

type Props = { userId: string; name: string; complete: boolean; options: ProfileOptions; result?: string };

export function Welcome({ userId, name, complete, options, result }: Props) {
  const [saved, setSaved] = useState(complete);
  const accounts = useModelAccounts(userId, result === "connected");
  return (
    <main className="welcome">
      <aside>
        <p className="wordmark">Twiggy Genie</p>
        <h1>Welcome, {name.split(" ")[0]}.</h1>
        <ol>
          <li aria-current={!saved ? "step" : undefined}><span>{saved ? <CheckIcon /> : 1}</span> Your food rules</li>
          <li aria-current={saved ? "step" : undefined}><span>2</span> Connect your AI</li>
        </ol>
        <Image src={thali} alt="" priority sizes="40vw" />
      </aside>
      <section className="setup">
        {!saved ? <>
          <h2>What can we serve you?</h2>
          <p>We check your food rules before recommending dishes and again at checkout.</p>
          <ProfileForm options={options} onSaved={() => { setSaved(true); window.scrollTo(0, 0); }} />
        </> : <>
          <h2>Choose how you order</h2>
          <p>Use Twiggy right away, bring your own models or order from an external agent. Switch models in the chat box anytime.</p>
          {result === "failed" && <p role="alert" className="problem">OpenRouter didn’t connect. Try signing in again.</p>}
          {result === "connected" && accounts.account.includes("openrouter") && <p role="status">OpenRouter connected.</p>}
          <a className="button primary" href="/">Start ordering <ArrowRightIcon /></a>
          <Connect accounts={accounts} />
        </>}
      </section>
    </main>
  );
}

import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { Personas } from "@/components/personas";
import { auth } from "@/lib/auth";
import { personas } from "@/lib/personas";
import dosa from "../../../public/dosa.jpg";

export const metadata: Metadata = { title: "Log in to Twiggy Genie" };

export default async function LoginPage() {
  if (await auth.api.getSession({ headers: await headers() })) redirect("/");
  return (
    <main className="login">
      <div className="login-photo">
        <Image src={dosa} alt="A masala dosa with chutneys and sambar on a steel plate" fill priority placeholder="blur" sizes="(max-width: 56rem) 100vw, 45vw" />
      </div>
      <div className="login-body">
        <Link href="/" className="wordmark">
          Twiggy Genie
        </Link>
        <section aria-labelledby="try">
          <h1 id="try">Try it as someone else</h1>
          <p>Three sample people with strict food rules. No account needed.</p>
          <Personas personas={personas} />
        </section>
        <LoginForm />
      </div>
    </main>
  );
}

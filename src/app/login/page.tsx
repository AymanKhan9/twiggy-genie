import type { Metadata } from "next";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { LoginForm } from "@/components/login-form";
import { Personas } from "@/components/personas";
import { CaretDownIcon } from "@phosphor-icons/react/ssr";
import { Bowl, Brush } from "@/components/table-art";
import { auth } from "@/lib/auth";
import { personas } from "@/lib/personas";
import dosa from "../../../public/dosa.jpg";
import "./login.css";

export const metadata: Metadata = { title: "Log in to Twiggy Genie" };

export default async function LoginPage() {
  if (await auth.api.getSession({ headers: await headers() })) redirect("/");
  return (
    <main className="login">
      <div className="login-photo">
        <Image src={dosa} alt="A masala dosa with chutneys and sambar on a steel plate" fill preload placeholder="blur" sizes="(max-width: 56rem) 100vw, 45vw" />
      </div>
      <div className="login-body">
        <Link href="/" className="wordmark">
          <Bowl />Twiggy Genie
        </Link>
        <h1>Who’s <span>hungry?<Brush /></span></h1>
        <LoginForm />
        <details className="login-demo">
          <summary>Try a demo profile <CaretDownIcon size={20} aria-hidden /></summary>
          <Personas personas={personas} />
        </details>
      </div>
    </main>
  );
}

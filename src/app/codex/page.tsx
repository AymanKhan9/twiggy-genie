import { headers } from "next/headers";
import { CodexLinks, Steps } from "@/components/connect";
import { resource } from "@/lib/agent-links";
import { auth } from "@/lib/auth";

export default async function CodexPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  return (
    <main className="agent-consent">
      <a href="/" className="wordmark">Twiggy Genie</a>
      <h1>Codex MCP access</h1>
      <p>This lets Codex use Twiggy tools. To use Codex inside Twiggy, <a href="/">open chat</a> and choose Codex in the model picker.</p>
      {session ? <>
        <p>Signed in as <strong>{session.user.email}</strong></p>
        <CodexLinks />
      </> : <>
        <p>Connect Twiggy to Codex on your computer. Start with search and menus, or choose to allow orders too.</p>
        <Steps app="Codex" token="" url={resource()} />
      </>}
    </main>
  );
}

import { headers } from "next/headers";
import { getProfile } from "@/lib/accounts";
import { parseAuthorization } from "@/lib/agent-links";
import { auth } from "@/lib/auth";
import { canLink } from "@/lib/connections";
import { areasByCity, diets, knownAllergens } from "@/lib/profile";
import { LoginForm } from "@/components/login-form";
import { AgentConsent, FinishProfile } from "@/components/agent-consent";

export default async function Authorize({ searchParams }: { searchParams: Promise<Record<string, string | string[]>> }) {
  const params = parseAuthorization(await searchParams);
  const session = await auth.api.getSession({ headers: await headers() });
  const user = session?.user;
  return (
    <main className="agent-consent">
      <a href="/" className="wordmark">Twiggy Genie</a>
      <h1>Connect Codex</h1>
      {!params ? <p>This request is invalid. Run <code>codex mcp login twiggy</code> to try again.</p>
        : !user ? <>
          <p>Log in to Twiggy to review the connection.</p>
          <LoginForm resumeLink />
        </> : !canLink(user.email) ? <p>Demo accounts cannot stay connected. Log out and use a personal account.</p>
        : !await getProfile(user.id) ? <>
          <p>Save your food rules to continue.</p>
          <FinishProfile options={{ areasByCity, diets: [...diets], allergens: knownAllergens }} />
        </> : <AgentConsent userId={user.id} email={user.email} params={params} />}
    </main>
  );
}

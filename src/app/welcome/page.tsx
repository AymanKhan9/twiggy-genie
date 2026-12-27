import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { getProfile } from "@/lib/accounts";
import { areasByCity, diets, knownAllergens } from "@/lib/profile";
import { Welcome } from "@/components/welcome";

export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ openrouter?: string }> }) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect("/login");
  const profile = await getProfile(session.user.id);
  return <Welcome userId={session.user.id} name={session.user.name} complete={!!profile}
    result={(await searchParams).openrouter}
    options={{ areasByCity, diets: [...diets], allergens: knownAllergens }} />;
}

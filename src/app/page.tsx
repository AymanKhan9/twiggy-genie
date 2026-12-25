import { headers } from "next/headers";
import { Genie } from "@/components/genie";
import { Landing } from "@/components/landing";
import { ProfileSetup } from "@/components/profile-form";
import { getProfile } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { mealTime, suggestionsByMeal } from "@/lib/language";
import { usualDishes, viewCart } from "@/lib/orders";
import { personas } from "@/lib/personas";
import { areasByCity, diets, knownAllergens } from "@/lib/profile";

export default async function Page() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <Landing personas={personas} />;

  const options = { areasByCity, diets: [...diets], allergens: knownAllergens };
  const profile = await getProfile(session.user.id);
  if (!profile) return <ProfileSetup name={session.user.name} options={options} />;

  const [cart, usuals] = await Promise.all([viewCart(profile), usualDishes(profile.userId)]);
  const usual = usuals[0] ? [`My usual ${usuals[0].name}`] : [];
  return (
    <Genie
      profile={profile}
      options={options}
      initialCart={cart}
      suggestions={[...usual, ...suggestionsByMeal[mealTime()], "Order 10 biryanis for the office"]}
    />
  );
}

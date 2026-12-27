import { headers } from "next/headers";
import { Genie, type SavedChat } from "@/components/genie";
import { Landing } from "@/components/landing";
import { ProfileSetup } from "@/components/profile-form";
import { getProfile } from "@/lib/accounts";
import { auth } from "@/lib/auth";
import { getChat, listChats } from "@/lib/chats";
import { mealTime, suggestionsByMeal } from "@/lib/language";
import { usualDishes, viewCart } from "@/lib/orders";
import { areasByCity, diets, knownAllergens } from "@/lib/profile";

const uuid = /^[0-9a-f-]{36}$/;

type Props = { searchParams: Promise<{ chat?: string | string[] }> };

export default async function Page({ searchParams }: Props) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return <Landing />;

  const options = { areasByCity, diets: [...diets], allergens: knownAllergens };
  const profile = await getProfile(session.user.id);
  if (!profile) return <ProfileSetup userId={session.user.id} name={session.user.name} options={options} />;

  const { chat } = await searchParams;
  const [cart, usuals, chats, opened] = await Promise.all([
    viewCart(profile),
    usualDishes(profile.userId),
    listChats(profile.userId),
    typeof chat === "string" && uuid.test(chat) ? getChat(profile.userId, chat).catch(() => undefined) : undefined,
  ]);
  const usual = usuals[0] ? [`My usual ${usuals[0].name}`] : [];
  return (
    <Genie
      profile={profile}
      options={options}
      initialCart={cart}
      initialChats={chats}
      initialChat={(opened as SavedChat | undefined) ?? { id: crypto.randomUUID(), messages: [] }}
      suggestions={[...usual, ...suggestionsByMeal[mealTime()], "Order 10 biryanis for the office"]}
    />
  );
}

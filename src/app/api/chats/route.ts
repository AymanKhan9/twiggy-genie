import { requireProfile } from "@/lib/auth";
import { listChats } from "@/lib/chats";
import { route } from "@/lib/http";

export const GET = route(async (request) => listChats((await requireProfile(request.headers)).userId));

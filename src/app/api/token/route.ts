import { getProfile, issueToken } from "@/lib/accounts";
import { sessionUser } from "@/lib/auth";
import { RuleError } from "@/lib/errors";
import { route } from "@/lib/http";

const THIRTY_DAYS = 30 * 24 * 60;

export const POST = route(async (request) => {
  const user = await sessionUser(request.headers);
  if (!(await getProfile(user.id))) throw new RuleError("PROFILE_REQUIRED", "Complete your profile first.");
  return { token: await issueToken(user.id, THIRTY_DAYS) };
});

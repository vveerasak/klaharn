import { ApiError, ok, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getProfile } from "@/lib/repositories/reference.repo";

/**
 * GET /api/v1/session — resolve the current signed-in user.
 * getProfile throws NOT_FOUND when the profile is unseeded; we treat ONLY that
 * as an anonymous session ({ user: null }). Any other error (e.g. a DB failure)
 * propagates so route() surfaces a real 500 instead of masking it.
 */
export const GET = route(async () => {
  const meId = await getCurrentUserId();
  let user: Awaited<ReturnType<typeof getProfile>> | null = null;
  if (meId) {
    try {
      user = await getProfile(meId);
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) user = null;
      else throw e;
    }
  }
  return ok({ user, meId });
});

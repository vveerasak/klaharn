import { ok, route } from "@/lib/api/respond";
import { getTripInviteHeader } from "@/lib/repositories/trips.repo";

/**
 * GET /api/v1/trips/:tripId/invite-header — PUBLIC (no session). Minimal context
 * for a share link: kind/name/icon/inviter. No roster or amounts, so it's safe
 * to show on the pre-login screen. The full roster (`/preview`) needs a session.
 */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  return ok(await getTripInviteHeader(tripId));
});

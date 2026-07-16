import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { getTripPreview } from "@/lib/repositories/trips.repo";

/**
 * GET /api/v1/trips/:tripId/preview — join-screen data (identity + members).
 * Requires a session but NOT membership: this is what an invited guest reads to
 * pick who they are before joining. The full trip (`GET /trips/:id`) is gated.
 */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await getTripPreview(tripId, meId));
});

import { notFound, ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { getInvite } from "@/lib/repositories/invites.repo";
import { requireTripOwner } from "@/lib/repositories/trips.repo";

/**
 * POST /api/v1/trips/:tripId/invites/:inviteId/resend — re-send an invite.
 * v1 stub: returns the invite so the client can re-share the link. Owner only,
 * and the invite must belong to this trip (no cross-trip token disclosure).
 */
export const POST = route(async (_req, ctx) => {
  const { tripId, inviteId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  const invite = await getInvite(inviteId);
  if (!invite || invite.tripId !== tripId) throw notFound("Invite not found");
  return ok(invite);
});

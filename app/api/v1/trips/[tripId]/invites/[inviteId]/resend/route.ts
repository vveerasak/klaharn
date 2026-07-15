import { ok, route } from "@/lib/api/respond";
import { getInvite } from "@/lib/repositories/invites.repo";

/**
 * POST /api/v1/trips/:tripId/invites/:inviteId/resend — re-send an invite.
 * v1 stub: returns the invite so the client can re-share the link.
 * TODO: dispatch the invite email/notification once messaging lands.
 */
export const POST = route(async (_req, ctx) => {
  const { inviteId } = await ctx.params;
  const invite = await getInvite(inviteId);
  return ok(invite);
});

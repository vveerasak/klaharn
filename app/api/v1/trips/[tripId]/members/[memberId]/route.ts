import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { updateTripMember } from "@/lib/contracts/trips";
import { removeMember, updateMember } from "@/lib/repositories/trips.repo";

/** PATCH /api/v1/trips/:tripId/members/:memberId — edit a member. */
export const PATCH = route(async (req, ctx) => {
  const { tripId, memberId } = await ctx.params;
  const meId = await getCurrentUserId();
  const body = updateTripMember.parse(await readJson(req));
  return ok(await updateMember(tripId, memberId, body, meId));
});

/**
 * DELETE /api/v1/trips/:tripId/members/:memberId — remove a member.
 * 409 CANNOT_REMOVE_OWNER for the owner, 409 PAYER_IN_USE if they paid an expense.
 */
export const DELETE = route(async (_req, ctx) => {
  const { tripId, memberId } = await ctx.params;
  await removeMember(tripId, memberId);
  return noContent();
});

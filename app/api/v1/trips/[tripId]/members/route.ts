import { created, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { addTripMember } from "@/lib/contracts/trips";
import { addMember, listMembers, requireTripMember } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId/members — members in creation order (members only;
 *  the join screen uses the un-gated `/preview` instead). */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const data = await listMembers(tripId, meId);
  return ok({ data });
});

/**
 * POST /api/v1/trips/:tripId/members — the owner pre-adds a placeholder member;
 * anyone else adds themselves (row linked to their profile). Requires a session.
 */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  const body = addTripMember.parse(await readJson(req));
  return created(await addMember(tripId, body, meId));
});

import { created, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { addTripMember } from "@/lib/contracts/trips";
import { addMember, listMembers } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId/members — members in creation order. */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await getCurrentUserId();
  const data = await listMembers(tripId, meId);
  return ok({ data });
});

/** POST /api/v1/trips/:tripId/members — add a member (defaults to pending). */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await getCurrentUserId();
  const body = addTripMember.parse(await readJson(req));
  return created(await addMember(tripId, body, meId));
});

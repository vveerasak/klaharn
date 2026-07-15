import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { updateTrip as updateTripSchema } from "@/lib/contracts/trips";
import { deleteTrip, getTrip, updateTrip } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId — full trip DTO (members, expenses, balances). */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await getCurrentUserId();
  return ok(await getTrip(tripId, meId));
});

/** PATCH /api/v1/trips/:tripId — update core trip fields. */
export const PATCH = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await getCurrentUserId();
  const body = updateTripSchema.parse(await readJson(req));
  return ok(await updateTrip(tripId, body, meId));
});

/** DELETE /api/v1/trips/:tripId — soft delete. */
export const DELETE = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  // TODO(authz): require owner once auth lands.
  await deleteTrip(tripId);
  return noContent();
});

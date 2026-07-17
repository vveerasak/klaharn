import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateTrip as updateTripSchema } from "@/lib/contracts/trips";
import { deleteTrip, getTrip, requireTripOwner, updateTrip } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId — full trip DTO (members, expenses, balances). Members only. */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  // getTrip authorizes membership from the context it loads (no separate guard).
  return ok(await getTrip(tripId, meId));
});

/** PATCH /api/v1/trips/:tripId — update core trip fields (owner only). */
export const PATCH = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  const body = updateTripSchema.parse(await readJson(req));
  return ok(await updateTrip(tripId, body, meId));
});

/** DELETE /api/v1/trips/:tripId — soft delete (owner only). */
export const DELETE = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  await deleteTrip(tripId);
  return noContent();
});

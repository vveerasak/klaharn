import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { removeCurrency, requireTripOwner } from "@/lib/repositories/trips.repo";

/**
 * DELETE /api/v1/trips/:tripId/currencies/:code — remove a currency.
 * 409 LAST_CURRENCY if it's the only one, 409 CURRENCY_IN_USE if an expense
 * uses it; reassigns the base currency when the removed one was the base.
 * Returns the updated trip.
 */
export const DELETE = route(async (_req, ctx) => {
  const { tripId, code } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  return ok(await removeCurrency(tripId, code.toUpperCase(), meId));
});

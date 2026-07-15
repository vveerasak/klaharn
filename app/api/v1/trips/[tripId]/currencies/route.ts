import { ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { addTripCurrency } from "@/lib/contracts/trips";
import { addCurrency, listTripCurrencies } from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId/currencies — the trip's currency codes. */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const data = await listTripCurrencies(tripId);
  return ok({ data });
});

/** POST /api/v1/trips/:tripId/currencies — add a currency; returns the trip. */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await getCurrentUserId();
  const { currency } = addTripCurrency.parse(await readJson(req));
  return ok(await addCurrency(tripId, currency, meId));
});

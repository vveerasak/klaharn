import { ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { addTripCurrency } from "@/lib/contracts/trips";
import {
  addCurrency,
  listTripCurrencies,
  requireTripMember,
  requireTripOwner,
} from "@/lib/repositories/trips.repo";

/** GET /api/v1/trips/:tripId/currencies — the trip's currency codes (members only). */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const data = await listTripCurrencies(tripId);
  return ok({ data });
});

/** POST /api/v1/trips/:tripId/currencies — add a currency; returns the trip. */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripOwner(tripId, meId);
  const { currency } = addTripCurrency.parse(await readJson(req));
  return ok(await addCurrency(tripId, currency, meId));
});

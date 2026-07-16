import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { listSettlements } from "@/lib/repositories/settlements.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const { currency, balances } = await listSettlements(tripId);
  return ok({ currency, balances });
});

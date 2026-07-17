import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { listSettlements } from "@/lib/repositories/settlements.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  const { currency, balances } = await listSettlements(tripId, meId);
  return ok({ currency, balances });
});

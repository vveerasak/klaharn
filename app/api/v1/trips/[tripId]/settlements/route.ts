import { ok, route } from "@/lib/api/respond";
import { listSettlements } from "@/lib/repositories/settlements.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const { currency, allSettled, transfers } = await listSettlements(tripId);
  return ok({ currency, allSettled, transfers });
});

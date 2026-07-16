import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { breakdown } from "@/lib/repositories/expenses.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  return ok(await breakdown(tripId, expenseId));
});

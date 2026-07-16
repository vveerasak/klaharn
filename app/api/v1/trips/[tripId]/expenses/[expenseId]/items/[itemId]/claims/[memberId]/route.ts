import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { setClaim } from "@/lib/repositories/expenses.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

export const PUT = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  return ok(await setClaim(tripId, expenseId, itemId, memberId, true));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  return ok(await setClaim(tripId, expenseId, itemId, memberId, false));
});

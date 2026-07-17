import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { setClaim } from "@/lib/repositories/expenses.repo";

export const PUT = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await setClaim(tripId, expenseId, itemId, memberId, true, meId));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await setClaim(tripId, expenseId, itemId, memberId, false, meId));
});

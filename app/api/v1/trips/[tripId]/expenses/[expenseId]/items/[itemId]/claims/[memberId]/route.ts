import { ok, route } from "@/lib/api/respond";
import { setClaim } from "@/lib/repositories/expenses.repo";

export const PUT = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  return ok(await setClaim(tripId, expenseId, itemId, memberId, true));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  return ok(await setClaim(tripId, expenseId, itemId, memberId, false));
});

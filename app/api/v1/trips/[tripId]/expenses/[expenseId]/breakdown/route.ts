import { ok, route } from "@/lib/api/respond";
import { breakdown } from "@/lib/repositories/expenses.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  return ok(await breakdown(tripId, expenseId));
});

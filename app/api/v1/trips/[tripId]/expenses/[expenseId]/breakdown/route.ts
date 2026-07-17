import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { breakdown } from "@/lib/repositories/expenses.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await breakdown(tripId, expenseId, meId));
});

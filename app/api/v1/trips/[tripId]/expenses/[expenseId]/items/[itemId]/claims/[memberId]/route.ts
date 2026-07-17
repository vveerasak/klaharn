import { noContent, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { setClaim } from "@/lib/repositories/expenses.repo";

/** PUT — claim. 204: the client toggles optimistically and drives the split locally. */
export const PUT = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  const meId = await requireUserId();
  await setClaim(tripId, expenseId, itemId, memberId, true, meId);
  return noContent();
});

/** DELETE — un-claim. 204 (see PUT). */
export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId, memberId } = await ctx.params;
  const meId = await requireUserId();
  await setClaim(tripId, expenseId, itemId, memberId, false, meId);
  return noContent();
});

import { ok, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { getBill, setClaim } from "@/lib/repositories/bills.repo";

/** PUT /api/v1/bills/:billId/items/:itemId/claims/:memberId — claim the item. */
export const PUT = route(async (_req, ctx) => {
  const { billId, itemId, memberId } = await ctx.params;
  const meId = await getCurrentUserId();
  await setClaim(billId, itemId, memberId, true);
  return ok(await getBill(billId, meId));
});

/** DELETE /api/v1/bills/:billId/items/:itemId/claims/:memberId — un-claim the item. */
export const DELETE = route(async (_req, ctx) => {
  const { billId, itemId, memberId } = await ctx.params;
  const meId = await getCurrentUserId();
  await setClaim(billId, itemId, memberId, false);
  return ok(await getBill(billId, meId));
});

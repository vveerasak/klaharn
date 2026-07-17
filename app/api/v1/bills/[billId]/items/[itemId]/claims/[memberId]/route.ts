import { noContent, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { setClaim } from "@/lib/repositories/bills.repo";

/**
 * PUT /api/v1/bills/:billId/items/:itemId/claims/:memberId — claim (signed-in
 * participant). Returns 204: the client toggles claims optimistically and drives
 * the breakdown locally, so it never reads a bill body back per tap.
 */
export const PUT = route(async (_req, ctx) => {
  const { billId, itemId, memberId } = await ctx.params;
  await requireUserId();
  await setClaim(billId, itemId, memberId, true);
  return noContent();
});

/** DELETE — un-claim (signed-in participant). Returns 204 (see PUT). */
export const DELETE = route(async (_req, ctx) => {
  const { billId, itemId, memberId } = await ctx.params;
  await requireUserId();
  await setClaim(billId, itemId, memberId, false);
  return noContent();
});

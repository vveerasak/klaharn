import { ok, route } from "@/lib/api/respond";
import { getBillInviteHeader } from "@/lib/repositories/bills.repo";

/**
 * GET /api/v1/bills/:billId/invite-header — PUBLIC (no session). Minimal context
 * for a share link: kind/name/icon/inviter. No items or amounts.
 */
export const GET = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  return ok(await getBillInviteHeader(billId));
});

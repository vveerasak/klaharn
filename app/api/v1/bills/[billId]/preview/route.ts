import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { getBillPreview } from "@/lib/repositories/bills.repo";

/**
 * GET /api/v1/bills/:billId/preview — join-screen data (identity + members).
 * Requires a session but NOT membership (share link = capability). The full
 * bill (`GET /bills/:id`) is owner/member-gated.
 */
export const GET = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await getBillPreview(billId, meId));
});

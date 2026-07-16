import { created, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { createShare, requireBillOwner } from "@/lib/repositories/bills.repo";

/** POST /api/v1/bills/:billId/share — mint a shareable guest link (owner only). */
export const POST = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  await requireBillOwner(billId, meId);
  return created(await createShare(billId, meId));
});

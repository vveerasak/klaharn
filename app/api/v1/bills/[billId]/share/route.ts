import { created, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { createShare } from "@/lib/repositories/bills.repo";

/** POST /api/v1/bills/:billId/share — mint a shareable guest link. */
export const POST = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await getCurrentUserId();
  return created(await createShare(billId, meId));
});

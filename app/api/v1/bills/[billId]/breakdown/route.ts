import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { breakdown } from "@/lib/repositories/bills.repo";

/** GET /api/v1/bills/:billId/breakdown — authoritative receipt computation (owner/members). */
export const GET = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await breakdown(billId, meId));
});

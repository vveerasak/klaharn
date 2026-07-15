import { ok, route } from "@/lib/api/respond";
import { breakdown } from "@/lib/repositories/bills.repo";

/** GET /api/v1/bills/:billId/breakdown — authoritative receipt computation. */
export const GET = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  return ok(await breakdown(billId));
});

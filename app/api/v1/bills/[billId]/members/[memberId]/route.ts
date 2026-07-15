import { noContent, route } from "@/lib/api/respond";
import { removeMember } from "@/lib/repositories/bills.repo";

/** DELETE /api/v1/bills/:billId/members/:memberId — remove a member (409 if payer). */
export const DELETE = route(async (_req, ctx) => {
  const { billId, memberId } = await ctx.params;
  await removeMember(billId, memberId);
  return noContent();
});

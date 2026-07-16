import { created, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { addBillMember } from "@/lib/contracts/bills";
import { addMember } from "@/lib/repositories/bills.repo";

/**
 * POST /api/v1/bills/:billId/members — the owner pre-adds a placeholder member;
 * anyone else adds themselves (row linked to their profile). Requires a session.
 */
export const POST = route(async (req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  const body = addBillMember.parse(await readJson(req));
  return created(await addMember(billId, body, meId));
});

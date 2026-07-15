import { created, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { addBillMember } from "@/lib/contracts/bills";
import { addMember } from "@/lib/repositories/bills.repo";

/** POST /api/v1/bills/:billId/members — add a member to the bill. */
export const POST = route(async (req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await getCurrentUserId();
  const body = addBillMember.parse(await readJson(req));
  return created(await addMember(billId, body, meId));
});

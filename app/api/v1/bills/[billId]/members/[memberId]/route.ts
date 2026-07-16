import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateTripMember } from "@/lib/contracts/trips";
import { removeMember, requireBillOwner, updateBillMember } from "@/lib/repositories/bills.repo";

/**
 * PATCH /api/v1/bills/:billId/members/:memberId — owner edits a member; anyone
 * else may only CLAIM an unclaimed member as themselves (the eat "นี่คือฉัน"
 * pick), which links the row to their profile so they become a real member.
 */
export const PATCH = route(async (req, ctx) => {
  const { billId, memberId } = await ctx.params;
  const meId = await requireUserId();
  const body = updateTripMember.parse(await readJson(req));
  return ok(await updateBillMember(billId, memberId, body, meId));
});

/** DELETE /api/v1/bills/:billId/members/:memberId — remove a member (owner only; 409 if payer). */
export const DELETE = route(async (_req, ctx) => {
  const { billId, memberId } = await ctx.params;
  const meId = await requireUserId();
  await requireBillOwner(billId, meId);
  await removeMember(billId, memberId);
  return noContent();
});

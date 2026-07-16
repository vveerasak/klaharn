import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateBill as updateBillSchema } from "@/lib/contracts/bills";
import {
  deleteBill,
  getBill,
  requireBillAccess,
  requireBillOwner,
  updateBill,
} from "@/lib/repositories/bills.repo";

/** GET /api/v1/bills/:billId — full bill DTO (members, items, breakdown). Owner/members only. */
export const GET = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  await requireBillAccess(billId, meId);
  return ok(await getBill(billId, meId));
});

/** PATCH /api/v1/bills/:billId — update name/icon/payer/receipt (owner only). */
export const PATCH = route(async (req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  await requireBillOwner(billId, meId);
  const body = updateBillSchema.parse(await readJson(req));
  return ok(await updateBill(billId, body, meId));
});

/** DELETE /api/v1/bills/:billId — soft delete (owner only). */
export const DELETE = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await requireUserId();
  await requireBillOwner(billId, meId);
  await deleteBill(billId);
  return noContent();
});

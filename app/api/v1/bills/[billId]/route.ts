import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { getCurrentUserId } from "@/lib/auth/current-user";
import { updateBill as updateBillSchema } from "@/lib/contracts/bills";
import { deleteBill, getBill, updateBill } from "@/lib/repositories/bills.repo";

/** GET /api/v1/bills/:billId — full bill DTO (members, items, breakdown). */
export const GET = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await getCurrentUserId();
  return ok(await getBill(billId, meId));
});

/** PATCH /api/v1/bills/:billId — update name/icon/payer/receipt adjustments. */
export const PATCH = route(async (req, ctx) => {
  const { billId } = await ctx.params;
  const meId = await getCurrentUserId();
  const body = updateBillSchema.parse(await readJson(req));
  return ok(await updateBill(billId, body, meId));
});

/** DELETE /api/v1/bills/:billId — soft delete. */
export const DELETE = route(async (_req, ctx) => {
  const { billId } = await ctx.params;
  await deleteBill(billId);
  return noContent();
});

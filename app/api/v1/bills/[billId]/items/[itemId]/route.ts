import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateBillItem } from "@/lib/contracts/bills";
import { deleteItem, updateItem } from "@/lib/repositories/bills.repo";

/** PATCH /api/v1/bills/:billId/items/:itemId — edit an item (any signed-in participant). */
export const PATCH = route(async (req, ctx) => {
  const { billId, itemId } = await ctx.params;
  await requireUserId();
  const body = updateBillItem.parse(await readJson(req));
  return ok(await updateItem(billId, itemId, body));
});

/** DELETE /api/v1/bills/:billId/items/:itemId — remove an item (any signed-in participant). */
export const DELETE = route(async (_req, ctx) => {
  const { billId, itemId } = await ctx.params;
  await requireUserId();
  await deleteItem(billId, itemId);
  return noContent();
});

import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { updateBillItem } from "@/lib/contracts/bills";
import { deleteItem, updateItem } from "@/lib/repositories/bills.repo";

/** PATCH /api/v1/bills/:billId/items/:itemId — edit an item. */
export const PATCH = route(async (req, ctx) => {
  const { billId, itemId } = await ctx.params;
  const body = updateBillItem.parse(await readJson(req));
  return ok(await updateItem(billId, itemId, body));
});

/** DELETE /api/v1/bills/:billId/items/:itemId — remove an item. */
export const DELETE = route(async (_req, ctx) => {
  const { billId, itemId } = await ctx.params;
  await deleteItem(billId, itemId);
  return noContent();
});

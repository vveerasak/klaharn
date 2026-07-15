import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { updateItem as updateItemSchema } from "@/lib/contracts/expenses";
import { deleteItem, updateItem } from "@/lib/repositories/expenses.repo";

export const PATCH = route(async (req, ctx) => {
  const { tripId, expenseId, itemId } = await ctx.params;
  const body = updateItemSchema.parse(await readJson(req));
  return ok(await updateItem(tripId, expenseId, itemId, body));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId } = await ctx.params;
  await deleteItem(tripId, expenseId, itemId);
  return noContent();
});

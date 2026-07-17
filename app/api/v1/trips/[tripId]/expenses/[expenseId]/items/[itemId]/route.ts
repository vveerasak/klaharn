import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateItem as updateItemSchema } from "@/lib/contracts/expenses";
import { deleteItem, updateItem } from "@/lib/repositories/expenses.repo";

export const PATCH = route(async (req, ctx) => {
  const { tripId, expenseId, itemId } = await ctx.params;
  const meId = await requireUserId();
  const body = updateItemSchema.parse(await readJson(req));
  return ok(await updateItem(tripId, expenseId, itemId, body, meId));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId, itemId } = await ctx.params;
  const meId = await requireUserId();
  await deleteItem(tripId, expenseId, itemId, meId);
  return noContent();
});

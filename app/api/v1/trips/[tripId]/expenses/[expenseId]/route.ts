import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateExpense as updateExpenseSchema } from "@/lib/contracts/expenses";
import { deleteExpense, getExpense, updateExpense } from "@/lib/repositories/expenses.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await getExpense(tripId, expenseId, meId));
});

export const PATCH = route(async (req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  const body = updateExpenseSchema.parse(await readJson(req));
  return ok(await updateExpense(tripId, expenseId, body, meId));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  await deleteExpense(tripId, expenseId, meId);
  return noContent();
});

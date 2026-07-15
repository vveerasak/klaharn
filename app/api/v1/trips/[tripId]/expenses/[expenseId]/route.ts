import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { updateExpense as updateExpenseSchema } from "@/lib/contracts/expenses";
import { deleteExpense, getExpense, updateExpense } from "@/lib/repositories/expenses.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  return ok(await getExpense(tripId, expenseId));
});

export const PATCH = route(async (req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const body = updateExpenseSchema.parse(await readJson(req));
  return ok(await updateExpense(tripId, expenseId, body));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  await deleteExpense(tripId, expenseId);
  return noContent();
});

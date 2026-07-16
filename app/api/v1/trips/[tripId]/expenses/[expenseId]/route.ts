import { noContent, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { updateExpense as updateExpenseSchema } from "@/lib/contracts/expenses";
import { deleteExpense, getExpense, updateExpense } from "@/lib/repositories/expenses.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  return ok(await getExpense(tripId, expenseId));
});

export const PATCH = route(async (req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const body = updateExpenseSchema.parse(await readJson(req));
  return ok(await updateExpense(tripId, expenseId, body));
});

export const DELETE = route(async (_req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  await deleteExpense(tripId, expenseId);
  return noContent();
});

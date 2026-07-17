import { created, ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { createExpense as createExpenseSchema } from "@/lib/contracts/expenses";
import { createExpense } from "@/lib/repositories/expenses.repo";
import { getTrip } from "@/lib/repositories/trips.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  // getTrip authorizes + loads once; the expense list is a projection of its DTO.
  return ok((await getTrip(tripId, meId)).expenses);
});

export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  const body = createExpenseSchema.parse(await readJson(req));
  return created(await createExpense(tripId, body, meId));
});

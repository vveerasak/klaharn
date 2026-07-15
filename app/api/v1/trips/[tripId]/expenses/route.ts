import { created, notFound, ok, readJson, route } from "@/lib/api/respond";
import { createExpense as createExpenseSchema } from "@/lib/contracts/expenses";
import { loadTrip, toTripDTO } from "@/lib/repositories/assemble";
import { createExpense } from "@/lib/repositories/expenses.repo";

export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const trip = await loadTrip(tripId);
  if (!trip) throw notFound("Trip not found");
  return ok(toTripDTO(trip, null).expenses);
});

export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const body = createExpenseSchema.parse(await readJson(req));
  return created(await createExpense(tripId, body));
});

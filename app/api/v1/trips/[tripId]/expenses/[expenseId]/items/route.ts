import { created, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { itemInput } from "@/lib/contracts/expenses";
import { addItem } from "@/lib/repositories/expenses.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

export const POST = route(async (req, ctx) => {
  const { tripId, expenseId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const body = itemInput.parse(await readJson(req));
  return created(await addItem(tripId, expenseId, body));
});

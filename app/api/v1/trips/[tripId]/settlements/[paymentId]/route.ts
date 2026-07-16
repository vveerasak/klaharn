import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { deletePayment } from "@/lib/repositories/settlements.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

/** DELETE — undo one recorded repayment. Members only. */
export const DELETE = route(async (_req, ctx) => {
  const { tripId, paymentId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  return ok(await deletePayment(tripId, paymentId));
});

import { ok, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { deletePayment } from "@/lib/repositories/settlements.repo";

/** DELETE — undo one recorded repayment. Members only. */
export const DELETE = route(async (_req, ctx) => {
  const { tripId, paymentId } = await ctx.params;
  const meId = await requireUserId();
  return ok(await deletePayment(tripId, paymentId, meId));
});

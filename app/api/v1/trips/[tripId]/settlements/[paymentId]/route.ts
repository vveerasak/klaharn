import { ok, route } from "@/lib/api/respond";
import { deletePayment } from "@/lib/repositories/settlements.repo";

/** DELETE — undo one recorded repayment. */
export const DELETE = route(async (_req, ctx) => {
  const { tripId, paymentId } = await ctx.params;
  return ok(await deletePayment(tripId, paymentId));
});

import { ok, readJson, route } from "@/lib/api/respond";
import { recordPayment as recordPaymentSchema } from "@/lib/contracts/settlements";
import { listSettlements, recordPayment } from "@/lib/repositories/settlements.repo";

/** GET — balances, remaining transfers, and the repayment history. */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const { currency, allSettled, balances, transfers, payments } = await listSettlements(tripId);
  return ok({ currency, allSettled, balances, transfers, payments });
});

/** POST — record a repayment (full or partial). */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const body = recordPaymentSchema.parse(await readJson(req));
  return ok(await recordPayment(tripId, body));
});

import { ok, readJson, route } from "@/lib/api/respond";
import { requireUserId } from "@/lib/auth/current-user";
import { recordPayment as recordPaymentSchema } from "@/lib/contracts/settlements";
import { listSettlements, recordPayment } from "@/lib/repositories/settlements.repo";
import { requireTripMember } from "@/lib/repositories/trips.repo";

/** GET — balances, remaining transfers, and the repayment history (members only). */
export const GET = route(async (_req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const { currency, allSettled, balances, transfers, payments } = await listSettlements(tripId);
  return ok({ currency, allSettled, balances, transfers, payments });
});

/** POST — record a repayment (full or partial). Members only. */
export const POST = route(async (req, ctx) => {
  const { tripId } = await ctx.params;
  const meId = await requireUserId();
  await requireTripMember(tripId, meId);
  const body = recordPaymentSchema.parse(await readJson(req));
  return ok(await recordPayment(tripId, body));
});

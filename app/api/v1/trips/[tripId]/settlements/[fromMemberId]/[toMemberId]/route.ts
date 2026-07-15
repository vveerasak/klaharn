import { z } from "zod";
import { ok, readJson, route } from "@/lib/api/respond";
import { minorUnit } from "@/lib/contracts/common";
import { listSettlements, toggleSettle } from "@/lib/repositories/settlements.repo";

const settleBody = z.object({
  settled: z.boolean(),
  amountMinor: minorUnit.optional(),
});

export const PUT = route(async (req, ctx) => {
  const { tripId, fromMemberId, toMemberId } = await ctx.params;
  const body = settleBody.parse(await readJson(req));

  // Resolve the trip base currency and, when the client omits an amount, snapshot
  // the current computed transfer for this pair.
  const list = await listSettlements(tripId);
  const amountMinor =
    body.amountMinor != null
      ? BigInt(body.amountMinor)
      : (list.transfers.find((t) => t.fromMemberId === fromMemberId && t.toMemberId === toMemberId)
          ?.amountMinor ?? 0n);

  const result = await toggleSettle(
    tripId,
    fromMemberId,
    toMemberId,
    body.settled,
    amountMinor,
    list.currency,
  );
  return ok(result);
});

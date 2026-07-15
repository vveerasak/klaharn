import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { notFound } from "@/lib/api/respond";
import { convertMinorWith } from "@/lib/money";
import { todayFxDay } from "@/lib/fx/day";
import type { CurrencyCode } from "@/lib/types";
import type { RecordPayment } from "@/lib/contracts/settlements";
import { loadTrip, toTripDTO } from "./assemble";
import { resolveRateScaled } from "./reference.repo";

/**
 * Settlement repository. The transfer SET is always recomputed from expenses
 * NET of recorded repayments (`transfersMinor` sees `settlement_payments` via
 * `toTripDTO`). The `settlement_payments` ledger is the source of truth for who
 * has paid whom; the old settle toggle is gone.
 */

async function requireTrip(tripId: string) {
  const ctx = await loadTrip(tripId);
  if (!ctx) throw notFound("Trip not found");
  return ctx;
}

/** Computed balances, remaining transfers, and the repayment history. */
export async function listSettlements(tripId: string) {
  const ctx = await requireTrip(tripId);
  const { computed } = toTripDTO(ctx, null);
  return {
    currency: computed.currency,
    allSettled: computed.allSettled,
    balances: computed.balances,
    transfers: computed.transfers,
    payments: computed.payments,
  };
}

/**
 * Record one repayment. Converts the raw paid amount into the trip base
 * currency using the rate-of-the-day (snapshot in `fx_rate_scaled`).
 */
export async function recordPayment(tripId: string, input: RecordPayment) {
  const ctx = await requireTrip(tripId);
  if (!ctx.members.some((m) => m.id === input.fromMemberId)) throw notFound("Member not found");
  if (!ctx.members.some((m) => m.id === input.toMemberId)) throw notFound("Member not found");

  const base = ctx.trip.baseCurrencyCode as CurrencyCode;
  const cur = input.currency as CurrencyCode;
  const today = todayFxDay();
  const srcRate = await resolveRateScaled(cur, today);
  const baseRate = await resolveRateScaled(base, today);
  const raw = BigInt(input.rawAmountMinor);
  const amountMinor = convertMinorWith(raw, cur, base, srcRate, baseRate);

  await db.insert(s.settlementPayments).values({
    tripId,
    fromMemberId: input.fromMemberId,
    toMemberId: input.toMemberId,
    amountMinor,
    currencyCode: cur,
    rawAmountMinor: raw,
    fxRateScaled: cur === base ? null : srcRate,
    note: input.note ?? null,
  });

  return listSettlements(tripId);
}

/** Delete one recorded repayment (undo). 404 if it isn't part of this trip. */
export async function deletePayment(tripId: string, paymentId: string) {
  await requireTrip(tripId);
  const deleted = await db
    .delete(s.settlementPayments)
    .where(and(eq(s.settlementPayments.id, paymentId), eq(s.settlementPayments.tripId, tripId)))
    .returning({ id: s.settlementPayments.id });
  if (!deleted.length) throw notFound("Payment not found");
  return listSettlements(tripId);
}

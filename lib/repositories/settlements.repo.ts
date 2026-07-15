import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { notFound } from "@/lib/api/respond";
import { loadTrip, toTripDTO } from "./assemble";

/**
 * Settlement repository. The transfer SET is always recomputed from expenses
 * (`transfersMinor`, via `toTripDTO`); the `settlements` table only persists
 * whether a given (from → to) pair has been marked settled plus an amount
 * snapshot at that moment (design §4/§3).
 */

async function requireTrip(tripId: string) {
  const ctx = await loadTrip(tripId);
  if (!ctx) throw notFound("Trip not found");
  return ctx;
}

/** Computed balances + minimal-transfer settle-up, both in the trip base currency. */
export async function listSettlements(tripId: string) {
  const ctx = await requireTrip(tripId);
  const { computed } = toTripDTO(ctx, null);
  return {
    currency: computed.currency,
    allSettled: computed.allSettled,
    balances: computed.balances,
    transfers: computed.transfers,
  };
}

/**
 * Upsert the settle toggle for one (trip, from, to) pair, keyed on the unique
 * (trip_id, from_member_id, to_member_id) index. `settledAt` mirrors `settled`
 * to satisfy the `is_settled = (settled_at is not null)` check constraint.
 * Returns the freshly recomputed settlement list.
 */
export async function toggleSettle(
  tripId: string,
  fromMemberId: string,
  toMemberId: string,
  settled: boolean,
  amountMinor: bigint,
  currencyCode: string,
) {
  const ctx = await requireTrip(tripId);
  if (!ctx.members.some((m) => m.id === fromMemberId)) throw notFound("Member not found");
  if (!ctx.members.some((m) => m.id === toMemberId)) throw notFound("Member not found");

  const now = new Date();
  const settledAt = settled ? now : null;

  await db
    .insert(s.settlements)
    .values({
      tripId,
      fromMemberId,
      toMemberId,
      amountMinor,
      currencyCode,
      isSettled: settled,
      settledAt,
    })
    .onConflictDoUpdate({
      target: [s.settlements.tripId, s.settlements.fromMemberId, s.settlements.toMemberId],
      set: {
        amountMinor,
        currencyCode,
        isSettled: settled,
        settledAt,
        updatedAt: now,
      },
    });

  return listSettlements(tripId);
}

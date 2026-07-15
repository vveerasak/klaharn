"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { SplitView } from "@/components/split/SplitView";
import { expIsItems, expNet, shares } from "@/lib/split";
import { fmt, toBase } from "@/lib/currency";
import { useTripsStore } from "@/stores/tripsStore";

export default function TripSplitPage() {
  const router = useRouter();
  const params = useParams();
  const tripId = String(params.id);
  const expenseId = String(params.expenseId);
  const trip = useTripsStore((s) => s.trips.find((t) => t.id === tripId));
  const expense = trip?.expenses.find((e) => e.id === expenseId);
  const toggleClaim = useTripsStore((s) => s.toggleClaim);
  const setExpenseAdjustments = useTripsStore((s) => s.setExpenseAdjustments);
  const hydrated = useTripsStore((s) => s.hydrated);

  useEffect(() => {
    if (!hydrated) return;
    if (!trip) router.replace("/trips");
    else if (!expense) router.replace(`/trips/${tripId}`);
  }, [hydrated, trip, expense, tripId, router]);

  if (!trip || !expense) return null;

  const isItems = expIsItems(expense);
  const payer = trip.members.find((m) => m.id === expense.paidBy);
  const meta = `${fmt(expNet(trip, expense), expense.currency)} · ${payer?.name ?? ""} จ่าย`;

  const sh = shares(trip, expense);
  const equal = isItems
    ? undefined
    : {
        rows: expense.participants
          .map((pid) => {
            const member = trip.members.find((m) => m.id === pid);
            return member ? { member, amount: sh[pid] ?? 0 } : null;
          })
          .filter((r): r is { member: NonNullable<typeof r>["member"]; amount: number } => !!r),
        perHead:
          toBase(expense.amount, expense.currency, trip.currency) /
          Math.max(1, expense.participants.length),
        currency: trip.currency,
        count: expense.participants.length,
      };

  return (
    <SplitView
      title={expense.title}
      meta={meta}
      members={trip.members}
      currency={expense.currency}
      isItems={isItems}
      items={expense.items}
      receipt={expense}
      showBreakdown={isItems}
      isEat={false}
      itemNoun="รายการ"
      takeVerb="รับ"
      alcLabel="ไม่รวมส่วนลด"
      equal={equal}
      onToggleClaim={(itemId, memberId) => toggleClaim(trip.id, expense.id, itemId, memberId)}
      onAdjust={(patch) => setExpenseAdjustments(trip.id, expense.id, patch)}
      onBack={() => router.push(`/trips/${trip.id}`)}
      onEdit={() => router.push(`/trips/${trip.id}/add?edit=${expense.id}`)}
    />
  );
}

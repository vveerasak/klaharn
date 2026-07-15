import { describe, expect, it } from "vitest";
import { scaleRate } from "@/lib/money/currency";
import { balancesMinor, transfersMinor, tripTotalMinor } from "@/lib/money/trip";
import type { ExpenseMinor, TripMinor } from "@/lib/money/types";

/** Minimal equal-split expense builder (no receipt adjustments). */
function equalExpense(over: Partial<ExpenseMinor>): ExpenseMinor {
  return {
    id: "e1",
    amountMinor: 10000n, // ¥10,000 (JPY exponent 0)
    currency: "JPY",
    paidBy: "A",
    splitMode: "equal",
    participants: ["A", "B"],
    items: [],
    discountType: "percent",
    foodDiscountPctBps: 0,
    foodDiscountMinor: 0n,
    discountSplit: "proportional",
    serviceRateBps: 0,
    vatRateBps: 0,
    ...over,
  };
}

const members = [{ id: "A" }, { id: "B" }];

describe("per-expense FX snapshot", () => {
  it("falls back to the global static rate when fxRateScaled is absent", () => {
    const t: TripMinor = { baseCurrency: "THB", members, expenses: [equalExpense({})] };
    // global JPY rate 0.24 → ฿2,400 = 240,000 satang
    expect(tripTotalMinor(t)).toBe(240000n);
  });

  it("uses the expense's snapshot rate instead of the global one", () => {
    const t: TripMinor = {
      baseCurrency: "THB",
      members,
      expenses: [equalExpense({ fxRateScaled: scaleRate(0.25) })],
    };
    // snapshot rate 0.25 → ฿2,500 = 250,000 satang (differs from global 0.24)
    expect(tripTotalMinor(t)).toBe(250000n);
  });
});

describe("repayment netting", () => {
  const baseTrip: TripMinor = { baseCurrency: "THB", members, expenses: [equalExpense({})] };

  it("full repayment zeroes balances and clears transfers", () => {
    // Without payments: A is owed 120,000; B owes 120,000; one transfer B→A.
    expect(transfersMinor(baseTrip)).toEqual([{ from: "B", to: "A", amountMinor: 120000n }]);

    const settled: TripMinor = {
      ...baseTrip,
      payments: [{ from: "B", to: "A", amountMinor: 120000n }],
    };
    const bal = settled.members.map((m) => balancesMinor(settled).get(m.id));
    expect(bal).toEqual([0n, 0n]);
    expect(transfersMinor(settled)).toEqual([]);
  });

  it("partial repayment reduces the outstanding transfer, Σ stays 0", () => {
    const partial: TripMinor = {
      ...baseTrip,
      payments: [{ from: "B", to: "A", amountMinor: 50000n }],
    };
    const bal = balancesMinor(partial);
    expect((bal.get("A") ?? 0n) + (bal.get("B") ?? 0n)).toBe(0n);
    expect(transfersMinor(partial)).toEqual([{ from: "B", to: "A", amountMinor: 70000n }]);
  });
});

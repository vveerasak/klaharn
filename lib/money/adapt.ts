import type { Bill, CurrencyCode, Expense, Item, Receipt, Trip } from "@/lib/types";
import { toMinor } from "./currency";
import type { BillMinor, ExpenseMinor, ItemMinor, ReceiptMinor, TripMinor } from "./types";

/**
 * Adapters from the prototype's major-unit / float types (`@/lib/types`) into
 * the engine's minor-unit / basis-point types. Shared by the DB seed script
 * and the money-engine parity tests so both convert identically.
 */

function numOr0(v: number | string): number {
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

/** Percentage (as number|string, e.g. "10" or 7) → basis points (1000, 700). */
export function pctToBps(v: number | string): number {
  return Math.round(numOr0(v) * 100);
}

export function itemToMinor(it: Item, cur: CurrencyCode): ItemMinor {
  return {
    id: it.id,
    priceMinor: toMinor(it.price, cur),
    alcohol: !!it.alcohol,
    claimedBy: it.claimedBy ?? [],
  };
}

function receiptFieldsToMinor(r: Receipt, cur: CurrencyCode): ReceiptMinor {
  return {
    items: (r.items ?? []).map((it) => itemToMinor(it, cur)),
    discountType: r.discountType,
    foodDiscountPctBps: pctToBps(r.foodDiscountPct),
    foodDiscountMinor: toMinor(r.foodDiscount ?? 0, cur),
    discountSplit: r.discountSplit,
    serviceRateBps: pctToBps(r.serviceRate),
    vatRateBps: pctToBps(r.vatRate),
  };
}

export function billToMinor(b: Bill): BillMinor {
  return {
    ...receiptFieldsToMinor(b, b.currency),
    currency: b.currency,
    paidBy: b.paidBy,
    members: b.members.map((m) => ({ id: m.id })),
  };
}

export function expenseToMinor(e: Expense): ExpenseMinor {
  return {
    ...receiptFieldsToMinor(e, e.currency),
    id: e.id,
    amountMinor: toMinor(e.amount, e.currency),
    currency: e.currency,
    paidBy: e.paidBy,
    splitMode: e.splitMode,
    participants: e.participants,
  };
}

export function tripToMinor(t: Trip): TripMinor {
  return {
    baseCurrency: t.currency,
    members: t.members.map((m) => ({ id: m.id })),
    expenses: t.expenses.map(expenseToMinor),
  };
}

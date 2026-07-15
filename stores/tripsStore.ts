"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CurrencyCode, Expense, Receipt, Trip } from "@/lib/types";
import { SEED_TRIPS } from "@/lib/seed";
import { tripCurs } from "@/lib/split";

type Adjustments = Partial<
  Pick<
    Receipt,
    | "discountType"
    | "foodDiscountPct"
    | "foodDiscount"
    | "discountSplit"
    | "serviceRate"
    | "vatRate"
  >
>;

interface TripsState {
  trips: Trip[];
  /** Settle-up toggles, keyed by transfer identity (`tripId:from:to`). */
  settled: Record<string, boolean>;
  addTrip: (trip: Trip) => void;
  addExpense: (tripId: string, expense: Expense) => void;
  toggleClaim: (
    tripId: string,
    expenseId: string,
    itemId: string,
    memberId: string,
  ) => void;
  /** Update discount / VAT / service on a trip item-mode expense. */
  setExpenseAdjustments: (
    tripId: string,
    expenseId: string,
    patch: Adjustments,
  ) => void;
  toggleSettle: (key: string) => void;
  addCurrency: (tripId: string, cur: CurrencyCode) => void;
  removeCurrency: (tripId: string, cur: CurrencyCode) => void;
  deleteTrip: (tripId: string) => void;
}

const toggleIn = (arr: string[], id: string): string[] =>
  arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

export const useTripsStore = create<TripsState>()(
  persist(
    (set) => ({
      trips: SEED_TRIPS,
      settled: {},
      addTrip: (trip) => set((s) => ({ trips: [...s.trips, trip] })),
      addExpense: (tripId, expense) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId ? t : { ...t, expenses: [expense, ...t.expenses] },
          ),
        })),
      toggleClaim: (tripId, expenseId, itemId, memberId) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId
              ? t
              : {
                  ...t,
                  expenses: t.expenses.map((e) =>
                    e.id !== expenseId
                      ? e
                      : {
                          ...e,
                          items: e.items.map((it) =>
                            it.id !== itemId
                              ? it
                              : {
                                  ...it,
                                  claimedBy: toggleIn(it.claimedBy, memberId),
                                },
                          ),
                        },
                  ),
                },
          ),
        })),
      setExpenseAdjustments: (tripId, expenseId, patch) =>
        set((s) => ({
          trips: s.trips.map((t) =>
            t.id !== tripId
              ? t
              : {
                  ...t,
                  expenses: t.expenses.map((e) =>
                    e.id !== expenseId ? e : { ...e, ...patch },
                  ),
                },
          ),
        })),
      toggleSettle: (key) =>
        set((s) => ({ settled: { ...s.settled, [key]: !s.settled[key] } })),
      addCurrency: (tripId, cur) =>
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== tripId) return t;
            const cs = tripCurs(t);
            if (cs.includes(cur)) return t;
            return { ...t, currencies: [...cs, cur] };
          }),
        })),
      removeCurrency: (tripId, cur) =>
        set((s) => ({
          trips: s.trips.map((t) => {
            if (t.id !== tripId) return t;
            const cs = tripCurs(t);
            if (cs.length <= 1) return t;
            const next = cs.filter((c) => c !== cur);
            return {
              ...t,
              currencies: next,
              currency: t.currency === cur ? next[0] : t.currency,
            };
          }),
        })),
      deleteTrip: (tripId) =>
        set((s) => ({ trips: s.trips.filter((t) => t.id !== tripId) })),
    }),
    { name: "klaharn-trips" },
  ),
);

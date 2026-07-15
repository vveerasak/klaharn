"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Bill, Receipt } from "@/lib/types";
import { SEED_EAT_BILLS } from "@/lib/seed";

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

interface EatState {
  eatBills: Bill[];
  addBill: (bill: Bill) => void;
  /** Toggle a member on/off an item's claim set. */
  toggleClaim: (billId: string, itemId: string, memberId: string) => void;
  /** Update discount / VAT / service-charge on a bill (Eat summary controls). */
  setAdjustments: (billId: string, patch: Adjustments) => void;
}

const toggleIn = (arr: string[], id: string): string[] =>
  arr.includes(id) ? arr.filter((x) => x !== id) : [...arr, id];

export const useEatStore = create<EatState>()(
  persist(
    (set) => ({
      eatBills: SEED_EAT_BILLS,
      addBill: (bill) => set((s) => ({ eatBills: [bill, ...s.eatBills] })),
      toggleClaim: (billId, itemId, memberId) =>
        set((s) => ({
          eatBills: s.eatBills.map((b) =>
            b.id !== billId
              ? b
              : {
                  ...b,
                  items: b.items.map((it) =>
                    it.id !== itemId
                      ? it
                      : { ...it, claimedBy: toggleIn(it.claimedBy, memberId) },
                  ),
                },
          ),
        })),
      setAdjustments: (billId, patch) =>
        set((s) => ({
          eatBills: s.eatBills.map((b) =>
            b.id !== billId ? b : { ...b, ...patch },
          ),
        })),
    }),
    { name: "klaharn-eat" },
  ),
);

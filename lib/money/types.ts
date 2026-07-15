import type { CurrencyCode, DiscountSplit, DiscountType, SplitMode } from "@/lib/types";

/**
 * Minor-unit domain types for the authoritative server money engine.
 *
 * These mirror the DB representation (see docs/BACKEND_DESIGN.md §2):
 *  - all amounts are `bigint` MINOR UNITS (satang / cents / whole yen),
 *  - percentages are integer basis points (`*Bps`, 0..10000).
 *
 * The prototype's float/major-unit types in `@/lib/types` are converted into
 * these via `lib/money/adapt.ts`.
 */

export interface ItemMinor {
  id: string;
  /** Line total in minor units. */
  priceMinor: bigint;
  alcohol: boolean;
  /** Member ids that claimed this item; empty = falls back to the pool. */
  claimedBy: string[];
}

export interface ReceiptMinor {
  items: ItemMinor[];
  discountType: DiscountType;
  /** Percentage discount in basis points (10% → 1000). */
  foodDiscountPctBps: number;
  /** Fixed discount in minor units (authoritative only when discountType === "amount"). */
  foodDiscountMinor: bigint;
  discountSplit: DiscountSplit;
  serviceRateBps: number;
  vatRateBps: number;
}

export interface ExpenseMinor extends ReceiptMinor {
  id: string;
  /** Entered amount (equal mode) or gross subtotal (items mode) in minor units. */
  amountMinor: bigint;
  currency: CurrencyCode;
  paidBy: string;
  splitMode: SplitMode;
  participants: string[];
  /**
   * THB per 1 major unit of `currency` × RATE_SCALE, snapshot when the expense
   * was saved (auto rate-of-the-day or manual). Omitted → fall back to the
   * global static rate. This is what keeps settlement amounts from drifting.
   */
  fxRateScaled?: bigint;
}

export interface MemberRef {
  id: string;
}

/** A recorded repayment (debtor → creditor) in the trip BASE currency. */
export interface PaymentMinor {
  from: string;
  to: string;
  amountMinor: bigint;
}

export interface TripMinor {
  baseCurrency: CurrencyCode;
  members: MemberRef[];
  expenses: ExpenseMinor[];
  /** Recorded repayments; subtracted from computed balances (omitted → none). */
  payments?: PaymentMinor[];
  /** THB per 1 major of `baseCurrency` × RATE_SCALE. Omitted → global static. */
  baseRateScaled?: bigint;
}

export interface BillMinor extends ReceiptMinor {
  currency: CurrencyCode;
  paidBy: string;
  members: MemberRef[];
}

export interface Transfer {
  from: string;
  to: string;
  amountMinor: bigint;
}

/** Result of `receiptComputeMinor` — all amounts in the receipt's OWN currency. */
export interface ReceiptComputationMinor {
  /** Per-member gross share (before discount/service/vat). */
  gross: Map<string, bigint>;
  /** Per-member share of non-alcohol (food) items only. */
  food: Map<string, bigint>;
  /** Per-member final net (afterDiscount + service + vat). Σ === net. */
  perNet: Map<string, bigint>;
  foodSub: bigint;
  alcSub: bigint;
  /** Discount actually applied (Σ of per-member discount). */
  disc: bigint;
  service: bigint;
  vat: bigint;
  net: bigint;
  equalSplit: boolean;
  serviceBps: number;
  vatBps: number;
}

export type CurrencyCode =
  | "THB"
  | "JPY"
  | "USD"
  | "EUR"
  | "KRW"
  | "SGD"
  | "GBP"
  | "CHF"
  | "MYR"
  | "VND"
  | "CNY"
  | "HKD"
  | "TWD"
  | "AUD"
  | "IDR";

export type MemberStatus = "joined" | "pending";

export interface Member {
  id: string;
  name: string;
  initial: string;
  color: string;
  role?: string;
  status: MemberStatus;
  /** True when this member is linked to the current signed-in profile. */
  isMe?: boolean;
}

export interface Item {
  id: string;
  name: string;
  price: number;
  claimedBy: string[];
  /** Excluded from percentage discount (alcohol / cigarettes / etc.) */
  alcohol: boolean;
  /** Member id who self-added this item on the split screen ("ฉันสั่งเอง"). */
  addedBy?: string;
}

export type DiscountType = "percent" | "amount";
export type DiscountSplit = "proportional" | "equal";

/**
 * The fields shared by an Eat bill and a trip item-mode expense — both are
 * fed to `receiptCompute`. Discount values may arrive as numbers (seed data)
 * or strings (form input); `parseFloat` handles both, mirroring the prototype.
 */
export interface Receipt {
  items: Item[];
  discountType: DiscountType;
  foodDiscountPct: number | string;
  foodDiscount: number | string;
  discountSplit: DiscountSplit;
  serviceRate: number | string;
  vatRate: number | string;
}

export type SplitMode = "equal" | "items";

export interface Expense extends Receipt {
  id: string;
  title: string;
  icon: string;
  amount: number;
  currency: CurrencyCode;
  paidBy: string;
  splitMode: SplitMode;
  participants: string[];
  /** Calendar date `YYYY-MM-DD` the expense occurred (backdatable). */
  date?: string;
  /** Manual FX rate (trip base per 1 unit of `currency`); auto rate-of-day if unset. */
  manualRate?: string;
}

/** A recorded repayment (debtor → creditor). `amount` is in the trip base currency. */
export interface Payment {
  id: string;
  from: string;
  to: string;
  amount: number;
  /** Currency actually paid + the raw amount in it (may differ from base). */
  cur: CurrencyCode;
  raw: number;
  note?: string;
}

export interface Trip {
  id: string;
  name: string;
  meta: string;
  currency: CurrencyCode;
  currencies: CurrencyCode[];
  icon: string;
  iconBg: string;
  members: Member[];
  expenses: Expense[];
  /** Repayment ledger; balances are computed net of these. */
  payments?: Payment[];
}

export interface Bill extends Receipt {
  id: string;
  name: string;
  icon: string;
  currency: CurrencyCode;
  paidBy: string;
  /** Bill creator (may differ from payer). Defaults to paidBy when unset. */
  owner?: string;
  members: Member[];
}

export interface Profile {
  name: string;
  fullName: string;
  email: string;
  country: string;
  currency: CurrencyCode;
}

export interface Country {
  code: string;
  name: string;
  en: string;
  flag: string;
  cur: CurrencyCode;
  icon: string;
  bg: string;
}

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

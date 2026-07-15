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
}

export interface Item {
  id: string;
  name: string;
  price: number;
  claimedBy: string[];
  /** Excluded from percentage discount (alcohol / cigarettes / etc.) */
  alcohol: boolean;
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
}

export interface Bill extends Receipt {
  id: string;
  name: string;
  icon: string;
  currency: CurrencyCode;
  paidBy: string;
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

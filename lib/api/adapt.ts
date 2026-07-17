import type { Bill, CurrencyCode, Expense, Item, Member, Payment, Trip } from "@/lib/types";

/** Minor-unit exponent per currency (mirrors lib/money/currency EXP). */
const EXP: Record<CurrencyCode, number> = {
  THB: 2, JPY: 0, USD: 2, EUR: 2, KRW: 0, SGD: 2, GBP: 2, CHF: 2,
  MYR: 2, VND: 0, CNY: 2, HKD: 2, TWD: 2, AUD: 2, IDR: 2,
};
const RATE_SCALE = 1_000_000_000;

export const fromMinor = (m: number, c: CurrencyCode): number => m / 10 ** EXP[c];
export const toMinorNum = (v: number, c: CurrencyCode): number => Math.round(v * 10 ** EXP[c]);

// ── DTO shapes (only the fields we consume) ─────────────────────────────────
interface ReceiptDTO {
  discountType: "percent" | "amount";
  foodDiscountPctBps: number;
  foodDiscountMinor: number;
  discountSplit: "proportional" | "equal";
  serviceRateBps: number;
  vatRateBps: number;
}
interface ItemDTO {
  id: string;
  name: string;
  priceMinor: number;
  alcohol: boolean;
  claimedBy?: string[];
  addedByMemberId?: string | null;
}
export interface ExpenseDTO extends ReceiptDTO {
  id: string;
  title: string;
  icon?: string | null;
  currency: CurrencyCode;
  amountMinor: number;
  paidByMemberId: string;
  splitMode: "equal" | "items";
  participants?: string[];
  items?: ItemDTO[];
  occurredAt?: string | null;
  fxRateScaled?: number | null;
  fxIsManual?: boolean;
}
interface MemberDTO {
  id: string;
  name: string;
  initial: string;
  color: string;
  role: "owner" | "member";
  status: "joined" | "pending";
  isMe?: boolean;
}
interface PaymentDTO {
  id: string;
  fromMemberId: string;
  toMemberId: string;
  amountMinor: number;
  currency: CurrencyCode;
  rawAmountMinor: number;
  note?: string | null;
}
export interface TripDTO {
  id: string;
  name: string;
  meta?: string | null;
  baseCurrency: CurrencyCode;
  currencies: CurrencyCode[];
  icon?: string | null;
  iconBg?: string | null;
  members: MemberDTO[];
  expenses: ExpenseDTO[];
  computed?: { payments?: PaymentDTO[] };
}

// ── DTO → frontend ──────────────────────────────────────────────────────────
/** 0 rate/amount → "" so the UI renders a blank field (matches seed convention). */
const blankZero = (n: number): number | string => (n ? n : "");

function receiptFromDTO(d: ReceiptDTO, cur: CurrencyCode) {
  return {
    discountType: d.discountType,
    discountSplit: d.discountSplit,
    foodDiscountPct: blankZero(d.foodDiscountPctBps / 100),
    foodDiscount: blankZero(fromMinor(d.foodDiscountMinor, cur)),
    serviceRate: blankZero(d.serviceRateBps / 100),
    vatRate: blankZero(d.vatRateBps / 100),
  };
}

function itemFromDTO(it: ItemDTO, cur: CurrencyCode): Item {
  return {
    id: it.id,
    name: it.name,
    price: fromMinor(it.priceMinor, cur),
    claimedBy: it.claimedBy ?? [],
    alcohol: it.alcohol,
    addedBy: it.addedByMemberId ?? undefined,
  };
}

export function expenseFromDTO(e: ExpenseDTO): Expense {
  return {
    id: e.id,
    title: e.title,
    icon: e.icon ?? "🍽️",
    amount: fromMinor(e.amountMinor, e.currency),
    currency: e.currency,
    paidBy: e.paidByMemberId,
    splitMode: e.splitMode,
    participants: e.participants ?? [],
    items: (e.items ?? []).map((it) => itemFromDTO(it, e.currency)),
    date: e.occurredAt ?? undefined,
    manualRate:
      e.fxIsManual && e.fxRateScaled ? String(e.fxRateScaled / RATE_SCALE) : undefined,
    ...receiptFromDTO(e, e.currency),
  };
}

function memberFromDTO(m: MemberDTO): Member {
  return {
    id: m.id,
    name: m.name,
    initial: m.initial,
    color: m.color,
    role: m.role === "owner" ? "เจ้าของทริป" : "สมาชิก",
    status: m.status,
    isMe: m.isMe,
  };
}

export function tripFromDTO(dto: TripDTO): Trip {
  return {
    id: dto.id,
    name: dto.name,
    meta: dto.meta ?? "",
    currency: dto.baseCurrency,
    currencies: dto.currencies,
    icon: dto.icon ?? "🧳",
    iconBg: dto.iconBg ?? "#eef1e6",
    members: dto.members.map(memberFromDTO),
    expenses: dto.expenses.map(expenseFromDTO),
    payments: (dto.computed?.payments ?? []).map(
      (p): Payment => ({
        id: p.id,
        from: p.fromMemberId,
        to: p.toMemberId,
        amount: fromMinor(p.amountMinor, dto.baseCurrency),
        cur: p.currency,
        raw: fromMinor(p.rawAmountMinor, p.currency),
        note: p.note ?? undefined,
      }),
    ),
  };
}

// ── frontend → request bodies ────────────────────────────────────────────────
const num = (v: number | string): number => parseFloat(String(v ?? "")) || 0;

function receiptBody(r: {
  discountType: Expense["discountType"];
  discountSplit: Expense["discountSplit"];
  foodDiscountPct: number | string;
  foodDiscount: number | string;
  serviceRate: number | string;
  vatRate: number | string;
}, cur: CurrencyCode) {
  return {
    discountType: r.discountType,
    discountSplit: r.discountSplit,
    foodDiscountPctBps: Math.round(num(r.foodDiscountPct) * 100),
    foodDiscountMinor: toMinorNum(num(r.foodDiscount), cur),
    serviceRateBps: Math.round(num(r.serviceRate) * 100),
    vatRateBps: Math.round(num(r.vatRate) * 100),
  };
}

// ── Bills ─────────────────────────────────────────────────────────────────
interface BillMemberDTO {
  id: string;
  name: string;
  initial: string;
  color: string;
  status: "joined" | "pending";
  isMe: boolean;
}
export interface BillDTO extends ReceiptDTO {
  id: string;
  name: string;
  icon?: string | null;
  currency: CurrencyCode;
  paidByMemberId?: string | null;
  members: BillMemberDTO[];
  items: ItemDTO[];
}

export function billFromDTO(dto: BillDTO): Bill {
  const paidBy = dto.paidByMemberId ?? dto.members[0]?.id ?? "";
  const owner = dto.members.find((m) => m.isMe)?.id ?? paidBy;
  return {
    id: dto.id,
    name: dto.name,
    icon: dto.icon ?? "🍽️",
    currency: dto.currency,
    paidBy,
    owner,
    members: dto.members.map((m) => ({
      id: m.id,
      name: m.name,
      initial: m.initial,
      color: m.color,
      status: m.status,
      isMe: m.isMe,
    })),
    items: dto.items.map((it) => itemFromDTO(it, dto.currency)),
    ...receiptFromDTO(dto, dto.currency),
  };
}

/** Body for POST /bills (members as objects; server assigns ids). */
export function billBody(bill: Bill) {
  const paidByIndex = Math.max(0, bill.members.findIndex((m) => m.id === bill.paidBy));
  return {
    name: bill.name,
    icon: bill.icon,
    currency: bill.currency,
    members: bill.members.map((m) => ({
      name: m.name,
      initial: m.initial,
      color: m.color,
      status: m.status,
    })),
    paidByIndex,
    items: bill.items.map((it) => ({
      name: it.name,
      priceMinor: toMinorNum(it.price, bill.currency),
      alcohol: it.alcohol,
      quantity: 1,
      claimedBy: [] as string[],
    })),
    ...receiptBody(bill, bill.currency),
  };
}

/** Body for POST /bills/[id]/items (self-added line). */
export function billItemBody(item: Item, cur: CurrencyCode) {
  return {
    name: item.name,
    priceMinor: toMinorNum(item.price, cur),
    alcohol: item.alcohol,
    quantity: 1,
    claimedBy: item.claimedBy ?? [],
    addedBy: item.addedBy,
  };
}

/** Build the create/update-expense request body from a frontend Expense. */
export function expenseBody(e: Omit<Expense, "id">) {
  const items =
    e.splitMode === "items"
      ? e.items.map((it) => ({
          name: it.name,
          priceMinor: toMinorNum(it.price, e.currency),
          alcohol: it.alcohol,
          quantity: 1,
          claimedBy: it.claimedBy ?? [],
        }))
      : undefined;
  return {
    title: e.title,
    icon: e.icon,
    currency: e.currency,
    paidByMemberId: e.paidBy,
    splitMode: e.splitMode,
    occurredAt: e.date,
    amountMinor: e.splitMode === "equal" ? toMinorNum(e.amount, e.currency) : undefined,
    participants: e.splitMode === "equal" ? e.participants : undefined,
    items,
    fxMode: e.manualRate ? ("manual" as const) : ("auto" as const),
    manualRate: e.manualRate,
    ...receiptBody(e, e.currency),
  };
}

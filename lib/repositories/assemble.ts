import { and, desc, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import type { CurrencyCode } from "@/lib/types";
import {
  balancesMinor,
  billSharesMinor,
  expNetMinor,
  type BillMinor,
  type ReceiptComputationMinor,
  type TripMinor,
  transfersMinor,
  tripTotalMinor,
} from "@/lib/money";

/**
 * Load normalized rows and assemble them into the money engine's minor-unit
 * types (`TripMinor` / `BillMinor`) and the API DTOs. This is the single place
 * DB shape meets the engine, so balances/transfers/breakdown are consistent
 * everywhere they are served (design §4).
 */

type TripRow = typeof s.trips.$inferSelect;
type TripMemberRow = typeof s.tripMembers.$inferSelect;
type ExpenseRow = typeof s.expenses.$inferSelect;
type ExpenseItemRow = typeof s.expenseItems.$inferSelect;
type SettlementPaymentRow = typeof s.settlementPayments.$inferSelect;

type BillRow = typeof s.bills.$inferSelect;
type BillMemberRow = typeof s.billMembers.$inferSelect;
type BillItemRow = typeof s.billItems.$inferSelect;

export interface TripContext {
  trip: TripRow;
  members: TripMemberRow[];
  currencies: string[];
  expenses: Array<
    ExpenseRow & { items: Array<ExpenseItemRow & { claimedBy: string[] }>; participants: string[] }
  >;
  payments: SettlementPaymentRow[];
}

export interface BillContext {
  bill: BillRow;
  members: BillMemberRow[];
  items: Array<BillItemRow & { claimedBy: string[] }>;
}

function groupBy<T, K>(rows: T[], key: (r: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const r of rows) {
    const k = key(r);
    const arr = m.get(k);
    if (arr) arr.push(r);
    else m.set(k, [r]);
  }
  return m;
}

/**
 * Batch-load many trips' full contexts in a fixed number of round-trips
 * (independent of trip count): 3 waves of `inArray` queries instead of one
 * per-trip load. This matters because the DB is remote (~150ms/round-trip), so
 * a per-trip loop is death by latency. `loadTrip` is the single-trip wrapper.
 */
export async function loadTripsBatch(tripIds: string[]): Promise<Map<string, TripContext>> {
  const out = new Map<string, TripContext>();
  if (tripIds.length === 0) return out;

  // Wave 1: rows keyed directly by tripId — all independent, run together.
  const [tripRows, memberRows, curRows, expenseRows, paymentRows] = await Promise.all([
    db.select().from(s.trips).where(and(inArray(s.trips.id, tripIds), isNull(s.trips.deletedAt))),
    db
      .select()
      .from(s.tripMembers)
      .where(inArray(s.tripMembers.tripId, tripIds))
      .orderBy(s.tripMembers.createdAt),
    db.select().from(s.tripCurrencies).where(inArray(s.tripCurrencies.tripId, tripIds)),
    db
      .select()
      .from(s.expenses)
      .where(and(inArray(s.expenses.tripId, tripIds), isNull(s.expenses.deletedAt)))
      .orderBy(desc(s.expenses.createdAt)),
    db
      .select()
      .from(s.settlementPayments)
      .where(inArray(s.settlementPayments.tripId, tripIds))
      .orderBy(desc(s.settlementPayments.createdAt)),
  ]);

  const expenseIds = expenseRows.map((e) => e.id);

  // Wave 2: children of expenses — items and participants are independent.
  let itemRows: ExpenseItemRow[] = [];
  let partRows: (typeof s.expenseParticipants.$inferSelect)[] = [];
  if (expenseIds.length) {
    [itemRows, partRows] = await Promise.all([
      db
        .select()
        .from(s.expenseItems)
        .where(inArray(s.expenseItems.expenseId, expenseIds))
        .orderBy(s.expenseItems.sortOrder),
      db.select().from(s.expenseParticipants).where(inArray(s.expenseParticipants.expenseId, expenseIds)),
    ]);
  }

  // Wave 3: claims depend on the item ids resolved in wave 2.
  const itemIds = itemRows.map((i) => i.id);
  const claimRows = itemIds.length
    ? await db.select().from(s.expenseItemClaims).where(inArray(s.expenseItemClaims.expenseItemId, itemIds))
    : [];

  const membersByTrip = groupBy(memberRows, (m) => m.tripId);
  const curByTrip = groupBy(curRows, (c) => c.tripId);
  const expByTrip = groupBy(expenseRows, (e) => e.tripId);
  const paymentsByTrip = groupBy(paymentRows, (p) => p.tripId);
  const itemsByExp = groupBy(itemRows, (i) => i.expenseId);
  const partsByExp = groupBy(partRows, (p) => p.expenseId);
  const claimsByItem = groupBy(claimRows, (c) => c.expenseItemId);

  for (const trip of tripRows) {
    const expenses = (expByTrip.get(trip.id) ?? []).map((e) => ({
      ...e,
      participants: (partsByExp.get(e.id) ?? []).map((p) => p.memberId),
      items: (itemsByExp.get(e.id) ?? []).map((it) => ({
        ...it,
        claimedBy: (claimsByItem.get(it.id) ?? []).map((c) => c.memberId),
      })),
    }));
    out.set(trip.id, {
      trip,
      members: membersByTrip.get(trip.id) ?? [],
      currencies: (curByTrip.get(trip.id) ?? []).map((c) => c.currencyCode),
      expenses,
      payments: paymentsByTrip.get(trip.id) ?? [],
    });
  }
  return out;
}

export async function loadTrip(tripId: string): Promise<TripContext | null> {
  const map = await loadTripsBatch([tripId]);
  return map.get(tripId) ?? null;
}

export function toTripMinor(ctx: TripContext): TripMinor {
  return {
    baseCurrency: ctx.trip.baseCurrencyCode as CurrencyCode,
    members: ctx.members.map((m) => ({ id: m.id })),
    payments: ctx.payments.map((p) => ({
      from: p.fromMemberId,
      to: p.toMemberId,
      amountMinor: p.amountMinor,
    })),
    expenses: ctx.expenses.map((e) => ({
      id: e.id,
      amountMinor: e.amountMinor,
      currency: e.currencyCode as CurrencyCode,
      fxRateScaled: e.fxRateScaled ?? undefined,
      paidBy: e.paidByMemberId,
      splitMode: e.splitMode,
      participants: e.participants,
      items: e.items.map((it) => ({
        id: it.id,
        priceMinor: it.priceMinor,
        alcohol: it.alcohol,
        claimedBy: it.claimedBy,
      })),
      discountType: e.discountType,
      foodDiscountPctBps: e.foodDiscountPctBps,
      foodDiscountMinor: e.foodDiscountMinor,
      discountSplit: e.discountSplit,
      serviceRateBps: e.serviceRateBps,
      vatRateBps: e.vatRateBps,
    })),
  };
}

function tripMemberDTO(m: TripMemberRow, meId: string | null) {
  return {
    id: m.id,
    name: m.name,
    initial: m.initial,
    color: m.color,
    role: m.role,
    status: m.status,
    isMe: m.profileId != null && m.profileId === meId,
  };
}

export function toTripDTO(ctx: TripContext, meId: string | null) {
  const tm = toTripMinor(ctx);
  const byId = new Map(tm.expenses.map((e) => [e.id, e]));
  const balances = balancesMinor(tm);
  const transfers = transfersMinor(tm);
  // Transfers are already NET of recorded repayments (balancesMinor subtracts
  // ctx.payments), so an empty transfer set means everyone is squared up.
  const transfersDTO = transfers.map((t) => ({
    fromMemberId: t.from,
    toMemberId: t.to,
    amountMinor: t.amountMinor,
  }));
  const allSettled = transfersDTO.length === 0;
  const paymentsDTO = ctx.payments.map((p) => ({
    id: p.id,
    fromMemberId: p.fromMemberId,
    toMemberId: p.toMemberId,
    amountMinor: p.amountMinor,
    currency: p.currencyCode,
    rawAmountMinor: p.rawAmountMinor,
    note: p.note,
    createdAt: p.createdAt,
  }));

  return {
    id: ctx.trip.id,
    name: ctx.trip.name,
    meta: ctx.trip.meta,
    baseCurrency: ctx.trip.baseCurrencyCode,
    currencies: ctx.currencies,
    icon: ctx.trip.icon,
    iconBg: ctx.trip.iconBg,
    createdAt: ctx.trip.createdAt,
    updatedAt: ctx.trip.updatedAt,
    totalMinor: tripTotalMinor(tm),
    members: ctx.members.map((m) => tripMemberDTO(m, meId)),
    expenses: ctx.expenses.map((e) => {
      const em = byId.get(e.id);
      return {
        id: e.id,
        title: e.title,
        icon: e.icon,
        currency: e.currencyCode,
        amountMinor: e.amountMinor,
        netMinor: em ? expNetMinor(tm, em) : e.amountMinor,
        occurredAt: e.occurredAt,
        fxRateScaled: e.fxRateScaled,
        fxIsManual: e.fxIsManual,
        paidByMemberId: e.paidByMemberId,
        splitMode: e.splitMode,
        participants: e.participants,
        items: e.items.map((it) => ({
          id: it.id,
          name: it.name,
          priceMinor: it.priceMinor,
          alcohol: it.alcohol,
          quantity: it.quantity,
          claimedBy: it.claimedBy,
        })),
        discountType: e.discountType,
        foodDiscountPctBps: e.foodDiscountPctBps,
        foodDiscountMinor: e.foodDiscountMinor,
        discountSplit: e.discountSplit,
        serviceRateBps: e.serviceRateBps,
        vatRateBps: e.vatRateBps,
        createdAt: e.createdAt,
      };
    }),
    computed: {
      currency: ctx.trip.baseCurrencyCode,
      allSettled,
      balances: Object.fromEntries(balances),
      transfers: transfersDTO,
      payments: paymentsDTO,
    },
  };
}

/**
 * Batch-load many bills' contexts in 2 waves (bill+members+items, then claims),
 * independent of bill count. Mirrors `loadTripsBatch`; `loadBill` wraps it.
 */
export async function loadBillsBatch(billIds: string[]): Promise<Map<string, BillContext>> {
  const out = new Map<string, BillContext>();
  if (billIds.length === 0) return out;

  // Wave 1: bill rows + members + items are independent — run together.
  const [billRows, memberRows, itemRows] = await Promise.all([
    db.select().from(s.bills).where(and(inArray(s.bills.id, billIds), isNull(s.bills.deletedAt))),
    db
      .select()
      .from(s.billMembers)
      .where(inArray(s.billMembers.billId, billIds))
      .orderBy(s.billMembers.sortOrder),
    db.select().from(s.billItems).where(inArray(s.billItems.billId, billIds)).orderBy(s.billItems.sortOrder),
  ]);

  // Wave 2: claims depend on the item ids.
  const itemIds = itemRows.map((i) => i.id);
  const claimRows = itemIds.length
    ? await db.select().from(s.billItemClaims).where(inArray(s.billItemClaims.billItemId, itemIds))
    : [];

  const membersByBill = groupBy(memberRows, (m) => m.billId);
  const itemsByBill = groupBy(itemRows, (i) => i.billId);
  const claimsByItem = groupBy(claimRows, (c) => c.billItemId);

  for (const bill of billRows) {
    out.set(bill.id, {
      bill,
      members: membersByBill.get(bill.id) ?? [],
      items: (itemsByBill.get(bill.id) ?? []).map((it) => ({
        ...it,
        claimedBy: (claimsByItem.get(it.id) ?? []).map((c) => c.memberId),
      })),
    });
  }
  return out;
}

export async function loadBill(billId: string): Promise<BillContext | null> {
  const map = await loadBillsBatch([billId]);
  return map.get(billId) ?? null;
}

export function toBillMinor(ctx: BillContext): BillMinor {
  return {
    currency: ctx.bill.currencyCode as CurrencyCode,
    paidBy: ctx.bill.paidByMemberId ?? ctx.members[0]?.id ?? "",
    members: ctx.members.map((m) => ({ id: m.id })),
    items: ctx.items.map((it) => ({
      id: it.id,
      priceMinor: it.priceMinor,
      alcohol: it.alcohol,
      claimedBy: it.claimedBy,
    })),
    discountType: ctx.bill.discountType,
    foodDiscountPctBps: ctx.bill.foodDiscountPctBps,
    foodDiscountMinor: ctx.bill.foodDiscountMinor,
    discountSplit: ctx.bill.discountSplit,
    serviceRateBps: ctx.bill.serviceRateBps,
    vatRateBps: ctx.bill.vatRateBps,
  };
}

export function breakdownDTO(rc: ReceiptComputationMinor) {
  return {
    perNet: Object.fromEntries(rc.perNet),
    gross: Object.fromEntries(rc.gross),
    food: Object.fromEntries(rc.food),
    foodSub: rc.foodSub,
    alcSub: rc.alcSub,
    disc: rc.disc,
    service: rc.service,
    vat: rc.vat,
    net: rc.net,
  };
}

export function toBillDTO(ctx: BillContext, meId: string | null) {
  const bm = toBillMinor(ctx);
  const rc = billSharesMinor(bm);
  return {
    id: ctx.bill.id,
    name: ctx.bill.name,
    icon: ctx.bill.icon,
    currency: ctx.bill.currencyCode,
    paidByMemberId: ctx.bill.paidByMemberId,
    createdAt: ctx.bill.createdAt,
    updatedAt: ctx.bill.updatedAt,
    discountType: ctx.bill.discountType,
    foodDiscountPctBps: ctx.bill.foodDiscountPctBps,
    foodDiscountMinor: ctx.bill.foodDiscountMinor,
    discountSplit: ctx.bill.discountSplit,
    serviceRateBps: ctx.bill.serviceRateBps,
    vatRateBps: ctx.bill.vatRateBps,
    members: ctx.members.map((m) => ({
      id: m.id,
      name: m.name,
      initial: m.initial,
      color: m.color,
      status: m.status,
      isMe: m.profileId != null && m.profileId === meId,
    })),
    items: ctx.items.map((it) => ({
      id: it.id,
      name: it.name,
      priceMinor: it.priceMinor,
      alcohol: it.alcohol,
      quantity: it.quantity,
      claimedBy: it.claimedBy,
      addedByMemberId: it.addedByMemberId ?? null,
    })),
    breakdown: breakdownDTO(rc),
  };
}

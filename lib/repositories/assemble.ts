import { and, desc, eq, inArray, isNull } from "drizzle-orm";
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

export async function loadTrip(tripId: string): Promise<TripContext | null> {
  const [trip] = await db
    .select()
    .from(s.trips)
    .where(and(eq(s.trips.id, tripId), isNull(s.trips.deletedAt)));
  if (!trip) return null;

  const members = await db
    .select()
    .from(s.tripMembers)
    .where(eq(s.tripMembers.tripId, tripId))
    .orderBy(s.tripMembers.createdAt);
  const curRows = await db
    .select()
    .from(s.tripCurrencies)
    .where(eq(s.tripCurrencies.tripId, tripId));
  const expenseRows = await db
    .select()
    .from(s.expenses)
    .where(and(eq(s.expenses.tripId, tripId), isNull(s.expenses.deletedAt)))
    .orderBy(desc(s.expenses.createdAt));

  const expenseIds = expenseRows.map((e) => e.id);
  const itemRows = expenseIds.length
    ? await db
        .select()
        .from(s.expenseItems)
        .where(inArray(s.expenseItems.expenseId, expenseIds))
        .orderBy(s.expenseItems.sortOrder)
    : [];
  const itemIds = itemRows.map((i) => i.id);
  const claimRows = itemIds.length
    ? await db.select().from(s.expenseItemClaims).where(inArray(s.expenseItemClaims.expenseItemId, itemIds))
    : [];
  const partRows = expenseIds.length
    ? await db.select().from(s.expenseParticipants).where(inArray(s.expenseParticipants.expenseId, expenseIds))
    : [];
  const payments = await db
    .select()
    .from(s.settlementPayments)
    .where(eq(s.settlementPayments.tripId, tripId))
    .orderBy(desc(s.settlementPayments.createdAt));

  const claimsByItem = groupBy(claimRows, (c) => c.expenseItemId);
  const partsByExp = groupBy(partRows, (p) => p.expenseId);
  const itemsByExp = groupBy(itemRows, (i) => i.expenseId);

  const expenses = expenseRows.map((e) => ({
    ...e,
    participants: (partsByExp.get(e.id) ?? []).map((p) => p.memberId),
    items: (itemsByExp.get(e.id) ?? []).map((it) => ({
      ...it,
      claimedBy: (claimsByItem.get(it.id) ?? []).map((c) => c.memberId),
    })),
  }));

  return { trip, members, currencies: curRows.map((c) => c.currencyCode), expenses, payments };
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

export async function loadBill(billId: string): Promise<BillContext | null> {
  const [bill] = await db
    .select()
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) return null;

  const members = await db
    .select()
    .from(s.billMembers)
    .where(eq(s.billMembers.billId, billId))
    .orderBy(s.billMembers.sortOrder);
  const itemRows = await db
    .select()
    .from(s.billItems)
    .where(eq(s.billItems.billId, billId))
    .orderBy(s.billItems.sortOrder);
  const itemIds = itemRows.map((i) => i.id);
  const claimRows = itemIds.length
    ? await db.select().from(s.billItemClaims).where(inArray(s.billItemClaims.billItemId, itemIds))
    : [];
  const claimsByItem = groupBy(claimRows, (c) => c.billItemId);

  const items = itemRows.map((it) => ({
    ...it,
    claimedBy: (claimsByItem.get(it.id) ?? []).map((c) => c.memberId),
  }));
  return { bill, members, items };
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

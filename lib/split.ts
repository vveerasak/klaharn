import type {
  Bill,
  Expense,
  Item,
  Receipt,
  Transfer,
  Trip,
} from "./types";
import { toBase } from "./currency";

const num = (v: number | string): number => parseFloat(String(v)) || 0;

/* ---------------------------- receipt (bill) math ---------------------------- */

export function billTotal(items: Item[]): number {
  return items.reduce((s, it) => s + (num(it.price) || 0), 0);
}

export function foodSubtotal(items: Item[]): number {
  return (items || [])
    .filter((i) => !i.alcohol)
    .reduce((s, i) => s + num(i.price), 0);
}

export function alcoholSubtotal(items: Item[]): number {
  return (items || [])
    .filter((i) => i.alcohol)
    .reduce((s, i) => s + num(i.price), 0);
}

/** Discount amount in the receipt's own currency (clamped to the food subtotal). */
export function receiptDiscount(r: Receipt): number {
  const fs = foodSubtotal(r.items);
  const amt =
    r.discountType === "percent"
      ? fs * (num(r.foodDiscountPct) / 100)
      : num(r.foodDiscount);
  return Math.min(Math.max(0, amt), fs);
}

export interface ReceiptComputation {
  gross: Record<string, number>;
  food: Record<string, number>;
  perNet: Record<string, number>;
  foodSub: number;
  alcSub: number;
  disc: number;
  service: number;
  vat: number;
  net: number;
  equalSplit: boolean;
  scRate: number;
  vatRate: number;
}

/**
 * Per-person NET shares in the receipt's OWN currency.
 * `pool` = fallback claim set + equal-discount denominator.
 *
 * Semantics (ported verbatim from the prototype):
 *  - Percentage discount hits the food subtotal only (alcohol excluded) and is
 *    always distributed proportionally to each person's food share.
 *  - A fixed-amount discount may instead be split equally when
 *    `discountType !== 'percent' && discountSplit === 'equal'`.
 *  - Service charge applies on the post-discount amount; VAT on (post-discount + service).
 *  - Per-person net = afterDiscount + service + vat.
 */
export function receiptCompute(r: Receipt, pool: string[]): ReceiptComputation {
  const items = r.items || [];
  const gross: Record<string, number> = {};
  const food: Record<string, number> = {};
  pool.forEach((id) => {
    gross[id] = 0;
    food[id] = 0;
  });

  items.forEach((it) => {
    const cl = it.claimedBy && it.claimedBy.length ? it.claimedBy : pool;
    const p = num(it.price);
    const per = p / cl.length;
    cl.forEach((id) => {
      if (gross[id] == null) {
        gross[id] = 0;
        food[id] = 0;
      }
      gross[id] += per;
      if (!it.alcohol) food[id] += per;
    });
  });

  const foodSub = foodSubtotal(items);
  const alcSub = alcoholSubtotal(items);
  const disc = receiptDiscount(r);
  const equalSplit = r.discountType !== "percent" && r.discountSplit === "equal";
  const scRate = num(r.serviceRate) / 100;
  const vatRate = num(r.vatRate) / 100;

  const ids = Object.keys(gross);
  const N = pool.length || 1;
  const perNet: Record<string, number> = {};
  let discAgg = 0;
  let scAgg = 0;
  let vatAgg = 0;
  let netAgg = 0;

  ids.forEach((id) => {
    const base = gross[id] || 0;
    const fb = food[id] || 0;
    let dp = equalSplit ? disc / N : foodSub > 0 ? (fb / foodSub) * disc : 0;
    dp = Math.min(dp, base);
    const afterD = base - dp;
    const scp = afterD * scRate;
    const vtp = (afterD + scp) * vatRate;
    const np = afterD + scp + vtp;
    perNet[id] = np;
    discAgg += dp;
    scAgg += scp;
    vatAgg += vtp;
    netAgg += np;
  });

  return {
    gross,
    food,
    perNet,
    foodSub,
    alcSub,
    disc: discAgg,
    service: scAgg,
    vat: vatAgg,
    net: netAgg,
    equalSplit,
    scRate,
    vatRate,
  };
}

/* ---------------------------- trip expense helpers ---------------------------- */

export function expIsItems(e: Expense): boolean {
  return e.splitMode === "items" && !!e.items && e.items.length > 0;
}

/** Item-mode expenses claim against ALL members; equal-mode against participants. */
export function expPool(t: Trip, e: Expense): string[] {
  return e.splitMode === "items" ? t.members.map((m) => m.id) : e.participants;
}

/** Total of an expense in its own currency. */
export function expNet(t: Trip, e: Expense): number {
  return expIsItems(e)
    ? receiptCompute(e, expPool(t, e)).net
    : num(e.amount);
}

export function tripTotal(t: Trip): number {
  return t.expenses.reduce(
    (s, e) => s + toBase(expNet(t, e), e.currency, t.currency),
    0,
  );
}

export function tripCurs(t: Trip): Trip["currencies"] {
  return t.currencies && t.currencies.length ? t.currencies : [t.currency];
}

/* ---------------------------- balances & transfers ---------------------------- */

/** Per-member owed amount for one expense, in the trip's base currency. */
export function shares(t: Trip, e: Expense): Record<string, number> {
  const out: Record<string, number> = {};
  t.members.forEach((m) => (out[m.id] = 0));
  if (expIsItems(e)) {
    const rc = receiptCompute(e, expPool(t, e));
    Object.keys(rc.perNet).forEach((id) => {
      if (out[id] != null) out[id] += toBase(rc.perNet[id], e.currency, t.currency);
    });
  } else {
    const per =
      toBase(num(e.amount), e.currency, t.currency) / e.participants.length;
    e.participants.forEach((id) => (out[id] += per));
  }
  return out;
}

/** Net per member: + amount paid, − their share. Positive = should receive. */
export function balances(t: Trip): Record<string, number> {
  const net: Record<string, number> = {};
  t.members.forEach((m) => (net[m.id] = 0));
  t.expenses.forEach((e) => {
    const sh = shares(t, e);
    let tot = 0;
    t.members.forEach((m) => {
      net[m.id] -= sh[m.id];
      tot += sh[m.id];
    });
    net[e.paidBy] += tot;
  });
  return net;
}

/** Minimal settle-up: round nets, greedily match largest creditor ↔ debtor. */
export function transfers(t: Trip): Transfer[] {
  const net = balances(t);
  const cred: { id: string; v: number }[] = [];
  const deb: { id: string; v: number }[] = [];
  Object.keys(net).forEach((id) => {
    const v = Math.round(net[id]);
    if (v > 0) cred.push({ id, v });
    else if (v < 0) deb.push({ id, v: -v });
  });
  cred.sort((a, b) => b.v - a.v);
  deb.sort((a, b) => b.v - a.v);
  const res: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < deb.length && j < cred.length) {
    const amt = Math.min(deb[i].v, cred[j].v);
    res.push({ from: deb[i].id, to: cred[j].id, amount: amt });
    deb[i].v -= amt;
    cred[j].v -= amt;
    if (deb[i].v === 0) i++;
    if (cred[j].v === 0) j++;
  }
  return res;
}

/** Bill (Eat) per-person totals in the bill's own currency. */
export function billShares(bill: Bill): ReceiptComputation {
  const pool = bill.members.map((m) => m.id);
  return receiptCompute(bill, pool);
}

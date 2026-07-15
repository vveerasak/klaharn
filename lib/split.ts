import type {
  Bill,
  CurrencyCode,
  Expense,
  Item,
  Receipt,
  Transfer,
  Trip,
} from "./types";
import { rateOn } from "./currency";
import { CURRENT_USER_ID } from "./constants";

const num = (v: number | string | undefined): number => parseFloat(String(v ?? "")) || 0;

/* ---------------------------- identity / permissions ---------------------------- */

/**
 * The acting member for the current user in a trip. A joined guest's per-browser
 * identity wins; otherwise the member linked to the signed-in profile (`isMe`,
 * e.g. the creator/owner); else the mock fallback.
 */
export function effMe(t: Trip, joinedAs: Record<string, string> = {}): string {
  return (
    (t && joinedAs && joinedAs[t.id]) ||
    t?.members.find((m) => m.isMe)?.id ||
    CURRENT_USER_ID
  );
}

/**
 * True if the acting user owns the trip (owner-only actions like delete/remove).
 * Fails CLOSED: an unidentifiable or stale acting id (e.g. a guest whose joined
 * member was removed) is NOT the owner, so it never inherits owner powers.
 */
export function amOwner(t: Trip, joinedAs: Record<string, string> = {}): boolean {
  const me = effMe(t, joinedAs);
  const m = t && t.members.find((x) => x.id === me);
  return !!m && /เจ้าของ/.test(m.role ?? "");
}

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

/**
 * Trip-primary per 1 unit of the expense currency — used for the shared ledger
 * (totals / balances / settle-up). Always the rate-of-day; the manual rate is a
 * personal home-currency concern (see `expHomeRate`), not a settlement rate.
 */
export function expRate(t: Trip, e: Expense): number {
  if (!e || e.currency === t.currency) return 1;
  return rateOn(e.currency, e.date) / rateOn(t.currency, e.date);
}

/** Convert a value in the expense's currency into the trip primary currency. */
export function expToBase(t: Trip, e: Expense, v: number): number {
  return v * expRate(t, e);
}

/**
 * Home-currency (personal) per 1 unit of the expense currency. This is the FX a
 * traveller cares about — "what did this cost me in my own money" — so it uses
 * the expense's manual rate when set (pre-bought FX), else the rate-of-day.
 * Identity when the expense is already in the home currency.
 */
export function expHomeRate(e: Expense, homeCur: CurrencyCode): number {
  if (!e || e.currency === homeCur) return 1;
  const mr = num(e.manualRate);
  if (mr > 0) return mr;
  return rateOn(e.currency, e.date) / rateOn(homeCur, e.date);
}

/** Convert a value in the expense's currency into the viewer's home currency. */
export function expToHome(e: Expense, homeCur: CurrencyCode, v: number): number {
  return v * expHomeRate(e, homeCur);
}

export function tripTotal(t: Trip): number {
  return t.expenses.reduce((s, e) => s + expToBase(t, e, expNet(t, e)), 0);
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
      if (out[id] != null) out[id] += expToBase(t, e, rc.perNet[id]);
    });
  } else {
    const per = expToBase(t, e, num(e.amount)) / e.participants.length;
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
  // Recorded repayments: debtor's negative moves toward 0, creditor's positive drops.
  (t.payments ?? []).forEach((p) => {
    const amt = num(p.amount);
    if (net[p.from] != null) net[p.from] += amt;
    if (net[p.to] != null) net[p.to] -= amt;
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

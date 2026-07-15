import { allocate, allocateEqual } from "./allocate";
import { convertMinorWith, rateScaled } from "./currency";
import { receiptComputeMinor } from "./receipt";
import type {
  BillMinor,
  ExpenseMinor,
  ReceiptComputationMinor,
  Transfer,
  TripMinor,
} from "./types";

export function expIsItems(e: ExpenseMinor): boolean {
  return e.splitMode === "items" && e.items.length > 0;
}

/** Items-mode claims against ALL members; equal-mode against participants. */
export function expPool(t: TripMinor, e: ExpenseMinor): string[] {
  return e.splitMode === "items" ? t.members.map((m) => m.id) : e.participants;
}

/** Total of one expense in its OWN currency. */
export function expNetMinor(t: TripMinor, e: ExpenseMinor): bigint {
  return expIsItems(e) ? receiptComputeMinor(e, expPool(t, e)).net : e.amountMinor;
}

/** THB-per-1-major × RATE_SCALE for an expense (snapshot if present, else global). */
function expRateScaled(e: ExpenseMinor): bigint {
  return e.fxRateScaled ?? rateScaled(e.currency);
}

/** THB-per-1-major × RATE_SCALE for the trip base (snapshot if present, else global). */
function baseRateScaledOf(t: TripMinor): bigint {
  return t.baseRateScaled ?? rateScaled(t.baseCurrency);
}

/** Convert an expense total to the trip base using the expense's snapshot rate. */
function expToBase(t: TripMinor, e: ExpenseMinor, amountMinor: bigint): bigint {
  return convertMinorWith(amountMinor, e.currency, t.baseCurrency, expRateScaled(e), baseRateScaledOf(t));
}

/**
 * Per-member owed amount for one expense, in the trip's BASE currency.
 * The expense total is converted to base ONCE, then `allocate`d across members
 * so FX rounding never cascades and Σ shares === converted total.
 */
export function sharesMinor(t: TripMinor, e: ExpenseMinor): Map<string, bigint> {
  const out = new Map<string, bigint>();
  for (const m of t.members) out.set(m.id, 0n);

  if (expIsItems(e)) {
    const rc = receiptComputeMinor(e, expPool(t, e));
    const totalBase = expToBase(t, e, rc.net);
    const ids = t.members.map((m) => m.id);
    const weights = ids.map((id) => rc.perNet.get(id) ?? 0n);
    const parts = allocate(totalBase, weights);
    ids.forEach((id, i) => out.set(id, parts[i]));
  } else {
    if (e.participants.length === 0) return out;
    const totalBase = expToBase(t, e, e.amountMinor);
    const parts = allocateEqual(totalBase, e.participants.length);
    e.participants.forEach((id, i) => out.set(id, (out.get(id) ?? 0n) + parts[i]));
  }
  return out;
}

/** Net per member: + amount paid, − their share. Σ === 0 exactly. */
export function balancesMinor(t: TripMinor): Map<string, bigint> {
  const net = new Map<string, bigint>();
  for (const m of t.members) net.set(m.id, 0n);

  for (const e of t.expenses) {
    const sh = sharesMinor(t, e);
    let tot = 0n;
    for (const m of t.members) {
      const s = sh.get(m.id) ?? 0n;
      net.set(m.id, (net.get(m.id) ?? 0n) - s);
      tot += s;
    }
    if (net.has(e.paidBy)) net.set(e.paidBy, (net.get(e.paidBy) ?? 0n) + tot);
  }

  // Recorded repayments settle debt: debtor's negative net moves toward 0,
  // creditor's positive net drops by the same amount. Σ net stays 0.
  for (const p of t.payments ?? []) {
    if (net.has(p.from)) net.set(p.from, (net.get(p.from) ?? 0n) + p.amountMinor);
    if (net.has(p.to)) net.set(p.to, (net.get(p.to) ?? 0n) - p.amountMinor);
  }
  return net;
}

/** Minimal settle-up: greedily match largest creditor ↔ debtor over integer nets. */
export function transfersMinor(t: TripMinor): Transfer[] {
  const net = balancesMinor(t);
  const cred: Array<{ id: string; v: bigint }> = [];
  const deb: Array<{ id: string; v: bigint }> = [];
  for (const [id, v] of net) {
    if (v > 0n) cred.push({ id, v });
    else if (v < 0n) deb.push({ id, v: -v });
  }
  const byValDesc = (a: { v: bigint }, b: { v: bigint }) => (a.v === b.v ? 0 : a.v > b.v ? -1 : 1);
  cred.sort(byValDesc);
  deb.sort(byValDesc);

  const res: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < deb.length && j < cred.length) {
    const amt = deb[i].v < cred[j].v ? deb[i].v : cred[j].v;
    res.push({ from: deb[i].id, to: cred[j].id, amountMinor: amt });
    deb[i].v -= amt;
    cred[j].v -= amt;
    if (deb[i].v === 0n) i++;
    if (cred[j].v === 0n) j++;
  }
  return res;
}

/** Whole-trip total in the trip's base currency. */
export function tripTotalMinor(t: TripMinor): bigint {
  return t.expenses.reduce((s, e) => s + expToBase(t, e, expNetMinor(t, e)), 0n);
}

/** Eat bill per-person totals in the bill's own currency. */
export function billSharesMinor(bill: BillMinor): ReceiptComputationMinor {
  return receiptComputeMinor(
    bill,
    bill.members.map((m) => m.id),
  );
}

import { describe, expect, it } from "vitest";
import {
  balances,
  billShares,
  receiptCompute,
  shares,
  transfers,
  tripTotal,
} from "./split";
import { SEED_EAT_BILLS, SEED_TRIPS } from "./seed";
import { toBase } from "./currency";
import type { Trip } from "./types";

const t1 = SEED_TRIPS[0];
const t2 = SEED_TRIPS[1];

describe("balances", () => {
  it("nets to ~0 across all members (money is conserved)", () => {
    for (const t of SEED_TRIPS) {
      const net = balances(t);
      const sum = Object.values(net).reduce((s, v) => s + v, 0);
      expect(Math.abs(sum)).toBeLessThan(1e-6);
    }
  });

  it("equals total paid minus total owed for each member", () => {
    const net = balances(t1);
    // Manually: paid by member − sum of that member's shares across expenses.
    const paid: Record<string, number> = {};
    const owed: Record<string, number> = {};
    t1.members.forEach((m) => {
      paid[m.id] = 0;
      owed[m.id] = 0;
    });
    t1.expenses.forEach((e) => {
      const sh = shares(t1, e);
      let tot = 0;
      t1.members.forEach((m) => {
        owed[m.id] += sh[m.id];
        tot += sh[m.id];
      });
      paid[e.paidBy] += tot;
    });
    t1.members.forEach((m) => {
      expect(net[m.id]).toBeCloseTo(paid[m.id] - owed[m.id], 6);
    });
  });

  it("credits the payer the full converted expense total", () => {
    // Single-expense trip: payer's net should equal expense total minus own share.
    const solo: Trip = { ...t2, expenses: [t2.expenses[0]] };
    const e = t2.expenses[0];
    const net = balances(solo);
    const totalBase = toBase(e.amount, e.currency, solo.currency);
    const perHead = totalBase / e.participants.length;
    expect(net[e.paidBy]).toBeCloseTo(totalBase - perHead, 6);
  });
});

describe("transfers", () => {
  it("settles everyone to zero after the proposed transfers", () => {
    for (const t of SEED_TRIPS) {
      const net = balances(t);
      const rounded: Record<string, number> = {};
      Object.keys(net).forEach((id) => (rounded[id] = Math.round(net[id])));
      transfers(t).forEach((tr) => {
        rounded[tr.from] += tr.amount;
        rounded[tr.to] -= tr.amount;
      });
      // Every member ends at (rounded) zero, ignoring the ±1 rounding residue.
      Object.values(rounded).forEach((v) => expect(Math.abs(v)).toBeLessThanOrEqual(1));
    }
  });

  it("is minimal: never exceeds (members - 1) transfers", () => {
    for (const t of SEED_TRIPS) {
      expect(transfers(t).length).toBeLessThanOrEqual(t.members.length - 1);
    }
  });

  it("only moves money from debtors to creditors, in positive amounts", () => {
    const net = balances(t1);
    transfers(t1).forEach((tr) => {
      expect(tr.amount).toBeGreaterThan(0);
      expect(Math.round(net[tr.from])).toBeLessThan(0); // debtor
      expect(Math.round(net[tr.to])).toBeGreaterThan(0); // creditor
    });
  });
});

describe("receiptCompute (Eat bill math)", () => {
  const b1 = SEED_EAT_BILLS[0];

  it("food subtotal excludes alcohol; discount clamps to food subtotal", () => {
    const rc = billShares(b1);
    // food items: 120+180+150+40+220+60 = 770 ; alcohol: 210
    expect(rc.foodSub).toBeCloseTo(770, 6);
    expect(rc.alcSub).toBeCloseTo(210, 6);
    // 10% of 770 = 77
    expect(rc.disc).toBeCloseTo(77, 6);
  });

  it("applies service on post-discount and VAT on (post-discount + service)", () => {
    const rc = billShares(b1);
    const afterD = rc.foodSub + rc.alcSub - rc.disc; // gross(claimed) minus discount
    // Note: gross sums only over claimed items; x6 (น้ำเปล่า) is unclaimed so is
    // distributed across the whole pool via the fallback — total gross still = 980.
    const grossTotal = Object.values(rc.gross).reduce((s, v) => s + v, 0);
    expect(grossTotal).toBeCloseTo(980, 6);
    const expectedService = (grossTotal - rc.disc) * rc.scRate;
    expect(rc.service).toBeCloseTo(expectedService, 4);
    const expectedVat = (grossTotal - rc.disc + rc.service) * rc.vatRate;
    expect(rc.vat).toBeCloseTo(expectedVat, 4);
    expect(afterD).toBeCloseTo(grossTotal - rc.disc, 6);
  });

  it("per-person nets sum to the bill net total", () => {
    const rc = billShares(b1);
    const sum = Object.values(rc.perNet).reduce((s, v) => s + v, 0);
    expect(sum).toBeCloseTo(rc.net, 4);
  });
});

describe("tripTotal", () => {
  it("sums each expense converted into the trip's primary currency", () => {
    const total = tripTotal(t1);
    expect(total).toBeGreaterThan(0);
    // Trip primary is JPY; equal expenses already in JPY, so total >= their sum.
    expect(Math.round(total)).toBeGreaterThanOrEqual(48000 + 29000 + 8500);
  });
});

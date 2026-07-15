import { describe, expect, it } from "vitest";
import { SEED_TRIPS } from "@/lib/seed";
import { tripToMinor } from "@/lib/money/adapt";
import { fmtMinorRounded } from "@/lib/money/currency";
import {
  balancesMinor,
  expNetMinor,
  transfersMinor,
  tripTotalMinor,
} from "@/lib/money/trip";
import type { TripMinor } from "@/lib/money/types";

const t1 = tripToMinor(SEED_TRIPS.find((t) => t.id === "t1")!);
const t2 = tripToMinor(SEED_TRIPS.find((t) => t.id === "t2")!);

function assertSettles(t: TripMinor) {
  const bal = balancesMinor(t);
  let total = 0n;
  for (const v of bal.values()) total += v;
  expect(total).toBe(0n); // balances always net to zero

  const work = new Map(bal);
  const transfers = transfersMinor(t);
  for (const tr of transfers) {
    work.set(tr.from, (work.get(tr.from) ?? 0n) + tr.amountMinor);
    work.set(tr.to, (work.get(tr.to) ?? 0n) - tr.amountMinor);
  }
  for (const v of work.values()) expect(v).toBe(0n); // transfers settle everyone
  expect(transfers.length).toBeLessThanOrEqual(t.members.length - 1); // minimal-ish
}

describe("trip balances & transfers", () => {
  it("t1 (โตเกียว) settles to zero", () => assertSettles(t1));
  it("t2 (เชียงใหม่) settles to zero", () => assertSettles(t2));

  it("t1 item-mode expense e3 (Izakaya) reconciles: 12,800 + 10% service = 14,080", () => {
    const e3 = t1.expenses.find((e) => e.id === "e3")!;
    expect(expNetMinor(t1, e3)).toBe(14080n);
  });

  it("trip totals match the prototype", () => {
    expect(tripTotalMinor(t1)).toBe(99580n);
    expect(fmtMinorRounded(tripTotalMinor(t1), "JPY")).toBe("¥99,580");
    expect(tripTotalMinor(t2)).toBe(402000n);
    expect(fmtMinorRounded(tripTotalMinor(t2), "THB")).toBe("฿4,020");
  });
});

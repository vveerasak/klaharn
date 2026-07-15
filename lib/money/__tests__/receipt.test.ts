import { describe, expect, it } from "vitest";
import { SEED_EAT_BILLS } from "@/lib/seed";
import { billShares } from "@/lib/split";
import { billToMinor } from "@/lib/money/adapt";
import { fmtMinorRounded, toMinor } from "@/lib/money/currency";
import { receiptComputeMinor } from "@/lib/money/receipt";
import { billSharesMinor } from "@/lib/money/trip";

describe("receiptComputeMinor — prototype parity + reconciliation", () => {
  for (const bill of SEED_EAT_BILLS) {
    it(`bill ${bill.id} (${bill.name}) reconciles and matches prototype fmt`, () => {
      const proto = billShares(bill);
      const eng = billSharesMinor(billToMinor(bill));

      // Σ per-person === net, exactly (no drift).
      let sum = 0n;
      for (const v of eng.perNet.values()) sum += v;
      expect(sum).toBe(eng.net);

      // Every per-person amount matches the prototype to the whole-baht display.
      for (const m of bill.members) {
        expect(fmtMinorRounded(eng.perNet.get(m.id) ?? 0n, bill.currency)).toBe(
          fmtMinorRounded(toMinor(proto.perNet[m.id] ?? 0, bill.currency), bill.currency),
        );
      }
      expect(fmtMinorRounded(eng.net, bill.currency)).toBe(
        fmtMinorRounded(toMinor(proto.net, bill.currency), bill.currency),
      );
    });
  }

  it("bill b1 — exact integer figures in satang", () => {
    const b1 = SEED_EAT_BILLS.find((b) => b.id === "b1")!;
    const eng = billSharesMinor(billToMinor(b1));

    expect(eng.gross.get("p1")).toBe(20000n);
    expect(eng.gross.get("p2")).toBe(31000n);
    expect(eng.gross.get("p3")).toBe(32500n);
    expect(eng.gross.get("p4")).toBe(14500n);
    expect(eng.foodSub).toBe(77000n);
    expect(eng.alcSub).toBe(21000n);
    expect(eng.disc).toBe(7700n);
    expect(eng.service).toBe(9030n);
    expect(eng.vat).toBe(6953n);
    expect(eng.net).toBe(106283n); // ฿1,062.83

    expect(eng.perNet.get("p1")).toBe(22010n);
    expect(eng.perNet.get("p2")).toBe(33662n);
    expect(eng.perNet.get("p3")).toBe(35251n);
    expect(eng.perNet.get("p4")).toBe(15360n);

    // displayed total matches the prototype screenshot (฿1,063)
    expect(fmtMinorRounded(eng.net, "THB")).toBe("฿1,063");
  });

  it("empty claim set falls back to the whole pool", () => {
    const eng = receiptComputeMinor(
      {
        items: [{ id: "x", priceMinor: 900n, alcohol: false, claimedBy: [] }],
        discountType: "percent",
        foodDiscountPctBps: 0,
        foodDiscountMinor: 0n,
        discountSplit: "proportional",
        serviceRateBps: 0,
        vatRateBps: 0,
      },
      ["a", "b", "c"],
    );
    expect(eng.gross.get("a")).toBe(300n);
    expect(eng.gross.get("b")).toBe(300n);
    expect(eng.gross.get("c")).toBe(300n);
    expect(eng.net).toBe(900n);
  });

  it("percentage discount excludes alcohol and clamps to the food subtotal", () => {
    const eng = receiptComputeMinor(
      {
        items: [
          { id: "food", priceMinor: 10000n, alcohol: false, claimedBy: ["a"] },
          { id: "beer", priceMinor: 5000n, alcohol: true, claimedBy: ["a"] },
        ],
        discountType: "percent",
        foodDiscountPctBps: 5000, // 50%
        foodDiscountMinor: 0n,
        discountSplit: "proportional",
        serviceRateBps: 0,
        vatRateBps: 0,
      },
      ["a"],
    );
    expect(eng.foodSub).toBe(10000n);
    expect(eng.alcSub).toBe(5000n);
    expect(eng.disc).toBe(5000n); // 50% of food only
    expect(eng.net).toBe(10000n); // 15000 gross − 5000 discount
  });
});

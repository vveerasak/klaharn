import { describe, expect, it } from "vitest";
import { allocate, allocateClampedEqual, allocateEqual, roundDiv } from "@/lib/money/allocate";

const sum = (xs: bigint[]) => xs.reduce((s, x) => s + x, 0n);

describe("roundDiv (half-up)", () => {
  it("rounds halves up and truncates below", () => {
    expect(roundDiv(5n, 2n)).toBe(3n); // 2.5 → 3
    expect(roundDiv(4n, 8n)).toBe(1n); // 0.5 → 1
    expect(roundDiv(3n, 8n)).toBe(0n); // 0.375 → 0
    expect(roundDiv(69531000n, 10000n)).toBe(6953n); // b1 VAT base
    expect(roundDiv(0n, 100n)).toBe(0n);
  });
  it("throws on divide-by-zero", () => {
    expect(() => roundDiv(1n, 0n)).toThrow();
  });
});

describe("allocate (largest-remainder)", () => {
  it("distributes indivisible totals deterministically", () => {
    expect(allocate(100n, [1n, 1n, 1n])).toEqual([34n, 33n, 33n]);
    expect(allocate(10n, [1n, 1n, 1n])).toEqual([4n, 3n, 3n]);
  });

  it("b1 discount split is exact (no leftover)", () => {
    expect(allocate(7700n, [13000n, 24000n, 25500n, 14500n])).toEqual([1300n, 2400n, 2550n, 1450n]);
  });

  it("all-zero weights fall back to an equal split", () => {
    expect(allocate(5n, [0n, 0n, 0n])).toEqual([2n, 2n, 1n]);
    expect(allocate(0n, [0n, 0n])).toEqual([0n, 0n]);
  });

  it("Σ === total for many totals × weight-vectors (the anti-drift invariant)", () => {
    const totals = [0n, 1n, 2n, 7n, 10n, 100n, 999n, 12345n, 106283n];
    const weightSets: bigint[][] = [
      [1n],
      [1n, 1n],
      [1n, 1n, 1n],
      [0n, 0n],
      [3n, 1n],
      [5n, 0n, 2n],
      [13000n, 24000n, 25500n, 14500n],
      [1n, 2n, 3n, 4n, 5n],
    ];
    for (const total of totals) {
      for (const ws of weightSets) {
        const parts = allocate(total, ws);
        expect(parts.length).toBe(ws.length);
        expect(sum(parts)).toBe(total);
        for (const p of parts) expect(p >= 0n).toBe(true);
      }
    }
  });
});

describe("allocateEqual / allocateClampedEqual", () => {
  it("equal split always reconciles", () => {
    expect(allocateEqual(100n, 3)).toEqual([34n, 33n, 33n]);
    expect(sum(allocateEqual(1000n, 7))).toBe(1000n);
    expect(allocateEqual(50n, 0)).toEqual([]);
  });

  it("clamped-equal binds per-person caps with no redistribution", () => {
    expect(allocateClampedEqual(100n, [10n, 10n, 10n])).toEqual([10n, 10n, 10n]);
    expect(allocateClampedEqual(30n, [100n, 100n, 100n])).toEqual([10n, 10n, 10n]);
  });
});

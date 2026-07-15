import { describe, expect, it } from "vitest";
import { convertMinor, fromMinor, toMinor } from "@/lib/money/currency";

describe("toMinor / fromMinor", () => {
  it("parses major → minor without float error", () => {
    expect(toMinor("120.50", "THB")).toBe(12050n);
    expect(toMinor(120.5, "THB")).toBe(12050n);
    expect(toMinor("12800", "JPY")).toBe(12800n); // exponent 0
    expect(toMinor(12800, "JPY")).toBe(12800n);
    expect(toMinor("1,234.5", "THB")).toBe(123450n); // thousands separators tolerated
    expect(toMinor("", "THB")).toBe(0n);
  });

  it("rounds excess fractional digits half-up with carry", () => {
    expect(toMinor("1.999", "THB")).toBe(200n); // → 2.00
    expect(toMinor("0.005", "THB")).toBe(1n); // → 0.01
    expect(toMinor("12800.6", "JPY")).toBe(12801n); // rounds to whole yen
  });

  it("round-trips", () => {
    expect(fromMinor(12050n, "THB")).toBe("120.50");
    expect(fromMinor(12800n, "JPY")).toBe("12800");
    expect(fromMinor(toMinor("36.00", "USD"), "USD")).toBe("36.00");
    expect(fromMinor(toMinor("990", "JPY"), "JPY")).toBe("990");
  });
});

describe("convertMinor (integer FX, THB pivot)", () => {
  it("is the identity for same-currency conversions", () => {
    expect(convertMinor(12800n, "JPY", "JPY")).toBe(12800n);
    expect(convertMinor(99999n, "THB", "THB")).toBe(99999n);
  });

  it("reproduces the JPY→THB 0.24 shortcut to the satang", () => {
    // 99,580 yen × 0.24 = 23,899.20 THB = 2,389,920 satang
    expect(convertMinor(99580n, "JPY", "THB")).toBe(2389920n);
  });

  it("crosses exponents both directions", () => {
    // 3,600 THB → yen (÷0.24 = 15,000 yen)
    expect(convertMinor(360000n, "THB", "JPY")).toBe(15000n);
  });
});

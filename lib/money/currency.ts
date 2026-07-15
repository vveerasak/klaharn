import type { CurrencyCode } from "@/lib/types";
import { ALL_CURRENCIES, CURS, RATE, SYM } from "@/lib/currency";
import { roundDiv } from "./allocate";

export { ALL_CURRENCIES, CURS, SYM };

/** FX rates are stored as `round(THB-per-1-major × RATE_SCALE)` (bigint). */
export const RATE_SCALE = 1_000_000_000n; // 1e9

/**
 * Minor-unit exponent per currency (source of truth mirrored in DB
 * `currencies.exponent`). Only JPY/KRW/VND are zero-decimal; everything else
 * is 2 — matching Stripe's zero-decimal list so columns feed Stripe directly.
 */
export const EXP: Record<CurrencyCode, number> = {
  THB: 2,
  JPY: 0,
  USD: 2,
  EUR: 2,
  KRW: 0,
  SGD: 2,
  GBP: 2,
  CHF: 2,
  MYR: 2,
  VND: 0,
  CNY: 2,
  HKD: 2,
  TWD: 2,
  AUD: 2,
  IDR: 2,
};

/** THB per 1 major unit, scaled by RATE_SCALE (0.24 → 240000000n). */
export const RATE_SCALED: Record<CurrencyCode, bigint> = Object.fromEntries(
  (Object.keys(RATE) as CurrencyCode[]).map((c) => [
    c,
    BigInt(Math.round(RATE[c] * Number(RATE_SCALE))),
  ]),
) as Record<CurrencyCode, bigint>;

export function exponentOf(cur: CurrencyCode): number {
  return EXP[cur];
}

export function rateScaled(cur: CurrencyCode): bigint {
  return RATE_SCALED[cur];
}

/** Human "THB per 1 major unit" (e.g. 0.252 for JPY) → scaled bigint (× RATE_SCALE). */
export function scaleRate(thbPerMajorUnit: number): bigint {
  return BigInt(Math.round(thbPerMajorUnit * Number(RATE_SCALE)));
}

function pow10(e: number): bigint {
  return 10n ** BigInt(e);
}

/**
 * Convert `m` minor units of `src` into minor units of `base` using explicit
 * scaled rates (THB per 1 major × RATE_SCALE) for each side — THB-pivoted, one
 * half-up rounding. Lets callers pass per-expense snapshot rates instead of the
 * global static map. Identity (bit-exact) when src === base.
 */
export function convertMinorWith(
  m: bigint,
  src: CurrencyCode,
  base: CurrencyCode,
  srcRateScaled: bigint,
  baseRateScaled: bigint,
): bigint {
  if (src === base) return m;
  const num = m * srcRateScaled * pow10(EXP[base]);
  const den = baseRateScaled * pow10(EXP[src]);
  return roundDiv(num, den);
}

/**
 * Convert `m` minor units of `src` into minor units of `base`, THB-pivoted,
 * with exactly one half-up rounding, using the global static rate map.
 * Identity (bit-exact) when src === base.
 */
export function convertMinor(m: bigint, src: CurrencyCode, base: CurrencyCode): bigint {
  return convertMinorWith(m, src, base, rateScaled(src), rateScaled(base));
}

function numberToPlainString(n: number): string {
  // Our domain values never need exponential notation.
  return Number.isFinite(n) ? n.toString() : "0";
}

/**
 * Parse a human major-unit value ("120.50", 12800) into minor units WITHOUT
 * float multiplication. Extra fractional digits are rounded half-up (with carry).
 */
export function toMinor(human: string | number, cur: CurrencyCode): bigint {
  const e = EXP[cur];
  let s = (typeof human === "number" ? numberToPlainString(human) : String(human))
    .trim()
    .replace(/,/g, "");
  if (s === "") return 0n;

  let neg = false;
  if (s[0] === "-") {
    neg = true;
    s = s.slice(1);
  } else if (s[0] === "+") {
    s = s.slice(1);
  }

  const dot = s.indexOf(".");
  const intStr = (dot === -1 ? s : s.slice(0, dot)).replace(/[^0-9]/g, "") || "0";
  const fracStr = (dot === -1 ? "" : s.slice(dot + 1)).replace(/[^0-9]/g, "");

  const fracPadded = fracStr + "0".repeat(e + 1);
  const kept = e > 0 ? fracPadded.slice(0, e) : "";
  const roundChar = fracPadded[e] ?? "0";

  let minor = BigInt(intStr) * pow10(e) + BigInt(kept === "" ? "0" : kept);
  if (roundChar >= "5") minor += 1n; // carry propagates through the bigint add
  return neg ? -minor : minor;
}

/** Inverse of `toMinor`: 12050 THB → "120.50", 12800 JPY → "12800". */
export function fromMinor(m: bigint, cur: CurrencyCode): string {
  const e = EXP[cur];
  const neg = m < 0n;
  const x = neg ? -m : m;
  const base = pow10(e);
  const intPart = (x / base).toString();
  const s = e > 0 ? `${intPart}.${(x % base).toString().padStart(e, "0")}` : intPart;
  return (neg ? "-" : "") + s;
}

/** `฿980`, `¥99,580` — byte-compatible with the prototype `fmt()`. */
export function fmtMinorRounded(m: bigint, cur: CurrencyCode): string {
  const majorRounded = roundDiv(m, pow10(EXP[cur]));
  return SYM[cur] + Number(majorRounded).toLocaleString("en-US");
}

import type { CurrencyCode } from "./types";

/**
 * Units of THB per 1 foreign unit (THB is the implicit conversion base).
 * These are approximate demo values — replace `getRate` with a live FX
 * source in production; every consumer goes through `toBase`.
 */
export const RATE: Record<CurrencyCode, number> = {
  THB: 1,
  JPY: 0.24,
  USD: 36,
  EUR: 39,
  KRW: 0.027,
  SGD: 27,
  GBP: 46,
  CHF: 40,
  MYR: 7.6,
  VND: 0.0014,
  CNY: 5,
  HKD: 4.6,
  TWD: 1.1,
  AUD: 24,
  IDR: 0.0022,
};

export const SYM: Record<CurrencyCode, string> = {
  THB: "฿",
  JPY: "¥",
  USD: "$",
  EUR: "€",
  KRW: "₩",
  SGD: "S$",
  GBP: "£",
  CHF: "Fr",
  MYR: "RM",
  VND: "₫",
  CNY: "CN¥",
  HKD: "HK$",
  TWD: "NT$",
  AUD: "A$",
  IDR: "Rp",
};

/** Quick-pick currency shortlist shown on the Eat "create bill" screen. */
export const CURS: CurrencyCode[] = ["THB", "JPY", "USD", "EUR", "KRW", "SGD"];

export const ALL_CURRENCIES = Object.keys(RATE) as CurrencyCode[];

/** Live-FX seam: swap this for a real rate provider later. */
export function getRate(cur: CurrencyCode): number {
  return RATE[cur];
}

/**
 * THB per 1 unit of `cur` on a given day. Deterministic per-calendar-day demo
 * variation (±5% via a seeded sine) so backdating an expense visibly changes
 * the auto rate — mirrors the design prototype's `rateOn`. THB is always 1.
 * (Production replaces this with the snapshot rate stored on the expense.)
 */
export function rateOn(cur: CurrencyCode, dateStr?: string): number {
  if (cur === "THB") return 1;
  const base = RATE[cur];
  const d = dateStr ? new Date(dateStr) : new Date();
  const days = Math.floor(d.getTime() / 8.64e7) || 0;
  const seed = cur.charCodeAt(0) + cur.charCodeAt(1) * 3;
  return base * (1 + Math.sin(days / 11 + seed) * 0.05);
}

/** Convert `v` from `cur` into `base`, e.g. an expense currency → trip currency. */
export function toBase(v: number, cur: CurrencyCode, base: CurrencyCode): number {
  return (v * getRate(cur)) / getRate(base);
}

/** Minor-unit exponent per currency (JPY/KRW/VND are 0-decimal, rest 2). */
const EXP: Record<CurrencyCode, number> = {
  THB: 2, JPY: 0, USD: 2, EUR: 2, KRW: 0, SGD: 2, GBP: 2, CHF: 2,
  MYR: 2, VND: 0, CNY: 2, HKD: 2, TWD: 2, AUD: 2, IDR: 2,
};

/**
 * `฿980`, `฿33.33`, `¥99,580` — symbol + thousands-separated amount, showing up
 * to the currency's decimal places (trailing zeros dropped, so whole amounts
 * stay clean). Splits that don't divide evenly keep their fraction.
 */
export function fmt(v: number, cur: CurrencyCode): string {
  return SYM[cur] + v.toLocaleString("en-US", { maximumFractionDigits: EXP[cur] });
}

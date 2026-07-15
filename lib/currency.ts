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

/** Convert `v` from `cur` into `base`, e.g. an expense currency → trip currency. */
export function toBase(v: number, cur: CurrencyCode, base: CurrencyCode): number {
  return (v * getRate(cur)) / getRate(base);
}

/** `฿980`, `¥99,580` — symbol + rounded, thousands-separated integer. */
export function fmt(v: number, cur: CurrencyCode): string {
  return SYM[cur] + Math.round(v).toLocaleString("en-US");
}

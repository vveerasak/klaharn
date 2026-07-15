/**
 * FX "day" boundaries. Rates are resolved by CALENDAR DATE in a single fixed
 * timezone (default Asia/Bangkok) so a given expense date maps to the same rate
 * for every user regardless of their own timezone. Asia/Bangkok is a permanent
 * UTC+7 offset (no DST), so day boundaries are exact ISO instants.
 */

/** IANA zone driving the FX day. Bangkok (+07:00) unless overridden. */
export const FX_DAY_TZ = process.env.FX_DAY_TZ || "Asia/Bangkok";

/** Fixed offset for Asia/Bangkok. Only used when FX_DAY_TZ is Bangkok. */
const BANGKOK_OFFSET = "+07:00";

/** `YYYY-MM-DD` for "now" in the FX day timezone. */
export function todayFxDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: FX_DAY_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** Inclusive end instant of the given `YYYY-MM-DD` calendar day in the FX zone. */
export function fxDayEnd(dateStr: string): Date {
  return new Date(`${dateStr}T23:59:59.999${BANGKOK_OFFSET}`);
}

/** Start instant of the given `YYYY-MM-DD` calendar day in the FX zone. */
export function fxDayStart(dateStr: string): Date {
  return new Date(`${dateStr}T00:00:00.000${BANGKOK_OFFSET}`);
}

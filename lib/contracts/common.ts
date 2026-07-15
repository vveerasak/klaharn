import { z } from "zod";

/** The 15 supported currency codes (mirrors lib/currency). */
export const CURRENCY_CODES = [
  "THB", "JPY", "USD", "EUR", "KRW", "SGD", "GBP", "CHF", "MYR", "VND", "CNY", "HKD", "TWD", "AUD", "IDR",
] as const;

export const currencyCode = z.enum(CURRENCY_CODES);

export const uuid = z
  .string()
  .regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, "invalid uuid");

/** Money on the wire = non-negative integer minor units. */
export const minorUnit = z.number().int().nonnegative();
/** Discount percentage in basis points (0..10000). */
export const pctBps = z.number().int().min(0).max(10000);
/** Service/VAT rate in basis points (allow > 100% headroom, non-negative). */
export const rateBps = z.number().int().min(0).max(100000);

export const discountType = z.enum(["percent", "amount"]);
export const discountSplit = z.enum(["proportional", "equal"]);
export const splitMode = z.enum(["equal", "items"]);
export const memberStatus = z.enum(["joined", "pending"]);
export const memberRole = z.enum(["owner", "member"]);
export const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "invalid hex color");

/** The six receipt-adjustment fields shared by expenses + bills (all optional on patch). */
export const receiptAdjustments = z.object({
  discountType: discountType.optional(),
  foodDiscountPctBps: pctBps.optional(),
  foodDiscountMinor: minorUnit.optional(),
  discountSplit: discountSplit.optional(),
  serviceRateBps: rateBps.optional(),
  vatRateBps: rateBps.optional(),
});

export const paginationQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().optional(),
});
export type Pagination = z.infer<typeof paginationQuery>;

/** Parse URLSearchParams via a zod object schema. */
export function parseQuery<T extends z.ZodTypeAny>(schema: T, url: string): z.infer<T> {
  const params = Object.fromEntries(new URL(url).searchParams.entries());
  return schema.parse(params);
}

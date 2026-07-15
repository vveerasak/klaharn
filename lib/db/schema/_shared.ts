import { sql } from "drizzle-orm";
import { bigint, integer, timestamp } from "drizzle-orm/pg-core";
import { discountSplitEnum, discountTypeEnum } from "./enums";

/**
 * Reusable column groups. Spread into a table's column map.
 * (The official Drizzle pattern — builders are bound per-table at construction.)
 */

export const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

export const softDelete = {
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
};

/**
 * The six receipt-adjustment columns shared by `expenses` and `bills`.
 * Amounts are integer minor units; rates are integer basis points (0..10000).
 * `foodDiscountMinor` is authoritative only when `discountType = 'amount'`.
 */
export const receiptColumns = {
  discountType: discountTypeEnum("discount_type").notNull().default("percent"),
  foodDiscountPctBps: integer("food_discount_pct_bps").notNull().default(0),
  foodDiscountMinor: bigint("food_discount_minor", { mode: "bigint" }).notNull().default(sql`0`),
  discountSplit: discountSplitEnum("discount_split").notNull().default("proportional"),
  serviceRateBps: integer("service_rate_bps").notNull().default(0),
  vatRateBps: integer("vat_rate_bps").notNull().default(0),
};

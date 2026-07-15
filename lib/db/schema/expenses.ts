import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { splitModeEnum } from "./enums";
import { currencies } from "./reference";
import { tripMembers, trips } from "./trips";
import { receiptColumns, softDelete, timestamps } from "./_shared";

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    icon: text("icon"),
    /** equal mode: entered amount; items mode: gross subtotal (net is COMPUTED). */
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull().default(sql`0`),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    paidByMemberId: uuid("paid_by_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "restrict" }),
    splitMode: splitModeEnum("split_mode").notNull().default("equal"),
    ...receiptColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index("expenses_trip_created_idx").on(t.tripId, t.createdAt, t.id),
    check("expenses_amount_nonneg", sql`${t.amountMinor} >= 0`),
    check("expenses_food_discount_nonneg", sql`${t.foodDiscountMinor} >= 0`),
    check("expenses_pct_bps_range", sql`${t.foodDiscountPctBps} between 0 and 10000`),
    check("expenses_service_bps_nonneg", sql`${t.serviceRateBps} >= 0`),
    check("expenses_vat_bps_nonneg", sql`${t.vatRateBps} >= 0`),
  ],
);

/** Equal-mode participants. */
export const expenseParticipants = pgTable(
  "expense_participants",
  {
    expenseId: uuid("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.memberId] })],
);

/** Line items for items-mode expenses. `price_minor` is the line total. */
export const expenseItems = pgTable(
  "expense_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    expenseId: uuid("expense_id")
      .notNull()
      .references(() => expenses.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    priceMinor: bigint("price_minor", { mode: "bigint" }).notNull().default(sql`0`),
    alcohol: boolean("alcohol").notNull().default(false),
    quantity: integer("quantity").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("expense_items_expense_idx").on(t.expenseId),
    check("expense_items_price_nonneg", sql`${t.priceMinor} >= 0`),
    check("expense_items_qty_pos", sql`${t.quantity} >= 1`),
  ],
);

/** Item claims (Item.claimedBy). Empty set = falls back to the pool at compute time. */
export const expenseItemClaims = pgTable(
  "expense_item_claims",
  {
    expenseItemId: uuid("expense_item_id")
      .notNull()
      .references(() => expenseItems.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.expenseItemId, t.memberId] })],
);

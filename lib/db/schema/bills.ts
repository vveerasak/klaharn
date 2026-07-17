import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { memberStatusEnum } from "./enums";
import { profiles } from "./profiles";
import { currencies } from "./reference";
import { receiptColumns, softDelete, timestamps } from "./_shared";

/** One-off Eat bill. `created_at` is the anchor for future Stripe collection. */
export const bills = pgTable(
  "bills",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    icon: text("icon"),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    /** One of this bill's members; enforced in the repo (avoids a circular FK). */
    paidByMemberId: uuid("paid_by_member_id"),
    ...receiptColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index("bills_owner_idx").on(t.ownerId),
    index("bills_created_idx").on(t.createdAt, t.id),
    index("bills_deleted_idx").on(t.deletedAt),
    check("bills_food_discount_nonneg", sql`${t.foodDiscountMinor} >= 0`),
    check("bills_pct_bps_range", sql`${t.foodDiscountPctBps} between 0 and 10000`),
    check("bills_service_bps_nonneg", sql`${t.serviceRateBps} >= 0`),
    check("bills_vat_bps_nonneg", sql`${t.vatRateBps} >= 0`),
  ],
);

export const billMembers = pgTable(
  "bill_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id").references(() => profiles.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    initial: text("initial").notNull(),
    color: text("color").notNull(),
    status: memberStatusEnum("status").notNull().default("pending"),
    inviteToken: text("invite_token"),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    sortOrder: integer("sort_order").notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex("bill_members_bill_profile_uk")
      .on(t.billId, t.profileId)
      .where(sql`${t.profileId} is not null`),
    index("bill_members_bill_idx").on(t.billId),
    // "list my bills" filters bill_members by profile_id; mirror trip_members_profile_idx.
    index("bill_members_profile_idx").on(t.profileId),
    check("bill_members_color_hex", sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
  ],
);

export const billItems = pgTable(
  "bill_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => bills.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    priceMinor: bigint("price_minor", { mode: "bigint" }).notNull().default(sql`0`),
    alcohol: boolean("alcohol").notNull().default(false),
    quantity: integer("quantity").notNull().default(1),
    sortOrder: integer("sort_order").notNull().default(0),
    /** Set when a joined guest self-adds an item they ordered ("เพิ่มรายการที่ฉันสั่งเอง"). */
    addedByMemberId: uuid("added_by_member_id").references(() => billMembers.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bill_items_bill_idx").on(t.billId),
    check("bill_items_price_nonneg", sql`${t.priceMinor} >= 0`),
    check("bill_items_qty_pos", sql`${t.quantity} >= 1`),
  ],
);

export const billItemClaims = pgTable(
  "bill_item_claims",
  {
    billItemId: uuid("bill_item_id")
      .notNull()
      .references(() => billItems.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => billMembers.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.billItemId, t.memberId] })],
);

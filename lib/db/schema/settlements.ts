import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, integer, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { settlementMethodEnum } from "./enums";
import { bills } from "./bills";
import { profiles } from "./profiles";
import { currencies } from "./reference";
import { tripMembers, trips } from "./trips";
import { timestamps } from "./_shared";

/**
 * Persisted settle toggle + payment snapshot per (trip, from, to). The transfer
 * SET itself is always recomputed (`transfersMinor`); we only store whether a
 * given pair has been marked settled and a snapshot of the amount at that time.
 */
export const settlements = pgTable(
  "settlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    fromMemberId: uuid("from_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    toMemberId: uuid("to_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull().default(sql`0`),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    isSettled: boolean("is_settled").notNull().default(false),
    settledAt: timestamp("settled_at", { withTimezone: true }),
    method: settlementMethodEnum("method"),
    payoutId: uuid("payout_id"),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    ...timestamps,
  },
  (t) => [
    unique("settlements_trip_from_to_uk").on(t.tripId, t.fromMemberId, t.toMemberId),
    check("settlements_distinct", sql`${t.fromMemberId} <> ${t.toMemberId}`),
    check("settlements_settled_flag", sql`${t.isSettled} = (${t.settledAt} is not null)`),
    check("settlements_amount_nonneg", sql`${t.amountMinor} >= 0`),
    index("settlements_trip_idx").on(t.tripId),
  ],
);

/**
 * Repayment ledger — one row per recorded payback (full or partial). Replaces
 * the settle toggle as the source of truth for who has paid whom: `balances`
 * subtracts these from the computed transfers. `amount_minor` is in the trip's
 * BASE currency; `raw_amount_minor`/`currency_code` record what was actually
 * handed over (may be a foreign currency), with `fx_rate_scaled` the snapshot
 * rate used to convert it so the recorded base amount never drifts.
 */
export const settlementPayments = pgTable(
  "settlement_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    fromMemberId: uuid("from_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    toMemberId: uuid("to_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    /** Amount in the trip base currency (what reduces the outstanding balance). */
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    /** Currency actually paid in + the raw amount in that currency (for display). */
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    rawAmountMinor: bigint("raw_amount_minor", { mode: "bigint" }).notNull(),
    /** THB per 1 major of `currency_code` × 1e9 at time of payment (snapshot). */
    fxRateScaled: bigint("fx_rate_scaled", { mode: "bigint" }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("settlement_payments_distinct", sql`${t.fromMemberId} <> ${t.toMemberId}`),
    check("settlement_payments_amount_nonneg", sql`${t.amountMinor} >= 0`),
    check("settlement_payments_raw_nonneg", sql`${t.rawAmountMinor} >= 0`),
    check("settlement_payments_fx_pos", sql`${t.fxRateScaled} is null or ${t.fxRateScaled} > 0`),
    index("settlement_payments_trip_idx").on(t.tripId),
    index("settlement_payments_pair_idx").on(t.tripId, t.fromMemberId, t.toMemberId),
  ],
);

/** Shareable invite link — trip XOR bill. A bill "share slug" is a bill-scoped invite. */
export const invites = pgTable(
  "invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    token: text("token").notNull().unique(),
    tripId: uuid("trip_id").references(() => trips.id, { onDelete: "cascade" }),
    billId: uuid("bill_id").references(() => bills.id, { onDelete: "cascade" }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    maxUses: integer("max_uses"),
    useCount: integer("use_count").notNull().default(0),
    revoked: boolean("revoked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("invites_trip_xor_bill", sql`num_nonnulls(${t.tripId}, ${t.billId}) = 1`),
    check("invites_maxuses_pos", sql`${t.maxUses} is null or ${t.maxUses} >= 1`),
    check("invites_usecount_nonneg", sql`${t.useCount} >= 0`),
    index("invites_trip_idx").on(t.tripId),
    index("invites_bill_idx").on(t.billId),
  ],
);

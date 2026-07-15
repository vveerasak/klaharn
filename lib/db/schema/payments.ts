import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, jsonb, pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { contributionStatusEnum, paymentIntentStatusEnum, payoutStatusEnum, stripeEventStatusEnum, tripFundStatusEnum } from "./enums";
import { profiles } from "./profiles";
import { currencies } from "./reference";
import { tripMembers, trips } from "./trips";
import { softDelete, timestamps } from "./_shared";

/**
 * PHASE 2 — Stripe funding + payouts. Tables ship now (so no later migration is
 * needed) but the flows are not implemented yet. See docs/BACKEND_DESIGN.md §7.
 * Amounts are integer minor units, aligned to Stripe.
 */

/** Per-trip pot (1:1 with a trip). Collection target + cached collected amount. */
export const tripFunds = pgTable(
  "trip_funds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .unique()
      .references(() => trips.id, { onDelete: "cascade" }),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    targetAmountMinor: bigint("target_amount_minor", { mode: "bigint" }).notNull().default(sql`0`),
    collectedAmountMinor: bigint("collected_amount_minor", { mode: "bigint" }).notNull().default(sql`0`),
    status: tripFundStatusEnum("status").notNull().default("open"),
    deadlineAt: timestamp("deadline_at", { withTimezone: true }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    check("trip_funds_target_nonneg", sql`${t.targetAmountMinor} >= 0`),
    check("trip_funds_collected_nonneg", sql`${t.collectedAmountMinor} >= 0`),
  ],
);

/** One member's pledge/payment into a trip fund; snapshots the expected amount. */
export const fundContributions = pgTable(
  "fund_contributions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    fundId: uuid("fund_id")
      .notNull()
      .references(() => tripFunds.id, { onDelete: "cascade" }),
    tripMemberId: uuid("trip_member_id")
      .notNull()
      .references(() => tripMembers.id, { onDelete: "cascade" }),
    payerProfileId: uuid("payer_profile_id").references(() => profiles.id, { onDelete: "set null" }),
    expectedAmountMinor: bigint("expected_amount_minor", { mode: "bigint" }).notNull().default(sql`0`),
    amountReceivedMinor: bigint("amount_received_minor", { mode: "bigint" }).notNull().default(sql`0`),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    status: contributionStatusEnum("status").notNull().default("pending"),
    stripePaymentIntentId: text("stripe_payment_intent_id").unique(),
    idempotencyKey: text("idempotency_key").unique(),
    ...timestamps,
  },
  (t) => [index("fund_contributions_fund_idx").on(t.fundId)],
);

/** Mirror of a Stripe PaymentIntent lifecycle. `client_secret` is NEVER persisted. */
export const paymentIntents = pgTable(
  "payment_intents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    stripePaymentIntentId: text("stripe_payment_intent_id").notNull().unique(),
    contributionId: uuid("contribution_id").references(() => fundContributions.id, { onDelete: "set null" }),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    status: paymentIntentStatusEnum("status").notNull().default("requires_payment_method"),
    latestChargeId: text("latest_charge_id"),
    livemode: boolean("livemode").notNull().default(false),
    ...timestamps,
  },
);

/** Money moved to a payee via Stripe Connect when a settlement is paid by Stripe. */
export const payouts = pgTable(
  "payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id").references(() => trips.id, { onDelete: "set null" }),
    fundId: uuid("fund_id").references(() => tripFunds.id, { onDelete: "set null" }),
    payeeProfileId: uuid("payee_profile_id").references(() => profiles.id, { onDelete: "set null" }),
    destinationAccount: text("destination_account"),
    stripeTransferId: text("stripe_transfer_id").unique(),
    stripePayoutId: text("stripe_payout_id").unique(),
    amountMinor: bigint("amount_minor", { mode: "bigint" }).notNull(),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    status: payoutStatusEnum("status").notNull().default("pending"),
    idempotencyKey: text("idempotency_key").unique(),
    ...timestamps,
  },
);

/** Webhook idempotency / event ledger (exactly-once via INSERT ... ON CONFLICT DO NOTHING). */
export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(), // Stripe evt_… id
  type: text("type").notNull(),
  apiVersion: text("api_version"),
  livemode: boolean("livemode").notNull().default(false),
  payload: jsonb("payload"),
  status: stripeEventStatusEnum("status").notNull().default("received"),
  error: text("error"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp("processed_at", { withTimezone: true }),
});

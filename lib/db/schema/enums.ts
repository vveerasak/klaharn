import { pgEnum } from "drizzle-orm/pg-core";

export const memberStatusEnum = pgEnum("member_status", ["joined", "pending"]);
export const memberRoleEnum = pgEnum("member_role", ["owner", "member"]);
export const splitModeEnum = pgEnum("split_mode", ["equal", "items"]);
export const discountTypeEnum = pgEnum("discount_type", ["percent", "amount"]);
export const discountSplitEnum = pgEnum("discount_split", ["proportional", "equal"]);

export const stripeConnectStatusEnum = pgEnum("stripe_connect_status", [
  "none",
  "pending",
  "active",
  "restricted",
  "disabled",
]);

// ── Phase 2 (Stripe funding + payouts) ──────────────────────────────────────
export const tripFundStatusEnum = pgEnum("trip_fund_status", [
  "open",
  "funded",
  "closed",
  "cancelled",
]);
export const contributionStatusEnum = pgEnum("contribution_status", [
  "pending",
  "processing",
  "succeeded",
  "failed",
  "refunded",
]);
export const paymentIntentStatusEnum = pgEnum("payment_intent_status", [
  "requires_payment_method",
  "requires_action",
  "processing",
  "succeeded",
  "canceled",
]);
export const payoutStatusEnum = pgEnum("payout_status", [
  "pending",
  "in_transit",
  "paid",
  "failed",
  "reversed",
]);
export const settlementMethodEnum = pgEnum("settlement_method", ["cash", "stripe"]);
export const stripeEventStatusEnum = pgEnum("stripe_event_status", [
  "received",
  "processed",
  "ignored",
  "error",
]);

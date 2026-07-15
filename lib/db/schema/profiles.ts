import { sql } from "drizzle-orm";
import { boolean, check, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { stripeConnectStatusEnum } from "./enums";
import { currencies } from "./reference";
import { timestamps } from "./_shared";

/**
 * App identity. `id` will become a FK to `auth.users(id)` at Google-OAuth
 * cutover (see docs/BACKEND_DESIGN.md §8); for now it is a self-owned uuid so
 * the mock profile can seed without an auth session. Stripe columns are
 * forward-looking (Phase 2) but shipped now to avoid a later profile migration.
 */
export const profiles = pgTable(
  "profiles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    displayName: text("display_name").notNull(),
    fullName: text("full_name"),
    email: text("email").unique(),
    countryCode: text("country_code"),
    defaultCurrencyCode: text("default_currency_code")
      .notNull()
      .default("THB")
      .references(() => currencies.code),
    avatarColor: text("avatar_color"),

    // ── Phase 2: Stripe customer + Connect ──
    stripeCustomerId: text("stripe_customer_id").unique(),
    stripeConnectAccountId: text("stripe_connect_account_id").unique(),
    stripeConnectStatus: stripeConnectStatusEnum("stripe_connect_status").notNull().default("none"),
    connectAccountType: text("connect_account_type").notNull().default("express"),
    chargesEnabled: boolean("charges_enabled").notNull().default(false),
    payoutsEnabled: boolean("payouts_enabled").notNull().default(false),
    detailsSubmitted: boolean("details_submitted").notNull().default(false),
    requirementsDue: jsonb("requirements_due"),
    defaultPayoutCurrency: text("default_payout_currency").references(() => currencies.code),
    stripeAccountUpdatedAt: timestamp("stripe_account_updated_at", { withTimezone: true }),

    ...timestamps,
  },
  (t) => [
    index("profiles_country_idx").on(t.countryCode),
    check(
      "profiles_avatar_hex",
      sql`${t.avatarColor} is null or ${t.avatarColor} ~ '^#[0-9A-Fa-f]{6}$'`,
    ),
  ],
);

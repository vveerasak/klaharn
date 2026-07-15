import { sql } from "drizzle-orm";
import { bigint, boolean, check, index, pgTable, smallint, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

/** Per-currency exponent + symbol — the source of truth for minor units. */
export const currencies = pgTable(
  "currencies",
  {
    code: text("code").primaryKey(),
    exponent: smallint("exponent").notNull(),
    symbol: text("symbol").notNull(),
    name: text("name"),
    /** Reserved for 3-decimal currencies (BHD/KWD/OMR) — Stripe alignment. */
    stripeThreeDecimal: boolean("stripe_three_decimal").notNull().default(false),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("currencies_code_len", sql`char_length(${t.code}) = 3`),
    check("currencies_exponent_range", sql`${t.exponent} between 0 and 4`),
    index("currencies_active_idx").on(t.isActive),
  ],
);

/** Time-series FX behind the prototype RATE map. `rate_scaled` = THB per 1 major × 1e9. */
export const fxRates = pgTable(
  "fx_rates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quoteCode: text("quote_code")
      .notNull()
      .references(() => currencies.code),
    pivotCode: text("pivot_code")
      .notNull()
      .default("THB")
      .references(() => currencies.code),
    rateScaled: bigint("rate_scaled", { mode: "bigint" }).notNull(),
    effectiveAt: timestamp("effective_at", { withTimezone: true }).notNull().defaultNow(),
    source: text("source"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("fx_rates_positive", sql`${t.rateScaled} > 0`),
    unique("fx_rates_quote_pivot_at_uk").on(t.quoteCode, t.pivotCode, t.effectiveAt),
    index("fx_rates_quote_effective_idx").on(t.quoteCode, t.effectiveAt),
  ],
);

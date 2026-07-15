import { sql } from "drizzle-orm";
import { check, index, pgTable, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { memberRoleEnum, memberStatusEnum } from "./enums";
import { profiles } from "./profiles";
import { currencies } from "./reference";
import { softDelete, timestamps } from "./_shared";

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => profiles.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    meta: text("meta"),
    /** Primary/reporting currency; app guarantees it is also in trip_currencies. */
    baseCurrencyCode: text("base_currency_code")
      .notNull()
      .references(() => currencies.code),
    icon: text("icon"),
    iconBg: text("icon_bg"),
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    index("trips_owner_idx").on(t.ownerId),
    index("trips_created_idx").on(t.createdAt, t.id),
    index("trips_deleted_idx").on(t.deletedAt),
    check("trips_iconbg_hex", sql`${t.iconBg} is null or ${t.iconBg} ~ '^#[0-9A-Fa-f]{6}$'`),
  ],
);

export const tripCurrencies = pgTable(
  "trip_currencies",
  {
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    currencyCode: text("currency_code")
      .notNull()
      .references(() => currencies.code),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.tripId, t.currencyCode] }),
    index("trip_currencies_code_idx").on(t.currencyCode),
  ],
);

/** Per-trip member identity (the prototype `Member`). `profile_id` links a real user on accept. */
export const tripMembers = pgTable(
  "trip_members",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id").references(() => profiles.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    initial: text("initial").notNull(),
    color: text("color").notNull(),
    role: memberRoleEnum("role").notNull().default("member"),
    status: memberStatusEnum("status").notNull().default("pending"),
    inviteToken: text("invite_token"),
    joinedAt: timestamp("joined_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    // at most one member per real profile, per trip
    uniqueIndex("trip_members_trip_profile_uk")
      .on(t.tripId, t.profileId)
      .where(sql`${t.profileId} is not null`),
    // exactly one owner per trip
    uniqueIndex("trip_members_one_owner_uk").on(t.tripId).where(sql`${t.role} = 'owner'`),
    index("trip_members_trip_idx").on(t.tripId),
    index("trip_members_profile_idx").on(t.profileId),
    check("trip_members_color_hex", sql`${t.color} ~ '^#[0-9A-Fa-f]{6}$'`),
  ],
);

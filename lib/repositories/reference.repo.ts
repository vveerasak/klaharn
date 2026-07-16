import { and, desc, eq, lte } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { notFound } from "@/lib/api/respond";
import { RATE_SCALE, RATE_SCALED } from "@/lib/money/currency";
import { fxDayEnd } from "@/lib/fx/day";
import type { CurrencyCode } from "@/lib/types";
import type { UpdateProfile } from "@/lib/contracts/reference";

export async function listCurrencies() {
  return db.select().from(s.currencies).where(eq(s.currencies.isActive, true)).orderBy(s.currencies.code);
}

/** All fx rates newest-first (client/consumer picks the latest per quote). */
export async function listFxRates() {
  return db.select().from(s.fxRates).orderBy(desc(s.fxRates.effectiveAt));
}

/**
 * THB-per-1-major (× RATE_SCALE) for `quote` as-of the calendar day `occurredAt`
 * (`YYYY-MM-DD`, interpreted in the FX day timezone). Picks the newest stored
 * rate not after that day; falls back to the static demo rate if none exists.
 */
export async function resolveRateScaled(quote: CurrencyCode, occurredAt: string): Promise<bigint> {
  if (quote === "THB") return RATE_SCALE;
  const [row] = await db
    .select({ rateScaled: s.fxRates.rateScaled })
    .from(s.fxRates)
    .where(
      and(
        eq(s.fxRates.quoteCode, quote),
        eq(s.fxRates.pivotCode, "THB"),
        lte(s.fxRates.effectiveAt, fxDayEnd(occurredAt)),
      ),
    )
    .orderBy(desc(s.fxRates.effectiveAt))
    .limit(1);
  return row?.rateScaled ?? RATE_SCALED[quote];
}

export async function getProfile(id: string) {
  const [p] = await db.select().from(s.profiles).where(eq(s.profiles.id, id));
  if (!p) throw notFound("Profile not found");
  return p;
}

/**
 * Bootstrap the profile row for a freshly-authenticated user (id = auth uid).
 * Idempotent: returning users keep their existing row untouched. Used by the
 * OAuth callback. Returns the current (existing or created) profile.
 */
export async function ensureProfile(input: {
  id: string;
  displayName: string;
  email?: string | null;
}) {
  await db
    .insert(s.profiles)
    .values({
      id: input.id,
      displayName: input.displayName,
      email: input.email ?? null,
    })
    .onConflictDoNothing({ target: s.profiles.id });
  return getProfile(input.id);
}

export async function updateProfile(id: string, patch: UpdateProfile) {
  const set: Partial<typeof s.profiles.$inferInsert> = {};
  if (patch.displayName !== undefined) set.displayName = patch.displayName;
  if (patch.fullName !== undefined) set.fullName = patch.fullName;
  if (patch.countryCode !== undefined) set.countryCode = patch.countryCode;
  if (patch.defaultCurrency !== undefined) set.defaultCurrencyCode = patch.defaultCurrency;
  if (Object.keys(set).length === 0) return getProfile(id);
  const [p] = await db.update(s.profiles).set(set).where(eq(s.profiles.id, id)).returning();
  if (!p) throw notFound("Profile not found");
  return p;
}

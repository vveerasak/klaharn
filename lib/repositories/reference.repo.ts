import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { notFound } from "@/lib/api/respond";
import type { UpdateProfile } from "@/lib/contracts/reference";

export async function listCurrencies() {
  return db.select().from(s.currencies).where(eq(s.currencies.isActive, true)).orderBy(s.currencies.code);
}

/** All fx rates newest-first (client/consumer picks the latest per quote). */
export async function listFxRates() {
  return db.select().from(s.fxRates).orderBy(desc(s.fxRates.effectiveAt));
}

export async function getProfile(id: string) {
  const [p] = await db.select().from(s.profiles).where(eq(s.profiles.id, id));
  if (!p) throw notFound("Profile not found");
  return p;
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

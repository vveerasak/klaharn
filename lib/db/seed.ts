/**
 * Seed the database from the prototype mock data (lib/seed.ts):
 *  - reference currencies + fx_rates (from lib/currency RATE),
 *  - the mock profile (fixed uuid = MOCK_PROFILE_ID),
 *  - trips/bills with prototype short ids (t1/m1/e1/x1) remapped to uuids,
 *    major-unit prices → integer minor units, percentages → basis points.
 *
 * Idempotent: clears all user data (via profiles cascade) then re-inserts.
 * Run: `npm run db:seed`.
 */
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { SEED_EAT_BILLS, SEED_PROFILE, SEED_TRIPS } from "@/lib/seed";
import { ALL_CURRENCIES, EXP, RATE_SCALED, SYM, toMinor } from "@/lib/money/currency";
import { pctToBps } from "@/lib/money/adapt";
import type { Bill, Trip } from "@/lib/types";
import { MOCK_PROFILE_ID } from "@/lib/auth/current-user";
import { closeDb, getDb } from "./client";
import * as s from "./schema";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];

function mustGet(map: Map<string, string>, key: string): string {
  const v = map.get(key);
  if (!v) throw new Error(`unmapped id: ${key}`);
  return v;
}

async function seedTrip(tx: Tx, t: Trip): Promise<void> {
  const tripId = randomUUID();
  await tx.insert(s.trips).values({
    id: tripId,
    ownerId: MOCK_PROFILE_ID,
    name: t.name,
    meta: t.meta,
    baseCurrencyCode: t.currency,
    icon: t.icon,
    iconBg: t.iconBg,
  });

  const curs = t.currencies?.length ? t.currencies : [t.currency];
  for (const c of curs) await tx.insert(s.tripCurrencies).values({ tripId, currencyCode: c });

  const memberId = new Map<string, string>();
  for (const m of t.members) {
    const id = randomUUID();
    memberId.set(m.id, id);
    const isOwner = m.role === "เจ้าของทริป";
    await tx.insert(s.tripMembers).values({
      id,
      tripId,
      profileId: m.id === "m1" ? MOCK_PROFILE_ID : null,
      name: m.name,
      initial: m.initial,
      color: m.color,
      role: isOwner ? "owner" : "member",
      status: m.status,
      joinedAt: m.status === "joined" ? new Date() : null,
    });
  }

  for (const e of t.expenses) {
    const expenseId = randomUUID();
    await tx.insert(s.expenses).values({
      id: expenseId,
      tripId,
      title: e.title,
      icon: e.icon,
      amountMinor: toMinor(e.amount, e.currency),
      currencyCode: e.currency,
      paidByMemberId: mustGet(memberId, e.paidBy),
      splitMode: e.splitMode,
      discountType: e.discountType,
      foodDiscountPctBps: pctToBps(e.foodDiscountPct),
      foodDiscountMinor: toMinor(e.foodDiscount ?? 0, e.currency),
      discountSplit: e.discountSplit,
      serviceRateBps: pctToBps(e.serviceRate),
      vatRateBps: pctToBps(e.vatRate),
    });

    for (const pid of e.participants) {
      const mid = memberId.get(pid);
      if (mid) await tx.insert(s.expenseParticipants).values({ expenseId, memberId: mid });
    }

    let order = 0;
    for (const it of e.items ?? []) {
      const itemId = randomUUID();
      await tx.insert(s.expenseItems).values({
        id: itemId,
        expenseId,
        name: it.name,
        priceMinor: toMinor(it.price, e.currency),
        alcohol: it.alcohol,
        sortOrder: order++,
      });
      for (const cid of it.claimedBy ?? []) {
        const mid = memberId.get(cid);
        if (mid) await tx.insert(s.expenseItemClaims).values({ expenseItemId: itemId, memberId: mid });
      }
    }
  }
}

async function seedBill(tx: Tx, b: Bill): Promise<void> {
  const billId = randomUUID();
  const memberId = new Map<string, string>();

  await tx.insert(s.bills).values({
    id: billId,
    ownerId: MOCK_PROFILE_ID,
    name: b.name,
    icon: b.icon,
    currencyCode: b.currency,
    // paidByMemberId set after members exist (avoids the circular FK)
    discountType: b.discountType,
    foodDiscountPctBps: pctToBps(b.foodDiscountPct),
    foodDiscountMinor: toMinor(b.foodDiscount ?? 0, b.currency),
    discountSplit: b.discountSplit,
    serviceRateBps: pctToBps(b.serviceRate),
    vatRateBps: pctToBps(b.vatRate),
  });

  let mOrder = 0;
  for (const m of b.members) {
    const id = randomUUID();
    memberId.set(m.id, id);
    await tx.insert(s.billMembers).values({
      id,
      billId,
      profileId: m.id === "p1" ? MOCK_PROFILE_ID : null,
      name: m.name,
      initial: m.initial,
      color: m.color,
      status: m.status,
      joinedAt: m.status === "joined" ? new Date() : null,
      sortOrder: mOrder++,
    });
  }

  await tx
    .update(s.bills)
    .set({ paidByMemberId: mustGet(memberId, b.paidBy) })
    .where(eq(s.bills.id, billId));

  let iOrder = 0;
  for (const it of b.items ?? []) {
    const itemId = randomUUID();
    await tx.insert(s.billItems).values({
      id: itemId,
      billId,
      name: it.name,
      priceMinor: toMinor(it.price, b.currency),
      alcohol: it.alcohol,
      sortOrder: iOrder++,
    });
    for (const cid of it.claimedBy ?? []) {
      const mid = memberId.get(cid);
      if (mid) await tx.insert(s.billItemClaims).values({ billItemId: itemId, memberId: mid });
    }
  }
}

async function seed(): Promise<void> {
  const db = getDb();
  await db.transaction(async (tx) => {
    // reference: currencies
    for (const code of ALL_CURRENCIES) {
      await tx
        .insert(s.currencies)
        .values({ code, exponent: EXP[code], symbol: SYM[code], name: code, isActive: true })
        .onConflictDoUpdate({
          target: s.currencies.code,
          set: { exponent: EXP[code], symbol: SYM[code], isActive: true },
        });
    }

    // reference: fx_rates (fresh snapshot)
    await tx.delete(s.fxRates);
    for (const code of ALL_CURRENCIES) {
      await tx.insert(s.fxRates).values({
        quoteCode: code,
        pivotCode: "THB",
        rateScaled: RATE_SCALED[code],
        source: "seed",
      });
    }

    // clear all user data via profiles cascade, then re-seed
    await tx.delete(s.profiles);
    await tx.insert(s.profiles).values({
      id: MOCK_PROFILE_ID,
      displayName: SEED_PROFILE.name,
      fullName: SEED_PROFILE.fullName,
      email: SEED_PROFILE.email,
      countryCode: SEED_PROFILE.country,
      defaultCurrencyCode: SEED_PROFILE.currency,
      avatarColor: "#4c6138",
    });

    for (const t of SEED_TRIPS) await seedTrip(tx, t);
    for (const b of SEED_EAT_BILLS) await seedBill(tx, b);
  });
}

async function main(): Promise<void> {
  try {
    await seed();
    console.log("✓ seed complete");
  } catch (err) {
    console.error("seed failed:", err);
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}

void main();

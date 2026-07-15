import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { conflict, notFound } from "@/lib/api/respond";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import type { AddTripMember, CreateTrip, UpdateTrip } from "@/lib/contracts/trips";
import { loadTrip, toTripDTO } from "./assemble";

/**
 * Trips resource: the trip aggregate plus its currencies and members. DB logic
 * lives here so route handlers stay thin (design §4). Money is stored/returned
 * as integer minor units; the DTO assembly + balances live in `assemble.ts`.
 */

const OWNER_COLOR = "#4c6138";

/** Shape returned by member-list / member-mutation endpoints. */
type MemberDTO = {
  id: string;
  name: string;
  initial: string;
  color: string;
  role: (typeof s.tripMembers.$inferSelect)["role"];
  status: (typeof s.tripMembers.$inferSelect)["status"];
  isMe: boolean;
};

type MemberPatch = {
  name?: string;
  initial?: string;
  color?: string;
  status?: "joined" | "pending";
};

function memberDTO(m: typeof s.tripMembers.$inferSelect, meId: string | null): MemberDTO {
  return {
    id: m.id,
    name: m.name,
    initial: m.initial,
    color: m.color,
    role: m.role,
    status: m.status,
    isMe: m.profileId != null && m.profileId === meId,
  };
}

/** Load the (non-deleted) trip row or throw 404. Used to guard mutations. */
async function requireTripRow(tripId: string) {
  const [trip] = await db
    .select()
    .from(s.trips)
    .where(and(eq(s.trips.id, tripId), isNull(s.trips.deletedAt)));
  if (!trip) throw notFound("Trip not found");
  return trip;
}

async function requireMemberRow(tripId: string, memberId: string) {
  const [member] = await db
    .select()
    .from(s.tripMembers)
    .where(and(eq(s.tripMembers.id, memberId), eq(s.tripMembers.tripId, tripId)));
  if (!member) throw notFound("Trip member not found");
  return member;
}

/** Trips owned by me OR that I'm a member of, newest first, as light summaries. */
export async function listTrips(meId: string) {
  const memberTripRows = await db
    .select({ tripId: s.tripMembers.tripId })
    .from(s.tripMembers)
    .where(eq(s.tripMembers.profileId, meId));
  const memberTripIds = Array.from(new Set(memberTripRows.map((r) => r.tripId)));

  const scope = memberTripIds.length
    ? or(eq(s.trips.ownerId, meId), inArray(s.trips.id, memberTripIds))
    : eq(s.trips.ownerId, meId);

  const rows = await db
    .select({ id: s.trips.id })
    .from(s.trips)
    .where(and(isNull(s.trips.deletedAt), scope))
    .orderBy(desc(s.trips.createdAt));

  // v1: assemble each trip via loadTrip+toTripDTO (acceptable per spec) and
  // project down to a summary shape.
  const summaries = [];
  for (const { id } of rows) {
    const ctx = await loadTrip(id);
    if (!ctx) continue;
    const dto = toTripDTO(ctx, meId);
    summaries.push({
      id: dto.id,
      name: dto.name,
      meta: dto.meta,
      baseCurrency: dto.baseCurrency,
      currencies: dto.currencies,
      icon: dto.icon,
      iconBg: dto.iconBg,
      totalMinor: dto.totalMinor,
      memberCount: dto.members.length,
      createdAt: dto.createdAt,
      updatedAt: dto.updatedAt,
    });
  }
  return summaries;
}

/** Full trip DTO (members, expenses, computed balances/transfers) or 404. */
export async function getTrip(tripId: string, meId: string | null) {
  const ctx = await loadTrip(tripId);
  if (!ctx) throw notFound("Trip not found");
  return toTripDTO(ctx, meId);
}

export async function createTrip(meId: string, input: CreateTrip) {
  // Owner member name comes from the profile display name; Thai fallback "คุณ".
  const [profile] = await db
    .select({ displayName: s.profiles.displayName })
    .from(s.profiles)
    .where(eq(s.profiles.id, meId));
  const ownerName = input.ownerName?.trim() || profile?.displayName?.trim() || "คุณ";
  const ownerInitial = input.ownerInitial?.trim() || ([...ownerName][0] ?? "?");

  const codes = Array.from(new Set([input.baseCurrency, ...(input.currencies ?? [])]));

  const newId = await db.transaction(async (tx) => {
    const [trip] = await tx
      .insert(s.trips)
      .values({
        ownerId: meId,
        name: input.name,
        meta: input.meta ?? null,
        baseCurrencyCode: input.baseCurrency,
        icon: input.icon ?? null,
        iconBg: input.iconBg ?? null,
      })
      .returning({ id: s.trips.id });

    await tx
      .insert(s.tripCurrencies)
      .values(codes.map((currencyCode) => ({ tripId: trip.id, currencyCode })));

    await tx.insert(s.tripMembers).values({
      tripId: trip.id,
      profileId: meId,
      name: ownerName,
      initial: ownerInitial,
      color: OWNER_COLOR,
      role: "owner",
      status: "joined",
      joinedAt: new Date(),
    });

    return trip.id;
  });

  return getTrip(newId, meId);
}

export async function updateTrip(tripId: string, input: UpdateTrip, meId: string | null) {
  const trip = await requireTripRow(tripId);

  const set: Partial<typeof s.trips.$inferInsert> = { updatedAt: new Date() };
  if (input.name !== undefined) set.name = input.name;
  if (input.meta !== undefined) set.meta = input.meta;
  if (input.icon !== undefined) set.icon = input.icon;
  if (input.iconBg !== undefined) set.iconBg = input.iconBg;

  if (input.baseCurrency !== undefined && input.baseCurrency !== trip.baseCurrencyCode) {
    const [row] = await db
      .select()
      .from(s.tripCurrencies)
      .where(
        and(eq(s.tripCurrencies.tripId, tripId), eq(s.tripCurrencies.currencyCode, input.baseCurrency)),
      );
    if (!row) throw conflict("CURRENCY_NOT_IN_TRIP", { currency: input.baseCurrency });
    set.baseCurrencyCode = input.baseCurrency;
  }

  await db.update(s.trips).set(set).where(eq(s.trips.id, tripId));
  return getTrip(tripId, meId);
}

/** Soft delete (deleted_at = now). Idempotent-ish: 404 if already gone/absent. */
export async function deleteTrip(tripId: string): Promise<void> {
  const [row] = await db
    .update(s.trips)
    .set({ deletedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(s.trips.id, tripId), isNull(s.trips.deletedAt)))
    .returning({ id: s.trips.id });
  if (!row) throw notFound("Trip not found");
}

export async function addCurrency(tripId: string, currency: string, meId: string | null) {
  await requireTripRow(tripId);
  await db
    .insert(s.tripCurrencies)
    .values({ tripId, currencyCode: currency })
    .onConflictDoNothing();
  return getTrip(tripId, meId);
}

export async function removeCurrency(tripId: string, code: string, meId: string | null) {
  const trip = await requireTripRow(tripId);

  const curRows = await db
    .select({ currencyCode: s.tripCurrencies.currencyCode })
    .from(s.tripCurrencies)
    .where(eq(s.tripCurrencies.tripId, tripId));
  const codes = curRows.map((r) => r.currencyCode);

  if (!codes.includes(code)) throw notFound("Currency not in trip");
  if (codes.length <= 1) throw conflict("LAST_CURRENCY");

  const [inUse] = await db
    .select({ id: s.expenses.id })
    .from(s.expenses)
    .where(
      and(
        eq(s.expenses.tripId, tripId),
        eq(s.expenses.currencyCode, code),
        isNull(s.expenses.deletedAt),
      ),
    )
    .limit(1);
  if (inUse) throw conflict("CURRENCY_IN_USE", { currency: code });

  await db.transaction(async (tx) => {
    if (trip.baseCurrencyCode === code) {
      const nextBase = codes.find((c) => c !== code);
      if (nextBase) {
        await tx
          .update(s.trips)
          .set({ baseCurrencyCode: nextBase, updatedAt: new Date() })
          .where(eq(s.trips.id, tripId));
      }
    }
    await tx
      .delete(s.tripCurrencies)
      .where(and(eq(s.tripCurrencies.tripId, tripId), eq(s.tripCurrencies.currencyCode, code)));
  });

  return getTrip(tripId, meId);
}

export async function addMember(
  tripId: string,
  input: AddTripMember,
  meId: string | null,
): Promise<MemberDTO> {
  await requireTripRow(tripId);
  // A trip already has exactly one owner (created with it); adding a second
  // would violate trip_members_one_owner_uk. Reject up front with a clean 409.
  if (input.role === "owner") {
    throw conflict("CANNOT_ADD_OWNER", { hint: "a trip already has an owner" });
  }
  const [member] = await db
    .insert(s.tripMembers)
    .values({
      tripId,
      name: input.name,
      initial: input.initial,
      color: input.color,
      role: input.role ?? "member",
      // status defaults to "pending" (schema default)
    })
    .returning();
  return memberDTO(member, meId);
}

export async function updateMember(
  tripId: string,
  memberId: string,
  patch: MemberPatch,
  meId: string | null,
): Promise<MemberDTO> {
  await requireMemberRow(tripId, memberId);

  const set: Partial<typeof s.tripMembers.$inferInsert> = { updatedAt: new Date() };
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.initial !== undefined) set.initial = patch.initial;
  if (patch.color !== undefined) set.color = patch.color;
  if (patch.status !== undefined) {
    set.status = patch.status;
    if (patch.status === "joined") set.joinedAt = new Date();
  }

  const [member] = await db
    .update(s.tripMembers)
    .set(set)
    .where(and(eq(s.tripMembers.id, memberId), eq(s.tripMembers.tripId, tripId)))
    .returning();
  return memberDTO(member, meId);
}

export async function removeMember(tripId: string, memberId: string): Promise<void> {
  const member = await requireMemberRow(tripId, memberId);
  if (member.role === "owner") throw conflict("CANNOT_REMOVE_OWNER");

  // No deleted_at filter: the paid_by FK is ON DELETE RESTRICT and still applies
  // to soft-deleted expenses, so any referencing row must block the hard delete.
  const [payer] = await db
    .select({ id: s.expenses.id })
    .from(s.expenses)
    .where(and(eq(s.expenses.tripId, tripId), eq(s.expenses.paidByMemberId, memberId)))
    .limit(1);
  if (payer) throw conflict("PAYER_IN_USE", { memberId });

  await db
    .delete(s.tripMembers)
    .where(and(eq(s.tripMembers.id, memberId), eq(s.tripMembers.tripId, tripId)));
}

/** Currency codes for a trip (guards trip existence). */
export async function listTripCurrencies(tripId: string): Promise<string[]> {
  await requireTripRow(tripId);
  const rows = await db
    .select({ currencyCode: s.tripCurrencies.currencyCode })
    .from(s.tripCurrencies)
    .where(eq(s.tripCurrencies.tripId, tripId));
  return rows.map((r) => r.currencyCode);
}

/** Member DTOs for a trip, creation order (guards trip existence). */
export async function listMembers(tripId: string, meId: string | null): Promise<MemberDTO[]> {
  await requireTripRow(tripId);
  const rows = await db
    .select()
    .from(s.tripMembers)
    .where(eq(s.tripMembers.tripId, tripId))
    .orderBy(s.tripMembers.createdAt);
  return rows.map((m) => memberDTO(m, meId));
}

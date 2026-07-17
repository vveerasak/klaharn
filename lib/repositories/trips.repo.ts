import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { conflict, forbidden, notFound } from "@/lib/api/respond";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import type { AddTripMember, CreateTrip, UpdateTrip } from "@/lib/contracts/trips";
import { loadTrip, loadTripsBatch, toTripDTO, type TripContext } from "./assemble";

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

/**
 * Authorize against an ALREADY-LOADED trip context — owner or a member linked to
 * `meId` — with no extra query. Mirrors `requireTripMember` so read/write paths
 * that must call `loadTrip` anyway can authorize in-memory instead of paying a
 * separate guard round-trip. Same error contract (403 NOT_TRIP_MEMBER).
 */
export function assertTripMember(ctx: TripContext, meId: string): void {
  if (ctx.trip.ownerId === meId) return;
  if (ctx.members.some((m) => m.profileId === meId)) return;
  throw forbidden("NOT_TRIP_MEMBER");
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

/** Guard an owner-only mutation (edit/delete trip, remove/rename members). */
export async function requireTripOwner(tripId: string, meId: string) {
  const trip = await requireTripRow(tripId);
  if (trip.ownerId !== meId) throw forbidden("NOT_TRIP_OWNER");
  return trip;
}

/**
 * Guard a member-level action (add/edit expenses, record settlements): the
 * caller must own the trip or hold a member slot linked to their profile. A
 * guest becomes a member by claiming a slot on the join screen, so this runs
 * AFTER join, not before it.
 */
export async function requireTripMember(tripId: string, meId: string) {
  const trip = await requireTripRow(tripId);
  if (trip.ownerId === meId) return trip;
  const [m] = await db
    .select({ id: s.tripMembers.id })
    .from(s.tripMembers)
    .where(and(eq(s.tripMembers.tripId, tripId), eq(s.tripMembers.profileId, meId)))
    .limit(1);
  if (!m) throw forbidden("NOT_TRIP_MEMBER");
  return trip;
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

  // Batch-load every trip's context in a fixed number of round-trips and return
  // the FULL DTOs. The client used to fetch this light list and then GET each
  // trip individually (N+1); returning full DTOs here (which loadTripsBatch has
  // already assembled) lets the client hydrate from one request. Preserves the
  // createdAt-desc order of `rows`.
  const ctxById = await loadTripsBatch(rows.map((r) => r.id));
  const trips = [];
  for (const { id } of rows) {
    const ctx = ctxById.get(id);
    if (ctx) trips.push(toTripDTO(ctx, meId));
  }
  return trips;
}

/**
 * Full trip DTO (members, expenses, computed balances/transfers) or 404.
 * When `meId` is a session user, authorizes membership from the loaded context
 * (so the caller does NOT need a separate `requireTripMember` guard round-trip).
 * `meId === null` is an internal/trusted call and skips the check.
 */
export async function getTrip(tripId: string, meId: string | null) {
  const ctx = await loadTrip(tripId);
  if (!ctx) throw notFound("Trip not found");
  if (meId !== null) assertTripMember(ctx, meId);
  return toTripDTO(ctx, meId);
}

/**
 * Minimal join-screen data: identity + member roster, NO expenses/balances.
 * Deliberately NOT membership-gated (the share link IS the capability) — this
 * is what a not-yet-joined guest reads to pick who they are. The full trip
 * (`getTrip`) stays members-only.
 */
export async function getTripPreview(tripId: string, meId: string | null) {
  const trip = await requireTripRow(tripId);
  const members = await listMembers(tripId, meId);
  return {
    id: trip.id,
    name: trip.name,
    icon: trip.icon,
    iconBg: trip.iconBg,
    members,
  };
}

/**
 * PUBLIC invite header (no session): just enough to tell someone what/who a
 * share link points to — kind, name, icon, and the inviter's display name. No
 * roster or amounts. Shown on the login screen when arriving via a share link.
 */
export async function getTripInviteHeader(tripId: string) {
  const trip = await requireTripRow(tripId);
  const [owner] = await db
    .select({ name: s.tripMembers.name })
    .from(s.tripMembers)
    .where(and(eq(s.tripMembers.tripId, tripId), eq(s.tripMembers.role, "owner")))
    .limit(1);
  return { kind: "trip" as const, name: trip.name, icon: trip.icon, ownerName: owner?.name ?? null };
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
  meId: string,
): Promise<MemberDTO> {
  const trip = await requireTripRow(tripId);
  // A trip already has exactly one owner (created with it); adding a second
  // would violate trip_members_one_owner_uk. Reject up front with a clean 409.
  if (input.role === "owner") {
    throw conflict("CANNOT_ADD_OWNER", { hint: "a trip already has an owner" });
  }
  // The owner pre-adds placeholder names (no profile yet). Anyone else adding a
  // member is joining as themselves, so the row is linked to their profile — a
  // guest cannot fabricate a member on someone else's behalf.
  const isOwnerCaller = trip.ownerId === meId;
  const [member] = await db
    .insert(s.tripMembers)
    .values({
      tripId,
      profileId: isOwnerCaller ? null : meId,
      name: input.name,
      initial: input.initial,
      color: input.color,
      role: "member",
      status: isOwnerCaller ? "pending" : "joined",
      joinedAt: isOwnerCaller ? null : new Date(),
    })
    .returning();
  return memberDTO(member, meId);
}

export async function updateMember(
  tripId: string,
  memberId: string,
  patch: MemberPatch,
  meId: string,
): Promise<MemberDTO> {
  const trip = await requireTripRow(tripId);
  const member = await requireMemberRow(tripId, memberId);
  const isOwnerCaller = trip.ownerId === meId;

  const set: Partial<typeof s.tripMembers.$inferInsert> = { updatedAt: new Date() };
  if (isOwnerCaller) {
    // Owner manages any member's display fields + status.
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.initial !== undefined) set.initial = patch.initial;
    if (patch.color !== undefined) set.color = patch.color;
    if (patch.status !== undefined) {
      set.status = patch.status;
      if (patch.status === "joined") set.joinedAt = new Date();
    }
  } else {
    // A guest may only CLAIM a member as themselves: the target must be
    // unclaimed (or already theirs), and it links to their profile. They cannot
    // rename/recolor or touch someone else's identity.
    if (member.profileId && member.profileId !== meId) {
      throw forbidden("MEMBER_ALREADY_CLAIMED");
    }
    if (member.role === "owner") throw forbidden("CANNOT_CLAIM_OWNER");
    set.profileId = meId;
    set.status = "joined";
    set.joinedAt = new Date();
  }

  const [member2] = await db
    .update(s.tripMembers)
    .set(set)
    .where(and(eq(s.tripMembers.id, memberId), eq(s.tripMembers.tripId, tripId)))
    .returning();
  return memberDTO(member2, meId);
}

export async function removeMember(
  tripId: string,
  memberId: string,
  meId: string,
): Promise<void> {
  await requireTripOwner(tripId, meId);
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

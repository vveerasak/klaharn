import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { notFound } from "@/lib/api/respond";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";

/**
 * Invites resource: shareable trip/bill links (design §3). An invite targets a
 * trip XOR a bill; the guest-join path is a Phase-later TODO — v1 just links a
 * signed-in profile to a pending member slot and bumps the use count.
 */

type CreateInviteInput = {
  tripId?: string;
  billId?: string;
  expiresInHours?: number;
  maxUses?: number;
};

export async function createInvite(meId: string, input: CreateInviteInput) {
  // Guard the target exists (non-deleted) so a bad id yields 404, not an FK 500.
  if (input.tripId) {
    const [t] = await db
      .select({ id: s.trips.id })
      .from(s.trips)
      .where(and(eq(s.trips.id, input.tripId), isNull(s.trips.deletedAt)));
    if (!t) throw notFound("Trip not found");
  } else if (input.billId) {
    const [b] = await db
      .select({ id: s.bills.id })
      .from(s.bills)
      .where(and(eq(s.bills.id, input.billId), isNull(s.bills.deletedAt)));
    if (!b) throw notFound("Bill not found");
  }

  const expiresAt = input.expiresInHours
    ? new Date(Date.now() + input.expiresInHours * 3_600_000)
    : null;

  const [invite] = await db
    .insert(s.invites)
    .values({
      token: randomUUID(),
      tripId: input.tripId ?? null,
      billId: input.billId ?? null,
      createdBy: meId,
      expiresAt,
      maxUses: input.maxUses ?? null,
    })
    .returning();
  return invite;
}

/** Invites for a trip, newest first. */
export async function listTripInvites(tripId: string) {
  return db
    .select()
    .from(s.invites)
    .where(eq(s.invites.tripId, tripId))
    .orderBy(desc(s.invites.createdAt));
}

/** Fetch by id (owner-side management, e.g. resend); 404 if missing. */
export async function getInvite(id: string) {
  const [invite] = await db.select().from(s.invites).where(eq(s.invites.id, id));
  if (!invite) throw notFound("Invite not found");
  return invite;
}

/** Resolve a live invite by token; 404 if missing/revoked/expired/exhausted. */
export async function getByToken(token: string) {
  const [invite] = await db.select().from(s.invites).where(eq(s.invites.token, token));
  if (!invite || invite.revoked) throw notFound("Invite not found");
  if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
    throw notFound("Invite expired");
  }
  if (invite.maxUses != null && invite.useCount >= invite.maxUses) {
    throw notFound("Invite fully used");
  }
  return invite;
}

/** Public preview for the join screen: what kind of thing + its name. */
export async function getInvitePreview(token: string) {
  const invite = await getByToken(token);
  if (invite.tripId) {
    const [trip] = await db
      .select({ name: s.trips.name })
      .from(s.trips)
      .where(and(eq(s.trips.id, invite.tripId), isNull(s.trips.deletedAt)));
    if (!trip) throw notFound("Invite target not found");
    return { kind: "trip" as const, name: trip.name };
  }
  const [bill] = await db
    .select({ name: s.bills.name })
    .from(s.bills)
    .where(and(eq(s.bills.id, invite.billId ?? ""), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Invite target not found");
  return { kind: "bill" as const, name: bill.name };
}

/**
 * Accept an invite. v1 (best-effort): bump use_count and, for trip invites,
 * link the signed-in profile to the first unclaimed pending member slot.
 * TODO: guest path (create a fresh guest member when no slot is free) + bills.
 */
export async function acceptInvite(token: string, meId: string) {
  const invite = await getByToken(token);

  return db.transaction(async (tx) => {
    if (invite.tripId) {
      const existing = await tx
        .select({ id: s.tripMembers.id })
        .from(s.tripMembers)
        .where(and(eq(s.tripMembers.tripId, invite.tripId), eq(s.tripMembers.profileId, meId)))
        .limit(1);

      // Already a member → idempotent no-op (does NOT consume a use).
      if (existing.length > 0) return { tripId: invite.tripId, joined: false };

      const [pending] = await tx
        .select({ id: s.tripMembers.id })
        .from(s.tripMembers)
        .where(
          and(
            eq(s.tripMembers.tripId, invite.tripId),
            isNull(s.tripMembers.profileId),
            eq(s.tripMembers.status, "pending"),
          ),
        )
        .orderBy(s.tripMembers.createdAt)
        .limit(1);

      // No free slot → no join, no use consumed. TODO(guest): create a member.
      if (!pending) return { tripId: invite.tripId, joined: false };

      await tx
        .update(s.tripMembers)
        .set({ profileId: meId, status: "joined", joinedAt: new Date(), updatedAt: new Date() })
        .where(eq(s.tripMembers.id, pending.id));
      // Only a real join consumes a use.
      await tx
        .update(s.invites)
        .set({ useCount: sql`${s.invites.useCount} + 1` })
        .where(eq(s.invites.id, invite.id));
      return { tripId: invite.tripId, joined: true };
    }

    // TODO(bill): bill guest-join path (link/create a bill member).
    return { billId: invite.billId, joined: false };
  });
}

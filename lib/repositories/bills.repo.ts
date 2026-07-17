import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { z } from "zod";
import { badRequest, conflict, forbidden, notFound } from "@/lib/api/respond";
import type { BillMemberInput, CreateBill, UpdateBill } from "@/lib/contracts/bills";
import { updateBillItem } from "@/lib/contracts/bills";
import type { ItemInput } from "@/lib/contracts/expenses";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { billSharesMinor } from "@/lib/money";
import {
  breakdownDTO,
  loadBill,
  loadBillsBatch,
  toBillDTO,
  toBillMinor,
  type BillContext,
} from "@/lib/repositories/assemble";

type UpdateBillItem = z.infer<typeof updateBillItem>;
type BillInsert = typeof s.bills.$inferInsert;
type BillItemInsert = typeof s.billItems.$inferInsert;

/** The six shared receipt-adjustment fields (all optional on the wire). */
interface ReceiptPatch {
  discountType?: "percent" | "amount";
  foodDiscountPctBps?: number;
  foodDiscountMinor?: number;
  discountSplit?: "proportional" | "equal";
  serviceRateBps?: number;
  vatRateBps?: number;
}

/** Map wire receipt fields → column patch (only the keys actually present). */
function receiptPatch(p: ReceiptPatch): Partial<BillInsert> {
  const set: Partial<BillInsert> = {};
  if (p.discountType !== undefined) set.discountType = p.discountType;
  if (p.foodDiscountPctBps !== undefined) set.foodDiscountPctBps = p.foodDiscountPctBps;
  if (p.foodDiscountMinor !== undefined) set.foodDiscountMinor = BigInt(p.foodDiscountMinor);
  if (p.discountSplit !== undefined) set.discountSplit = p.discountSplit;
  if (p.serviceRateBps !== undefined) set.serviceRateBps = p.serviceRateBps;
  if (p.vatRateBps !== undefined) set.vatRateBps = p.vatRateBps;
  return set;
}

/** Throw 404 unless a live (non-deleted) bill exists. */
async function assertBillExists(billId: string): Promise<void> {
  const [b] = await db
    .select({ id: s.bills.id })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!b) throw notFound("Bill not found");
}

/** Guard an owner-only bill mutation (edit/delete bill, remove member). */
export async function requireBillOwner(billId: string, meId: string): Promise<void> {
  const [b] = await db
    .select({ ownerId: s.bills.ownerId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!b) throw notFound("Bill not found");
  if (b.ownerId !== meId) throw forbidden("NOT_BILL_OWNER");
}

function itemDTO(row: typeof s.billItems.$inferSelect, claimedBy: string[]) {
  return {
    id: row.id,
    name: row.name,
    priceMinor: row.priceMinor,
    alcohol: row.alcohol,
    quantity: row.quantity,
    claimedBy,
  };
}

/**
 * The current user's bills (newest first) as FULL DTOs. The client used to fetch
 * a light list and then GET each bill individually (N+1); batch-assembling them
 * here lets the client hydrate from a single request.
 */
export async function listBills(meId: string) {
  // Bills I own OR am a member of (a guest who joined via share link).
  const memberBillRows = await db
    .select({ billId: s.billMembers.billId })
    .from(s.billMembers)
    .where(eq(s.billMembers.profileId, meId));
  const memberBillIds = Array.from(new Set(memberBillRows.map((r) => r.billId)));
  const scope = memberBillIds.length
    ? or(eq(s.bills.ownerId, meId), inArray(s.bills.id, memberBillIds))
    : eq(s.bills.ownerId, meId);

  const rows = await db
    .select({ id: s.bills.id })
    .from(s.bills)
    .where(and(isNull(s.bills.deletedAt), scope))
    .orderBy(desc(s.bills.createdAt), desc(s.bills.id));
  if (rows.length === 0) return [];

  const ctxById = await loadBillsBatch(rows.map((r) => r.id));
  const bills = [];
  for (const { id } of rows) {
    const ctx = ctxById.get(id);
    if (ctx) bills.push(toBillDTO(ctx, meId));
  }
  return bills;
}

export async function getBill(billId: string, meId: string | null) {
  const ctx = await loadBill(billId);
  if (!ctx) throw notFound("Bill not found");
  if (meId !== null) assertBillMember(ctx, meId);
  return toBillDTO(ctx, meId);
}

/**
 * Join-screen data: identity + member roster, NO items/breakdown. Not
 * membership-gated (the share link is the capability); the full bill stays
 * owner/member-only via `requireBillAccess`.
 */
export async function getBillPreview(billId: string, meId: string | null) {
  const [bill] = await db
    .select({ id: s.bills.id, name: s.bills.name, icon: s.bills.icon, paidByMemberId: s.bills.paidByMemberId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Bill not found");
  const members = await db
    .select()
    .from(s.billMembers)
    .where(eq(s.billMembers.billId, billId))
    .orderBy(s.billMembers.sortOrder);
  return {
    id: bill.id,
    name: bill.name,
    icon: bill.icon,
    paidByMemberId: bill.paidByMemberId,
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      initial: m.initial,
      color: m.color,
      status: m.status,
      isMe: m.profileId != null && m.profileId === meId,
    })),
  };
}

/**
 * PUBLIC invite header (no session): kind + name + icon + inviter name for the
 * login screen when arriving via a share link. No items/amounts/roster.
 */
export async function getBillInviteHeader(billId: string) {
  const [bill] = await db
    .select({ name: s.bills.name, icon: s.bills.icon, paidByMemberId: s.bills.paidByMemberId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Bill not found");
  let ownerName: string | null = null;
  if (bill.paidByMemberId) {
    const [m] = await db
      .select({ name: s.billMembers.name })
      .from(s.billMembers)
      .where(eq(s.billMembers.id, bill.paidByMemberId));
    ownerName = m?.name ?? null;
  }
  return { kind: "bill" as const, name: bill.name, icon: bill.icon, ownerName };
}

/**
 * Authorize against an ALREADY-LOADED bill context (owner or member linked to
 * `meId`) with no extra query. In-memory mirror of `requireBillAccess` so read
 * paths that call `loadBill` anyway skip the separate guard round-trip.
 */
export function assertBillMember(ctx: BillContext, meId: string): void {
  if (ctx.bill.ownerId === meId) return;
  if (ctx.members.some((m) => m.profileId === meId)) return;
  throw forbidden("NOT_BILL_MEMBER");
}

/** Guard read/participant access to a bill: the owner or a member linked to me. */
export async function requireBillAccess(billId: string, meId: string): Promise<void> {
  const [bill] = await db
    .select({ ownerId: s.bills.ownerId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Bill not found");
  if (bill.ownerId === meId) return;
  const [m] = await db
    .select({ id: s.billMembers.id })
    .from(s.billMembers)
    .where(and(eq(s.billMembers.billId, billId), eq(s.billMembers.profileId, meId)))
    .limit(1);
  if (!m) throw forbidden("NOT_BILL_MEMBER");
}

/**
 * Claim a bill member as yourself (the eat "นี่คือฉัน" pick): links the row to
 * your profile + marks it joined, so you become a real member (list + access).
 * Owner may also rename/recolor. Mirrors the trip member claim.
 */
export async function updateBillMember(
  billId: string,
  memberId: string,
  patch: { name?: string; initial?: string; color?: string; status?: "joined" | "pending" },
  meId: string,
) {
  const [bill] = await db
    .select({ ownerId: s.bills.ownerId, paidByMemberId: s.bills.paidByMemberId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Bill not found");
  const [member] = await db
    .select()
    .from(s.billMembers)
    .where(and(eq(s.billMembers.id, memberId), eq(s.billMembers.billId, billId)));
  if (!member) throw notFound("Member not found");

  const set: Partial<typeof s.billMembers.$inferInsert> = { updatedAt: new Date() };
  if (bill.ownerId === meId) {
    if (patch.name !== undefined) set.name = patch.name;
    if (patch.initial !== undefined) set.initial = patch.initial;
    if (patch.color !== undefined) set.color = patch.color;
    if (patch.status !== undefined) {
      set.status = patch.status;
      if (patch.status === "joined") set.joinedAt = new Date();
    }
  } else {
    // A guest may claim only an UNCLAIMED, not-yet-joined slot (or re-touch their
    // own). The payer slot is reserved for whoever fronted the money — structural,
    // not reliant on it happening to be "joined".
    if (member.profileId && member.profileId !== meId) throw forbidden("MEMBER_ALREADY_CLAIMED");
    if (member.status === "joined" && member.profileId !== meId) throw forbidden("MEMBER_ALREADY_CLAIMED");
    if (bill.paidByMemberId === memberId && member.profileId !== meId) {
      throw forbidden("CANNOT_CLAIM_PAYER");
    }
    set.profileId = meId;
    set.status = "joined";
    set.joinedAt = new Date();
  }

  const [row] = await db
    .update(s.billMembers)
    .set(set)
    .where(and(eq(s.billMembers.id, memberId), eq(s.billMembers.billId, billId)))
    .returning();
  return {
    id: row.id,
    name: row.name,
    initial: row.initial,
    color: row.color,
    status: row.status,
    isMe: row.profileId != null && row.profileId === meId,
  };
}

/**
 * Create a bill with its members + items in one transaction.
 *
 * NOTE: per-item `claimedBy` from the create payload is intentionally IGNORED.
 * At create time the client sends member OBJECTS (no ids yet); the ids that
 * `claimedBy` would reference are generated here, so any incoming ids cannot be
 * matched. Claims are toggled after creation via the claims endpoint. `members`
 * keep their input order (sortOrder = index) and `paidByIndex` maps to the
 * generated member id.
 */
export async function createBill(meId: string, input: CreateBill) {
  if (input.paidByIndex >= input.members.length) {
    throw badRequest("paidByIndex is out of range");
  }

  const billId = randomUUID();
  const members = input.members.map((m, i) => ({
    id: randomUUID(),
    billId,
    name: m.name,
    initial: m.initial,
    color: m.color,
    status: m.status ?? ("pending" as const),
    sortOrder: i,
  }));
  const paidByMemberId = members[input.paidByIndex]?.id ?? members[0].id;
  const items: BillItemInsert[] = input.items.map((it, i) => ({
    id: randomUUID(),
    billId,
    name: it.name,
    priceMinor: BigInt(it.priceMinor),
    alcohol: it.alcohol,
    quantity: it.quantity,
    sortOrder: i,
  }));

  await db.transaction(async (tx) => {
    await tx.insert(s.bills).values({
      id: billId,
      ownerId: meId,
      name: input.name,
      icon: input.icon,
      currencyCode: input.currency,
      paidByMemberId,
      ...receiptPatch(input),
    });
    await tx.insert(s.billMembers).values(members);
    await tx.insert(s.billItems).values(items);
  });

  return getBill(billId, meId);
}

export async function updateBill(billId: string, patch: UpdateBill, meId: string | null = null) {
  const set: Partial<BillInsert> = receiptPatch(patch);
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.icon !== undefined) set.icon = patch.icon;
  if (patch.paidByMemberId !== undefined) {
    const [m] = await db
      .select({ id: s.billMembers.id })
      .from(s.billMembers)
      .where(and(eq(s.billMembers.id, patch.paidByMemberId), eq(s.billMembers.billId, billId)));
    if (!m) throw badRequest("paidByMemberId is not a member of this bill");
    set.paidByMemberId = patch.paidByMemberId;
  }
  // Empty PATCH is a valid no-op: never call .set({}) (Drizzle throws on it).
  if (Object.keys(set).length === 0) {
    await assertBillExists(billId);
  } else {
    set.updatedAt = new Date();
    const [row] = await db
      .update(s.bills)
      .set(set)
      .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)))
      .returning({ id: s.bills.id });
    if (!row) throw notFound("Bill not found");
  }
  return getBill(billId, meId);
}

/** Soft delete (sets deleted_at). */
export async function deleteBill(billId: string): Promise<void> {
  const [row] = await db
    .update(s.bills)
    .set({ deletedAt: new Date() })
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)))
    .returning({ id: s.bills.id });
  if (!row) throw notFound("Bill not found");
}

export async function addMember(billId: string, input: BillMemberInput, meId: string) {
  const [bill] = await db
    .select({ ownerId: s.bills.ownerId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Bill not found");
  // Owner pre-adds placeholder names; anyone else is adding themselves, so the
  // row links to their profile (a guest can't fabricate a member for someone else).
  const isOwnerCaller = bill.ownerId === meId;
  const [agg] = await db
    .select({ max: sql<number>`coalesce(max(${s.billMembers.sortOrder}), -1)` })
    .from(s.billMembers)
    .where(eq(s.billMembers.billId, billId));
  const [row] = await db
    .insert(s.billMembers)
    .values({
      billId,
      profileId: isOwnerCaller ? null : meId,
      name: input.name,
      initial: input.initial,
      color: input.color,
      status: isOwnerCaller ? (input.status ?? "pending") : "joined",
      joinedAt: isOwnerCaller ? null : new Date(),
      sortOrder: Number(agg?.max ?? -1) + 1,
    })
    .returning();
  return {
    id: row.id,
    name: row.name,
    initial: row.initial,
    color: row.color,
    status: row.status,
    isMe: row.profileId != null && row.profileId === meId,
  };
}

export async function removeMember(billId: string, memberId: string): Promise<void> {
  const [bill] = await db
    .select({ paidBy: s.bills.paidByMemberId })
    .from(s.bills)
    .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt)));
  if (!bill) throw notFound("Bill not found");
  if (bill.paidBy === memberId) throw conflict("PAYER_IN_USE");

  const deleted = await db
    .delete(s.billMembers)
    .where(and(eq(s.billMembers.id, memberId), eq(s.billMembers.billId, billId)))
    .returning({ id: s.billMembers.id });
  if (deleted.length === 0) throw notFound("Member not found");
}

/** Add one item; honors `claimedBy` for member ids that belong to this bill. */
export async function addItem(billId: string, item: ItemInput) {
  // Existence check, next sort order, and claim-member validation are all
  // independent — resolve in ONE parallel wave, not three serial round-trips.
  const [[bill], [agg], memberRows] = await Promise.all([
    db
      .select({ id: s.bills.id })
      .from(s.bills)
      .where(and(eq(s.bills.id, billId), isNull(s.bills.deletedAt))),
    db
      .select({ max: sql<number>`coalesce(max(${s.billItems.sortOrder}), -1)` })
      .from(s.billItems)
      .where(eq(s.billItems.billId, billId)),
    item.claimedBy.length
      ? db
          .select({ id: s.billMembers.id })
          .from(s.billMembers)
          .where(and(eq(s.billMembers.billId, billId), inArray(s.billMembers.id, item.claimedBy)))
      : Promise.resolve([] as { id: string }[]),
  ]);
  if (!bill) throw notFound("Bill not found");
  const claimIds = (memberRows as { id: string }[]).map((r) => r.id);

  const itemId = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(s.billItems).values({
      id: itemId,
      billId,
      name: item.name,
      priceMinor: BigInt(item.priceMinor),
      alcohol: item.alcohol,
      quantity: item.quantity,
      addedByMemberId: item.addedBy ?? null,
      sortOrder: Number(agg?.max ?? -1) + 1,
    });
    if (claimIds.length) {
      await tx
        .insert(s.billItemClaims)
        .values(claimIds.map((mid) => ({ billItemId: itemId, memberId: mid })));
    }
  });

  return {
    id: itemId,
    name: item.name,
    priceMinor: BigInt(item.priceMinor),
    alcohol: item.alcohol,
    quantity: item.quantity,
    claimedBy: claimIds,
  };
}

export async function updateItem(billId: string, itemId: string, patch: UpdateBillItem) {
  const set: Partial<BillItemInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.priceMinor !== undefined) set.priceMinor = BigInt(patch.priceMinor);
  if (patch.alcohol !== undefined) set.alcohol = patch.alcohol;
  if (patch.quantity !== undefined) set.quantity = patch.quantity;

  let row: typeof s.billItems.$inferSelect | undefined;
  if (Object.keys(set).length > 0) {
    [row] = await db
      .update(s.billItems)
      .set(set)
      .where(and(eq(s.billItems.id, itemId), eq(s.billItems.billId, billId)))
      .returning();
  } else {
    [row] = await db
      .select()
      .from(s.billItems)
      .where(and(eq(s.billItems.id, itemId), eq(s.billItems.billId, billId)));
  }
  if (!row) throw notFound("Item not found");

  const claims = await db
    .select({ memberId: s.billItemClaims.memberId })
    .from(s.billItemClaims)
    .where(eq(s.billItemClaims.billItemId, itemId));
  return itemDTO(row, claims.map((c) => c.memberId));
}

export async function deleteItem(billId: string, itemId: string): Promise<void> {
  const deleted = await db
    .delete(s.billItems)
    .where(and(eq(s.billItems.id, itemId), eq(s.billItems.billId, billId)))
    .returning({ id: s.billItems.id });
  if (deleted.length === 0) throw notFound("Item not found");
}

/** Idempotently toggle one member's claim on one item. */
export async function setClaim(
  billId: string,
  itemId: string,
  memberId: string,
  on: boolean,
): Promise<void> {
  // Both existence checks are independent — one round-trip, not two.
  const [[item], [member]] = await Promise.all([
    db
      .select({ id: s.billItems.id })
      .from(s.billItems)
      .where(and(eq(s.billItems.id, itemId), eq(s.billItems.billId, billId))),
    db
      .select({ id: s.billMembers.id })
      .from(s.billMembers)
      .where(and(eq(s.billMembers.id, memberId), eq(s.billMembers.billId, billId))),
  ]);
  if (!item) throw notFound("Item not found");
  if (!member) throw notFound("Member not found");

  if (on) {
    await db
      .insert(s.billItemClaims)
      .values({ billItemId: itemId, memberId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(s.billItemClaims)
      .where(and(eq(s.billItemClaims.billItemId, itemId), eq(s.billItemClaims.memberId, memberId)));
  }
}

export async function breakdown(billId: string, meId?: string) {
  const ctx = await loadBill(billId);
  if (!ctx) throw notFound("Bill not found");
  if (meId !== undefined) assertBillMember(ctx, meId);
  return breakdownDTO(billSharesMinor(toBillMinor(ctx)));
}

/** Create a bill-scoped invite (share link) and return its token + public url. */
export async function createShare(billId: string, meId: string) {
  await assertBillExists(billId);
  const token = randomUUID();
  await db.insert(s.invites).values({ token, billId, createdBy: meId });
  return { token, url: `klaharn.app/eat/${token}` };
}

/** Public guest view resolved from a share token. */
export async function getShared(token: string) {
  const [invite] = await db
    .select()
    .from(s.invites)
    .where(
      and(eq(s.invites.token, token), isNotNull(s.invites.billId), eq(s.invites.revoked, false)),
    );
  if (!invite?.billId) throw notFound("Share link not found");
  if (invite.expiresAt && invite.expiresAt.getTime() <= Date.now()) {
    throw notFound("Share link expired");
  }
  const ctx = await loadBill(invite.billId);
  if (!ctx) throw notFound("Bill not found");
  return toBillDTO(ctx, null);
}

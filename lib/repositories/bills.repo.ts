import { randomUUID } from "node:crypto";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { z } from "zod";
import { badRequest, conflict, notFound } from "@/lib/api/respond";
import type { BillMemberInput, CreateBill, UpdateBill } from "@/lib/contracts/bills";
import { updateBillItem } from "@/lib/contracts/bills";
import type { ItemInput } from "@/lib/contracts/expenses";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { billSharesMinor } from "@/lib/money";
import { breakdownDTO, loadBill, toBillDTO, toBillMinor } from "@/lib/repositories/assemble";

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
 * Light list of the current user's bills (newest first). Member/item counts are
 * fetched with two grouped aggregates rather than assembling every bill in full.
 */
export async function listBills(meId: string) {
  const rows = await db
    .select()
    .from(s.bills)
    .where(and(eq(s.bills.ownerId, meId), isNull(s.bills.deletedAt)))
    .orderBy(desc(s.bills.createdAt), desc(s.bills.id));
  if (rows.length === 0) return [];

  const ids = rows.map((b) => b.id);
  const memberCounts = await db
    .select({ billId: s.billMembers.billId, n: sql<number>`count(*)::int` })
    .from(s.billMembers)
    .where(inArray(s.billMembers.billId, ids))
    .groupBy(s.billMembers.billId);
  const itemCounts = await db
    .select({ billId: s.billItems.billId, n: sql<number>`count(*)::int` })
    .from(s.billItems)
    .where(inArray(s.billItems.billId, ids))
    .groupBy(s.billItems.billId);
  const mMap = new Map(memberCounts.map((r) => [r.billId, Number(r.n)]));
  const iMap = new Map(itemCounts.map((r) => [r.billId, Number(r.n)]));

  return rows.map((b) => ({
    id: b.id,
    name: b.name,
    icon: b.icon,
    currency: b.currencyCode,
    memberCount: mMap.get(b.id) ?? 0,
    itemCount: iMap.get(b.id) ?? 0,
    createdAt: b.createdAt,
  }));
}

export async function getBill(billId: string, meId: string | null) {
  const ctx = await loadBill(billId);
  if (!ctx) throw notFound("Bill not found");
  return toBillDTO(ctx, meId);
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

export async function addMember(billId: string, input: BillMemberInput, meId: string | null = null) {
  await assertBillExists(billId);
  const [agg] = await db
    .select({ max: sql<number>`coalesce(max(${s.billMembers.sortOrder}), -1)` })
    .from(s.billMembers)
    .where(eq(s.billMembers.billId, billId));
  const [row] = await db
    .insert(s.billMembers)
    .values({
      billId,
      name: input.name,
      initial: input.initial,
      color: input.color,
      status: input.status ?? "pending",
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
  await assertBillExists(billId);
  const [agg] = await db
    .select({ max: sql<number>`coalesce(max(${s.billItems.sortOrder}), -1)` })
    .from(s.billItems)
    .where(eq(s.billItems.billId, billId));

  const claimIds = item.claimedBy.length
    ? (
        await db
          .select({ id: s.billMembers.id })
          .from(s.billMembers)
          .where(and(eq(s.billMembers.billId, billId), inArray(s.billMembers.id, item.claimedBy)))
      ).map((r) => r.id)
    : [];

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
  const [item] = await db
    .select({ id: s.billItems.id })
    .from(s.billItems)
    .where(and(eq(s.billItems.id, itemId), eq(s.billItems.billId, billId)));
  if (!item) throw notFound("Item not found");
  const [member] = await db
    .select({ id: s.billMembers.id })
    .from(s.billMembers)
    .where(and(eq(s.billMembers.id, memberId), eq(s.billMembers.billId, billId)));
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

export async function breakdown(billId: string) {
  const ctx = await loadBill(billId);
  if (!ctx) throw notFound("Bill not found");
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

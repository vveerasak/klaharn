import { randomUUID } from "node:crypto";
import { and, eq, isNull } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { forbidden, notFound } from "@/lib/api/respond";
import { allocateEqual, expPool, receiptComputeMinor } from "@/lib/money";
import { scaleRate } from "@/lib/money/currency";
import { todayFxDay } from "@/lib/fx/day";
import type { CurrencyCode } from "@/lib/types";
import type { CreateExpense, ItemInput, UpdateExpense } from "@/lib/contracts/expenses";
import { breakdownDTO, loadTrip, toTripDTO, toTripMinor } from "./assemble";
import { resolveRateScaled } from "./reference.repo";
import { assertTripMember } from "./trips.repo";

/**
 * Resolve the FX snapshot to store on an expense. NULL when the expense is in
 * the trip base currency (identity). Manual = the user's pre-bought rate;
 * otherwise the rate-of-the-day for `occurredAt` (snapshot so it never drifts).
 */
async function resolveFxSnapshot(
  currency: CurrencyCode,
  base: CurrencyCode,
  occurredAt: string,
  fxMode: "auto" | "manual" | undefined,
  manualRate: string | undefined,
): Promise<{ fxRateScaled: bigint | null; fxIsManual: boolean }> {
  if (currency === base) return { fxRateScaled: null, fxIsManual: false };
  if (fxMode === "manual" && manualRate != null && manualRate.trim() !== "") {
    return { fxRateScaled: scaleRate(Number(manualRate)), fxIsManual: true };
  }
  return { fxRateScaled: await resolveRateScaled(currency, occurredAt), fxIsManual: false };
}

/**
 * Trip-expense repository. Route handlers stay thin: they parse the contract
 * and delegate here. All money in/out is integer minor units (`bigint` in the
 * DB, `number` on the parsed contract → converted at the boundary). Compute is
 * always routed through the shared money engine via `assemble` so balances,
 * transfers and breakdowns stay consistent with the rest of the API.
 */

/** Fields shared by expenses + bills; contract sends `number`/undefined. */
export interface UpdateItemPatch {
  name?: string;
  priceMinor?: number;
  alcohol?: boolean;
  quantity?: number;
}

/** Map the (optional) receipt-adjustment contract fields → insert columns with defaults. */
function receiptColsForInsert(input: CreateExpense) {
  return {
    discountType: input.discountType ?? "percent",
    foodDiscountPctBps: input.foodDiscountPctBps ?? 0,
    foodDiscountMinor: BigInt(input.foodDiscountMinor ?? 0),
    discountSplit: input.discountSplit ?? "proportional",
    serviceRateBps: input.serviceRateBps ?? 0,
    vatRateBps: input.vatRateBps ?? 0,
  } satisfies Partial<typeof s.expenses.$inferInsert>;
}

/** Load the trip context or 404. */
async function requireTrip(tripId: string) {
  const ctx = await loadTrip(tripId);
  if (!ctx) throw notFound("Trip not found");
  return ctx;
}

/**
 * The single-expense DTO (shape from `toTripDTO(...).expenses`). Pass `meId` to
 * authorize membership from the loaded context (GET route path, so no separate
 * guard query); internal callers omit it (already authorized upstream).
 */
export async function getExpense(tripId: string, expenseId: string, meId?: string) {
  const ctx = await requireTrip(tripId);
  if (meId !== undefined) assertTripMember(ctx, meId);
  const dto = toTripDTO(ctx, null);
  const expense = dto.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");
  return expense;
}

export async function createExpense(tripId: string, input: CreateExpense, meId: string) {
  const ctx = await requireTrip(tripId);
  assertTripMember(ctx, meId);
  const base = ctx.trip.baseCurrencyCode as CurrencyCode;
  const occurredAt = input.occurredAt ?? todayFxDay();
  const fx = await resolveFxSnapshot(input.currency, base, occurredAt, input.fxMode, input.manualRate);

  const expenseId = randomUUID();
  const itemsInput = input.splitMode === "items" ? (input.items ?? []) : [];
  // Items mode: amount_minor = gross subtotal. Equal mode: entered amount.
  const amountMinor =
    input.splitMode === "items"
      ? itemsInput.reduce((sum, it) => sum + BigInt(it.priceMinor), 0n)
      : BigInt(input.amountMinor ?? 0);

  // Pre-generate item ids so items and their claims each go in as ONE batch
  // insert (not a per-item loop of round-trips).
  const itemValues = itemsInput.map((it, i) => ({
    id: randomUUID(),
    expenseId,
    name: it.name,
    priceMinor: BigInt(it.priceMinor),
    alcohol: it.alcohol,
    quantity: it.quantity,
    sortOrder: i,
  }));
  const claimValues = itemsInput.flatMap((it, i) =>
    it.claimedBy.map((memberId) => ({ expenseItemId: itemValues[i].id, memberId })),
  );
  const participants = input.splitMode === "items" ? [] : (input.participants ?? []);

  const { expenseRow, itemRows } = await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(s.expenses)
      .values({
        id: expenseId,
        tripId,
        title: input.title,
        icon: input.icon,
        amountMinor,
        currencyCode: input.currency,
        paidByMemberId: input.paidByMemberId,
        splitMode: input.splitMode,
        occurredAt,
        fxRateScaled: fx.fxRateScaled,
        fxIsManual: fx.fxIsManual,
        ...receiptColsForInsert(input),
      })
      .returning();
    let items: (typeof s.expenseItems.$inferSelect)[] = [];
    if (itemValues.length) items = await tx.insert(s.expenseItems).values(itemValues).returning();
    if (claimValues.length) await tx.insert(s.expenseItemClaims).values(claimValues);
    if (participants.length) {
      await tx
        .insert(s.expenseParticipants)
        .values(participants.map((memberId) => ({ expenseId, memberId })));
    }
    return { expenseRow: row, itemRows: items };
  });

  // Build the response from the loaded context + the just-written rows — no
  // second full-trip reload.
  const claimsByItem = new Map<string, string[]>(
    itemsInput.map((it, i) => [itemValues[i].id, it.claimedBy]),
  );
  const items = itemRows.map((r) => ({ ...r, claimedBy: claimsByItem.get(r.id) ?? [] }));
  ctx.expenses.unshift({ ...expenseRow, items, participants });
  const created = toTripDTO(ctx, null).expenses.find((e) => e.id === expenseId);
  if (!created) throw notFound("Expense not found");
  return created;
}

export async function updateExpense(
  tripId: string,
  expenseId: string,
  patch: UpdateExpense,
  meId: string,
) {
  const ctx = await requireTrip(tripId);
  assertTripMember(ctx, meId);
  const existing = ctx.expenses.find((e) => e.id === expenseId);
  if (!existing) throw notFound("Expense not found");
  const base = ctx.trip.baseCurrencyCode as CurrencyCode;

  const set: Partial<typeof s.expenses.$inferInsert> = {};
  if (patch.title !== undefined) set.title = patch.title;
  if (patch.icon !== undefined) set.icon = patch.icon;
  if (patch.currency !== undefined) set.currencyCode = patch.currency;
  if (patch.paidByMemberId !== undefined) set.paidByMemberId = patch.paidByMemberId;
  if (patch.splitMode !== undefined) set.splitMode = patch.splitMode;
  if (patch.occurredAt !== undefined) set.occurredAt = patch.occurredAt;
  if (patch.amountMinor !== undefined) set.amountMinor = BigInt(patch.amountMinor);
  if (patch.discountType !== undefined) set.discountType = patch.discountType;
  if (patch.foodDiscountPctBps !== undefined) set.foodDiscountPctBps = patch.foodDiscountPctBps;
  if (patch.foodDiscountMinor !== undefined) set.foodDiscountMinor = BigInt(patch.foodDiscountMinor);
  if (patch.discountSplit !== undefined) set.discountSplit = patch.discountSplit;
  if (patch.serviceRateBps !== undefined) set.serviceRateBps = patch.serviceRateBps;
  if (patch.vatRateBps !== undefined) set.vatRateBps = patch.vatRateBps;

  // Re-snapshot the FX rate if currency/date/mode/rate changed, preserving a
  // manual rate across a date-only edit.
  const touchesFx =
    patch.currency !== undefined ||
    patch.occurredAt !== undefined ||
    patch.fxMode !== undefined ||
    patch.manualRate !== undefined;
  if (touchesFx) {
    const newCurrency = (patch.currency ?? existing.currencyCode) as CurrencyCode;
    const newOccurred = patch.occurredAt ?? (existing.occurredAt as string);
    const mode = patch.fxMode ?? (existing.fxIsManual ? "manual" : "auto");
    if (newCurrency === base) {
      set.fxRateScaled = null;
      set.fxIsManual = false;
    } else if (mode === "manual") {
      const hasNew = patch.manualRate != null && patch.manualRate.trim() !== "";
      set.fxRateScaled = hasNew ? scaleRate(Number(patch.manualRate)) : existing.fxRateScaled;
      set.fxIsManual = true;
    } else {
      set.fxRateScaled = await resolveRateScaled(newCurrency, newOccurred);
      set.fxIsManual = false;
    }
  }

  // Items-mode amount_minor tracks the gross subtotal; fold it into the same
  // UPDATE as the rest of the patch instead of a separate re-SELECT/UPDATE pass.
  if (patch.items !== undefined) {
    const mode = set.splitMode ?? existing.splitMode;
    if (mode === "items") {
      set.amountMinor = patch.items.reduce((a, it) => a + BigInt(it.priceMinor), 0n);
    }
  }

  // Pre-build the replacement line set for a single batch insert (not a loop).
  const itemValues =
    patch.items !== undefined
      ? patch.items.map((it, i) => ({
          id: randomUUID(),
          expenseId,
          name: it.name,
          priceMinor: BigInt(it.priceMinor),
          alcohol: it.alcohol,
          quantity: it.quantity,
          sortOrder: i,
        }))
      : null;
  const claimValues =
    patch.items !== undefined
      ? patch.items.flatMap((it, i) =>
          it.claimedBy.map((memberId) => ({ expenseItemId: itemValues![i].id, memberId })),
        )
      : null;

  const { expenseRow, itemRows } = await db.transaction(async (tx) => {
    const [row] = await tx
      .update(s.expenses)
      .set({ ...set, updatedAt: new Date() })
      .where(and(eq(s.expenses.id, expenseId), eq(s.expenses.tripId, tripId)))
      .returning();

    if (patch.participants !== undefined) {
      await tx.delete(s.expenseParticipants).where(eq(s.expenseParticipants.expenseId, expenseId));
      if (patch.participants.length) {
        await tx
          .insert(s.expenseParticipants)
          .values(patch.participants.map((memberId) => ({ expenseId, memberId })));
      }
    }

    // Full rebuild of the line set (claims come from each item's claimedBy).
    let items: (typeof s.expenseItems.$inferSelect)[] | null = null;
    if (itemValues) {
      await tx.delete(s.expenseItems).where(eq(s.expenseItems.expenseId, expenseId));
      items = itemValues.length ? await tx.insert(s.expenseItems).values(itemValues).returning() : [];
      if (claimValues && claimValues.length) await tx.insert(s.expenseItemClaims).values(claimValues);
    }
    return { expenseRow: row, itemRows: items };
  });

  if (!expenseRow) throw notFound("Expense not found");

  // Reflect the write into the loaded context, then project the DTO — no reload.
  Object.assign(existing, expenseRow);
  if (patch.participants !== undefined) existing.participants = patch.participants;
  if (itemValues) {
    const claimsByItem = new Map<string, string[]>(
      patch.items!.map((it, i) => [itemValues[i].id, it.claimedBy]),
    );
    existing.items = (itemRows ?? []).map((r) => ({ ...r, claimedBy: claimsByItem.get(r.id) ?? [] }));
  }
  const updated = toTripDTO(ctx, null).expenses.find((e) => e.id === expenseId);
  if (!updated) throw notFound("Expense not found");
  return updated;
}

/** Soft delete (sets `deleted_at`). Idempotent 404 once already gone. */
export async function deleteExpense(tripId: string, expenseId: string, meId: string) {
  const ctx = await requireTrip(tripId);
  assertTripMember(ctx, meId);
  if (!ctx.expenses.some((e) => e.id === expenseId)) throw notFound("Expense not found");
  const now = new Date();
  await db
    .update(s.expenses)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(s.expenses.id, expenseId), eq(s.expenses.tripId, tripId)));
}

export async function addItem(tripId: string, expenseId: string, item: ItemInput, meId: string) {
  const ctx = await requireTrip(tripId);
  assertTripMember(ctx, meId);
  const expense = ctx.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");

  const itemId = randomUUID();
  const price = BigInt(item.priceMinor);
  const sortOrder = expense.items.length; // append at the end

  await db.transaction(async (tx) => {
    await tx.insert(s.expenseItems).values({
      id: itemId,
      expenseId,
      name: item.name,
      priceMinor: price,
      alcohol: item.alcohol,
      quantity: item.quantity,
      sortOrder,
    });
    if (item.claimedBy.length) {
      await tx
        .insert(s.expenseItemClaims)
        .values(item.claimedBy.map((memberId) => ({ expenseItemId: itemId, memberId })));
    }
  });

  // Keep items-mode amount_minor = gross subtotal, computed from the loaded
  // context + the new line — no re-SELECT of split mode / prices (W6).
  if (expense.splitMode === "items") {
    const gross = expense.items.reduce((a, it) => a + it.priceMinor, 0n) + price;
    await db
      .update(s.expenses)
      .set({ amountMinor: gross, updatedAt: new Date() })
      .where(eq(s.expenses.id, expenseId));
  }

  return {
    id: itemId,
    name: item.name,
    priceMinor: price,
    alcohol: item.alcohol,
    quantity: item.quantity,
    claimedBy: item.claimedBy,
  };
}

export async function updateItem(
  tripId: string,
  expenseId: string,
  itemId: string,
  patch: UpdateItemPatch,
  meId: string,
) {
  // Load the trip once, authorize, and locate the item — then rebuild the
  // response DTO from the (in-memory patched) item instead of a second load (W4).
  const ctx = await requireTrip(tripId);
  assertTripMember(ctx, meId);
  const expense = ctx.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");
  const item = expense.items.find((it) => it.id === itemId);
  if (!item) throw notFound("Item not found");

  const set: Partial<typeof s.expenseItems.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.priceMinor !== undefined) set.priceMinor = BigInt(patch.priceMinor);
  if (patch.alcohol !== undefined) set.alcohol = patch.alcohol;
  if (patch.quantity !== undefined) set.quantity = patch.quantity;

  if (Object.keys(set).length) {
    await db.update(s.expenseItems).set(set).where(eq(s.expenseItems.id, itemId));
    // Mirror the write into the loaded row (clean scalars from the patch, not
    // `set`, whose insert-typed values may be SQL expressions).
    if (patch.name !== undefined) item.name = patch.name;
    if (patch.priceMinor !== undefined) item.priceMinor = BigInt(patch.priceMinor);
    if (patch.alcohol !== undefined) item.alcohol = patch.alcohol;
    if (patch.quantity !== undefined) item.quantity = patch.quantity;
    if (patch.priceMinor !== undefined && expense.splitMode === "items") {
      const gross = expense.items.reduce((a, it) => a + it.priceMinor, 0n);
      await db
        .update(s.expenses)
        .set({ amountMinor: gross, updatedAt: new Date() })
        .where(eq(s.expenses.id, expenseId));
    }
  }
  return {
    id: item.id,
    name: item.name,
    priceMinor: item.priceMinor,
    alcohol: item.alcohol,
    quantity: item.quantity,
    claimedBy: item.claimedBy,
  };
}

/** Delete a line item; its claims cascade (FK `on delete cascade`). */
export async function deleteItem(tripId: string, expenseId: string, itemId: string, meId: string) {
  const ctx = await requireTrip(tripId);
  assertTripMember(ctx, meId);
  const expense = ctx.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");
  if (!expense.items.some((it) => it.id === itemId)) throw notFound("Item not found");

  await db.delete(s.expenseItems).where(eq(s.expenseItems.id, itemId));
  if (expense.splitMode === "items") {
    const gross = expense.items
      .filter((it) => it.id !== itemId)
      .reduce((a, it) => a + it.priceMinor, 0n);
    await db
      .update(s.expenses)
      .set({ amountMinor: gross, updatedAt: new Date() })
      .where(eq(s.expenses.id, expenseId));
  }
}

/**
 * Idempotent claim toggle. Validates + authorizes with targeted queries in ONE
 * parallel wave (no full trip assembly) then does the single write. Returns void
 * — the client toggles optimistically and never reads a body back per tap.
 */
export async function setClaim(
  tripId: string,
  expenseId: string,
  itemId: string,
  memberId: string,
  on: boolean,
  meId: string,
): Promise<void> {
  const [[trip], [item], [member], mine] = await Promise.all([
    db.select({ ownerId: s.trips.ownerId }).from(s.trips).where(and(eq(s.trips.id, tripId), isNull(s.trips.deletedAt))),
    db
      .select({ id: s.expenseItems.id })
      .from(s.expenseItems)
      .innerJoin(s.expenses, eq(s.expenseItems.expenseId, s.expenses.id))
      .where(
        and(
          eq(s.expenseItems.id, itemId),
          eq(s.expenses.id, expenseId),
          eq(s.expenses.tripId, tripId),
          isNull(s.expenses.deletedAt),
        ),
      ),
    db
      .select({ id: s.tripMembers.id })
      .from(s.tripMembers)
      .where(and(eq(s.tripMembers.id, memberId), eq(s.tripMembers.tripId, tripId))),
    db
      .select({ id: s.tripMembers.id })
      .from(s.tripMembers)
      .where(and(eq(s.tripMembers.tripId, tripId), eq(s.tripMembers.profileId, meId)))
      .limit(1),
  ]);
  if (!trip) throw notFound("Trip not found");
  if (trip.ownerId !== meId && mine.length === 0) throw forbidden("NOT_TRIP_MEMBER");
  if (!item) throw notFound("Item not found");
  if (!member) throw notFound("Member not found");

  if (on) {
    await db
      .insert(s.expenseItemClaims)
      .values({ expenseItemId: itemId, memberId })
      .onConflictDoNothing();
  } else {
    await db
      .delete(s.expenseItemClaims)
      .where(
        and(eq(s.expenseItemClaims.expenseItemId, itemId), eq(s.expenseItemClaims.memberId, memberId)),
      );
  }
}

/**
 * Per-member breakdown for one expense, in the expense's OWN currency.
 * Items mode → full receipt computation (gross/food/discount/service/vat/net).
 * Equal mode → the equal per-head allocation across its participants.
 */
export async function breakdown(tripId: string, expenseId: string, meId?: string) {
  const ctx = await requireTrip(tripId);
  if (meId !== undefined) assertTripMember(ctx, meId);
  const tm = toTripMinor(ctx);
  const em = tm.expenses.find((e) => e.id === expenseId);
  if (!em) throw notFound("Expense not found");

  if (em.splitMode === "items") {
    const rc = receiptComputeMinor(em, expPool(tm, em));
    return { splitMode: "items" as const, currency: em.currency, ...breakdownDTO(rc) };
  }

  const participants = em.participants;
  const parts = allocateEqual(em.amountMinor, participants.length);
  const perHeadMinor = Object.fromEntries(participants.map((id, i) => [id, parts[i]]));
  return {
    splitMode: "equal" as const,
    currency: em.currency,
    amountMinor: em.amountMinor,
    participants,
    perHeadMinor,
  };
}

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db/client";
import * as s from "@/lib/db/schema";
import { notFound } from "@/lib/api/respond";
import { allocateEqual, expPool, receiptComputeMinor } from "@/lib/money";
import { scaleRate } from "@/lib/money/currency";
import { todayFxDay } from "@/lib/fx/day";
import type { CurrencyCode } from "@/lib/types";
import type { CreateExpense, ItemInput, UpdateExpense } from "@/lib/contracts/expenses";
import { breakdownDTO, loadTrip, toTripDTO, toTripMinor } from "./assemble";
import { resolveRateScaled } from "./reference.repo";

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

/** The single-expense DTO (shape from `toTripDTO(...).expenses`). */
export async function getExpense(tripId: string, expenseId: string) {
  const ctx = await requireTrip(tripId);
  const dto = toTripDTO(ctx, null);
  const expense = dto.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");
  return expense;
}

/** The single-item DTO (shape from an expense's `items[]`). */
async function getItem(tripId: string, expenseId: string, itemId: string) {
  const expense = await getExpense(tripId, expenseId);
  const item = expense.items.find((it) => it.id === itemId);
  if (!item) throw notFound("Item not found");
  return item;
}

/**
 * Keep an items-mode expense's `amount_minor` equal to the gross subtotal
 * (Σ item price). No-op for equal-mode expenses (their amount is user-entered).
 * `amount_minor` is informational; the authoritative net is computed by the
 * engine, so a self-healing recompute after item changes is sufficient.
 */
async function syncItemsGross(expenseId: string): Promise<void> {
  const [exp] = await db
    .select({ splitMode: s.expenses.splitMode })
    .from(s.expenses)
    .where(eq(s.expenses.id, expenseId));
  if (!exp || exp.splitMode !== "items") return;
  const rows = await db
    .select({ price: s.expenseItems.priceMinor })
    .from(s.expenseItems)
    .where(eq(s.expenseItems.expenseId, expenseId));
  const gross = rows.reduce((a, r) => a + r.price, 0n);
  await db
    .update(s.expenses)
    .set({ amountMinor: gross, updatedAt: new Date() })
    .where(eq(s.expenses.id, expenseId));
}

export async function createExpense(tripId: string, input: CreateExpense) {
  const ctx = await requireTrip(tripId);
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

  await db.transaction(async (tx) => {
    await tx.insert(s.expenses).values({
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
    });

    if (input.splitMode === "items") {
      const items = itemsInput;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const itemId = randomUUID();
        await tx.insert(s.expenseItems).values({
          id: itemId,
          expenseId,
          name: item.name,
          priceMinor: BigInt(item.priceMinor),
          alcohol: item.alcohol,
          quantity: item.quantity,
          sortOrder: i,
        });
        if (item.claimedBy.length) {
          await tx
            .insert(s.expenseItemClaims)
            .values(item.claimedBy.map((memberId) => ({ expenseItemId: itemId, memberId })));
        }
      }
    } else {
      const participants = input.participants ?? [];
      if (participants.length) {
        await tx
          .insert(s.expenseParticipants)
          .values(participants.map((memberId) => ({ expenseId, memberId })));
      }
    }
  });

  return getExpense(tripId, expenseId);
}

export async function updateExpense(tripId: string, expenseId: string, patch: UpdateExpense) {
  const ctx = await requireTrip(tripId);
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

  await db.transaction(async (tx) => {
    await tx
      .update(s.expenses)
      .set({ ...set, updatedAt: new Date() })
      .where(and(eq(s.expenses.id, expenseId), eq(s.expenses.tripId, tripId)));

    if (patch.participants !== undefined) {
      await tx.delete(s.expenseParticipants).where(eq(s.expenseParticipants.expenseId, expenseId));
      if (patch.participants.length) {
        await tx
          .insert(s.expenseParticipants)
          .values(patch.participants.map((memberId) => ({ expenseId, memberId })));
      }
    }

    // Full rebuild of the line set (claims come from each item's claimedBy).
    if (patch.items !== undefined) {
      await tx.delete(s.expenseItems).where(eq(s.expenseItems.expenseId, expenseId));
      for (let i = 0; i < patch.items.length; i++) {
        const item = patch.items[i];
        const itemId = randomUUID();
        await tx.insert(s.expenseItems).values({
          id: itemId,
          expenseId,
          name: item.name,
          priceMinor: BigInt(item.priceMinor),
          alcohol: item.alcohol,
          quantity: item.quantity,
          sortOrder: i,
        });
        if (item.claimedBy.length) {
          await tx
            .insert(s.expenseItemClaims)
            .values(item.claimedBy.map((memberId) => ({ expenseItemId: itemId, memberId })));
        }
      }
    }
  });

  if (patch.items !== undefined) await syncItemsGross(expenseId);
  return getExpense(tripId, expenseId);
}

/** Soft delete (sets `deleted_at`). Idempotent 404 once already gone. */
export async function deleteExpense(tripId: string, expenseId: string) {
  const ctx = await requireTrip(tripId);
  if (!ctx.expenses.some((e) => e.id === expenseId)) throw notFound("Expense not found");
  const now = new Date();
  await db
    .update(s.expenses)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(s.expenses.id, expenseId), eq(s.expenses.tripId, tripId)));
}

export async function addItem(tripId: string, expenseId: string, item: ItemInput) {
  const ctx = await requireTrip(tripId);
  const expense = ctx.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");

  const itemId = randomUUID();
  const sortOrder = expense.items.length; // append at the end

  await db.transaction(async (tx) => {
    await tx.insert(s.expenseItems).values({
      id: itemId,
      expenseId,
      name: item.name,
      priceMinor: BigInt(item.priceMinor),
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

  await syncItemsGross(expenseId);
  return getItem(tripId, expenseId, itemId);
}

export async function updateItem(
  tripId: string,
  expenseId: string,
  itemId: string,
  patch: UpdateItemPatch,
) {
  await getItem(tripId, expenseId, itemId); // 404s if trip/expense/item missing

  const set: Partial<typeof s.expenseItems.$inferInsert> = {};
  if (patch.name !== undefined) set.name = patch.name;
  if (patch.priceMinor !== undefined) set.priceMinor = BigInt(patch.priceMinor);
  if (patch.alcohol !== undefined) set.alcohol = patch.alcohol;
  if (patch.quantity !== undefined) set.quantity = patch.quantity;

  if (Object.keys(set).length) {
    await db.update(s.expenseItems).set(set).where(eq(s.expenseItems.id, itemId));
    if (patch.priceMinor !== undefined) await syncItemsGross(expenseId);
  }
  return getItem(tripId, expenseId, itemId);
}

/** Delete a line item; its claims cascade (FK `on delete cascade`). */
export async function deleteItem(tripId: string, expenseId: string, itemId: string) {
  await getItem(tripId, expenseId, itemId); // 404s if trip/expense/item missing
  await db.delete(s.expenseItems).where(eq(s.expenseItems.id, itemId));
  await syncItemsGross(expenseId);
}

/** Idempotent claim toggle. `on` → insert (no-op if present); off → delete. */
export async function setClaim(
  tripId: string,
  expenseId: string,
  itemId: string,
  memberId: string,
  on: boolean,
) {
  const ctx = await requireTrip(tripId);
  const expense = ctx.expenses.find((e) => e.id === expenseId);
  if (!expense) throw notFound("Expense not found");
  if (!expense.items.some((it) => it.id === itemId)) throw notFound("Item not found");
  if (!ctx.members.some((m) => m.id === memberId)) throw notFound("Member not found");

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
  return getItem(tripId, expenseId, itemId);
}

/**
 * Per-member breakdown for one expense, in the expense's OWN currency.
 * Items mode → full receipt computation (gross/food/discount/service/vat/net).
 * Equal mode → the equal per-head allocation across its participants.
 */
export async function breakdown(tripId: string, expenseId: string) {
  const ctx = await requireTrip(tripId);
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

import { z } from "zod";
import { currencyCode, minorUnit, receiptAdjustments, splitMode, uuid } from "./common";

export const itemInput = z.object({
  name: z.string().min(1).max(120),
  priceMinor: minorUnit,
  alcohol: z.boolean().default(false),
  quantity: z.number().int().min(1).default(1),
  claimedBy: z.array(uuid).default([]),
  /** Member who self-added this line (eat bills). Ignored by trip expenses. */
  addedBy: uuid.optional(),
});
export type ItemInput = z.infer<typeof itemInput>;

/** FX inputs shared by create/update: date + auto|manual rate. */
export const fxInputs = z.object({
  /** Calendar date the expense occurred, `YYYY-MM-DD` (backdatable). */
  occurredAt: z.string().date().optional(),
  /** auto = rate-of-the-day; manual = user-entered pre-bought rate. */
  fxMode: z.enum(["auto", "manual"]).optional(),
  /** Manual THB per 1 major unit of `currency`, decimal string (e.g. "0.252"). */
  manualRate: z.string().optional(),
});

export const createExpense = z
  .object({
    title: z.string().min(1).max(120),
    icon: z.string().max(16).optional(),
    currency: currencyCode,
    paidByMemberId: uuid,
    splitMode: splitMode.default("equal"),
    amountMinor: minorUnit.optional(),
    participants: z.array(uuid).optional(),
    items: z.array(itemInput).optional(),
  })
  .extend(fxInputs.shape)
  .extend(receiptAdjustments.shape)
  .refine(
    (d) =>
      d.splitMode === "items"
        ? (d.items?.length ?? 0) > 0
        : (d.participants?.length ?? 0) > 0 && d.amountMinor != null,
    { message: "equal mode requires amountMinor + participants; items mode requires items" },
  );
export type CreateExpense = z.infer<typeof createExpense>;

export const updateExpense = z
  .object({
    title: z.string().min(1).max(120).optional(),
    icon: z.string().max(16).optional(),
    currency: currencyCode.optional(),
    paidByMemberId: uuid.optional(),
    splitMode: splitMode.optional(),
    amountMinor: minorUnit.optional(),
    participants: z.array(uuid).optional(),
    /** When present, the items-mode line set is fully rebuilt from this array. */
    items: z.array(itemInput).optional(),
  })
  .extend(fxInputs.shape)
  .extend(receiptAdjustments.shape);
export type UpdateExpense = z.infer<typeof updateExpense>;

export const updateItem = z.object({
  name: z.string().min(1).max(120).optional(),
  priceMinor: minorUnit.optional(),
  alcohol: z.boolean().optional(),
  quantity: z.number().int().min(1).optional(),
});

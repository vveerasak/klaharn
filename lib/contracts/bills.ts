import { z } from "zod";
import { currencyCode, hexColor, memberStatus, minorUnit, receiptAdjustments, uuid } from "./common";
import { itemInput, updateItem } from "./expenses";

export const billMemberInput = z.object({
  name: z.string().min(1).max(80),
  initial: z.string().min(1).max(4),
  color: hexColor,
  status: memberStatus.optional(),
});
export type BillMemberInput = z.infer<typeof billMemberInput>;

export const createBill = z
  .object({
    name: z.string().min(1).max(120),
    icon: z.string().max(16).optional(),
    currency: currencyCode,
    members: z.array(billMemberInput).min(1),
    /** index into `members` for the payer (server maps to the created member id). */
    paidByIndex: z.number().int().min(0).default(0),
    items: z.array(itemInput).min(1),
  })
  .extend(receiptAdjustments.shape);
export type CreateBill = z.infer<typeof createBill>;

export const updateBill = z
  .object({
    name: z.string().min(1).max(120).optional(),
    icon: z.string().max(16).optional(),
    paidByMemberId: uuid.optional(),
  })
  .extend(receiptAdjustments.shape);
export type UpdateBill = z.infer<typeof updateBill>;

export const addBillMember = billMemberInput;
export const updateBillItem = updateItem;
export const addBillItem = itemInput;

import { z } from "zod";
import { currencyCode, hexColor, memberRole, memberStatus } from "./common";

export const createTrip = z.object({
  name: z.string().min(1).max(120),
  meta: z.string().max(200).optional(),
  baseCurrency: currencyCode,
  currencies: z.array(currencyCode).min(1).optional(),
  icon: z.string().max(16).optional(),
  iconBg: hexColor.optional(),
  /** Creator's display name/initial for the owner member (else the DB profile). */
  ownerName: z.string().min(1).max(80).optional(),
  ownerInitial: z.string().min(1).max(4).optional(),
});
export type CreateTrip = z.infer<typeof createTrip>;

export const updateTrip = z.object({
  name: z.string().min(1).max(120).optional(),
  meta: z.string().max(200).optional(),
  baseCurrency: currencyCode.optional(),
  icon: z.string().max(16).optional(),
  iconBg: hexColor.optional(),
});
export type UpdateTrip = z.infer<typeof updateTrip>;

export const addTripCurrency = z.object({ currency: currencyCode });

export const addTripMember = z.object({
  name: z.string().min(1).max(80),
  initial: z.string().min(1).max(4),
  color: hexColor,
  role: memberRole.optional(),
});
export type AddTripMember = z.infer<typeof addTripMember>;

export const updateTripMember = z.object({
  name: z.string().min(1).max(80).optional(),
  initial: z.string().min(1).max(4).optional(),
  color: hexColor.optional(),
  status: memberStatus.optional(),
});

export const createInvite = z.object({
  expiresInHours: z.number().int().min(1).max(24 * 60).optional(),
  maxUses: z.number().int().min(1).optional(),
});

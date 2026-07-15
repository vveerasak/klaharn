import { z } from "zod";
import { currencyCode } from "./common";

export const updateProfile = z.object({
  displayName: z.string().min(1).max(80).optional(),
  fullName: z.string().max(120).optional(),
  countryCode: z.string().length(2).optional(),
  defaultCurrency: currencyCode.optional(),
});
export type UpdateProfile = z.infer<typeof updateProfile>;

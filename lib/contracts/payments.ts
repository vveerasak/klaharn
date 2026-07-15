import { z } from "zod";
import { currencyCode, minorUnit, uuid } from "./common";

/**
 * PHASE 2 (Stripe) — schemas exist so the route stubs typecheck; the flows are
 * not implemented yet (routes return 501). See docs/BACKEND_DESIGN.md §7.
 */
export const openTripFund = z.object({
  currency: currencyCode,
  targetAmountMinor: minorUnit,
  deadlineAt: z.string().datetime().optional(),
});

export const createFundingIntent = z.object({
  tripMemberId: uuid,
  amountMinor: minorUnit,
});

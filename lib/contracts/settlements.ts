import { z } from "zod";
import { currencyCode, minorUnit, uuid } from "./common";

/**
 * Record a repayment (full or partial) from one member to another. Amount is
 * given in whatever currency was actually paid; the server converts it to the
 * trip base currency and snapshots the rate so the recorded value never drifts.
 */
export const recordPayment = z
  .object({
    fromMemberId: uuid,
    toMemberId: uuid,
    currency: currencyCode,
    /** Amount handed over, in `currency` minor units. */
    rawAmountMinor: minorUnit,
    note: z.string().max(200).optional(),
  })
  .refine((d) => d.fromMemberId !== d.toMemberId, {
    message: "fromMemberId and toMemberId must differ",
  });
export type RecordPayment = z.infer<typeof recordPayment>;

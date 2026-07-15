import { failure, readJson, route } from "@/lib/api/respond";
import { createFundingIntent } from "@/lib/contracts/payments";

/**
 * PHASE 2 (Stripe) — create a Stripe PaymentIntent for a member's contribution
 * toward the trip fund. See docs/BACKEND_DESIGN.md §7.
 *
 * POST /api/v1/trips/:tripId/funding/intents
 *
 * Not implemented yet: validates the body against the contract, then returns 501.
 */

export const POST = route(async (req, ctx) => {
  await ctx.params; // { tripId }
  createFundingIntent.parse(await readJson(req));
  return failure("NOT_IMPLEMENTED", "Stripe funding is Phase 2 (see docs/BACKEND_DESIGN.md §7)");
});

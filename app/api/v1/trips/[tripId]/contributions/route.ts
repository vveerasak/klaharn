import { failure, route } from "@/lib/api/respond";

/**
 * PHASE 2 (Stripe) — list confirmed contributions to a trip fund.
 * See docs/BACKEND_DESIGN.md §7.
 *
 * GET /api/v1/trips/:tripId/contributions
 *
 * Not implemented yet: returns 501.
 */

export const GET = route(async (_req, ctx) => {
  await ctx.params; // { tripId }
  return failure("NOT_IMPLEMENTED", "Stripe funding is Phase 2 (see docs/BACKEND_DESIGN.md §7)");
});

import { failure, readJson, route } from "@/lib/api/respond";
import { openTripFund } from "@/lib/contracts/payments";

/**
 * PHASE 2 (Stripe) — trip fund lifecycle. See docs/BACKEND_DESIGN.md §7.
 *
 * GET  /api/v1/trips/:tripId/funding  → the trip's fund (target, balance, deadline).
 * POST /api/v1/trips/:tripId/funding  → open a fund for the trip (owner only).
 *
 * Not implemented yet: both handlers return 501. The POST still validates the
 * body so the request contract is exercised and stays in sync with the schema.
 */

export const GET = route(async (_req, ctx) => {
  await ctx.params; // { tripId }
  return failure("NOT_IMPLEMENTED", "Stripe funding is Phase 2 (see docs/BACKEND_DESIGN.md §7)");
});

export const POST = route(async (req, ctx) => {
  await ctx.params; // { tripId }
  openTripFund.parse(await readJson(req));
  return failure("NOT_IMPLEMENTED", "Stripe funding is Phase 2 (see docs/BACKEND_DESIGN.md §7)");
});

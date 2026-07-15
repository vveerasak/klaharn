import { failure, route } from "@/lib/api/respond";

/**
 * PHASE 2 (Stripe) — Stripe webhook receiver. See docs/BACKEND_DESIGN.md §7.
 *
 * POST /api/v1/webhooks/stripe
 *
 * When implemented, this handler will:
 *   1. Read the raw request body (below) and the "stripe-signature" header.
 *   2. Verify the signature with stripe.webhooks.constructEvent(rawBody, sig,
 *      STRIPE_WEBHOOK_SECRET) — rejecting with 400 on failure. The raw (unparsed)
 *      body is required for signature verification, hence runtime = "nodejs".
 *   3. Enforce idempotency via the stripe_events table (insert event.id; if it
 *      already exists, ack and skip) before mutating payment_intents / payouts /
 *      fund_contributions.
 *
 * Not implemented yet: returns 501.
 */
export const runtime = "nodejs";

export const POST = route(async (req) => {
  // Raw body + signature header are captured here for future signature
  // verification and stripe_events idempotency (see comment above).
  const rawBody = await req.text();
  const stripeSignature = req.headers.get("stripe-signature");
  void rawBody;
  void stripeSignature;

  return failure("NOT_IMPLEMENTED", "Stripe funding is Phase 2 (see docs/BACKEND_DESIGN.md §7)");
});

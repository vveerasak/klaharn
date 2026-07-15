-- Row Level Security — secure-by-default.
--
-- Posture for this pass (auth deferred; see docs/BACKEND_DESIGN.md §8):
--   • RLS is ENABLED on every app table. With no policies, the anon /
--     authenticated roles (the Supabase Data-API path) are denied ALL access.
--   • The klaharn server talks to Postgres as the `postgres` role, which has
--     BYPASSRLS, so the app is unaffected and authorizes at the repository
--     layer via getCurrentUserId().
--   • At Google-OAuth cutover, add the auth.uid()-based policies documented in
--     §8 (is_trip_member / is_trip_owner / is_bill_member / is_bill_owner) —
--     no schema change, and this file stays as the enablement baseline.
--
-- FORCE is intentionally NOT used, so the bypassing `postgres`/service role
-- keeps full access.

ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "currencies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fx_rates" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trips" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trip_currencies" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trip_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expenses" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expense_participants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expense_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "expense_item_claims" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bills" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bill_members" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bill_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bill_item_claims" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "settlements" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "invites" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "trip_funds" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "fund_contributions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_intents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payouts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "stripe_events" ENABLE ROW LEVEL SECURITY;

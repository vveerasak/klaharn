CREATE TYPE "public"."contribution_status" AS ENUM('pending', 'processing', 'succeeded', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."discount_split" AS ENUM('proportional', 'equal');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('percent', 'amount');--> statement-breakpoint
CREATE TYPE "public"."member_role" AS ENUM('owner', 'member');--> statement-breakpoint
CREATE TYPE "public"."member_status" AS ENUM('joined', 'pending');--> statement-breakpoint
CREATE TYPE "public"."payment_intent_status" AS ENUM('requires_payment_method', 'requires_action', 'processing', 'succeeded', 'canceled');--> statement-breakpoint
CREATE TYPE "public"."payout_status" AS ENUM('pending', 'in_transit', 'paid', 'failed', 'reversed');--> statement-breakpoint
CREATE TYPE "public"."settlement_method" AS ENUM('cash', 'stripe');--> statement-breakpoint
CREATE TYPE "public"."split_mode" AS ENUM('equal', 'items');--> statement-breakpoint
CREATE TYPE "public"."stripe_connect_status" AS ENUM('none', 'pending', 'active', 'restricted', 'disabled');--> statement-breakpoint
CREATE TYPE "public"."stripe_event_status" AS ENUM('received', 'processed', 'ignored', 'error');--> statement-breakpoint
CREATE TYPE "public"."trip_fund_status" AS ENUM('open', 'funded', 'closed', 'cancelled');--> statement-breakpoint
CREATE TABLE "currencies" (
	"code" text PRIMARY KEY NOT NULL,
	"exponent" smallint NOT NULL,
	"symbol" text NOT NULL,
	"name" text,
	"stripe_three_decimal" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "currencies_code_len" CHECK (char_length("currencies"."code") = 3),
	CONSTRAINT "currencies_exponent_range" CHECK ("currencies"."exponent" between 0 and 4)
);
--> statement-breakpoint
CREATE TABLE "fx_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"quote_code" text NOT NULL,
	"pivot_code" text DEFAULT 'THB' NOT NULL,
	"rate_scaled" bigint NOT NULL,
	"effective_at" timestamp with time zone DEFAULT now() NOT NULL,
	"source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fx_rates_quote_pivot_at_uk" UNIQUE("quote_code","pivot_code","effective_at"),
	CONSTRAINT "fx_rates_positive" CHECK ("fx_rates"."rate_scaled" > 0)
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"full_name" text,
	"email" text,
	"country_code" text,
	"default_currency_code" text DEFAULT 'THB' NOT NULL,
	"avatar_color" text,
	"stripe_customer_id" text,
	"stripe_connect_account_id" text,
	"stripe_connect_status" "stripe_connect_status" DEFAULT 'none' NOT NULL,
	"connect_account_type" text DEFAULT 'express' NOT NULL,
	"charges_enabled" boolean DEFAULT false NOT NULL,
	"payouts_enabled" boolean DEFAULT false NOT NULL,
	"details_submitted" boolean DEFAULT false NOT NULL,
	"requirements_due" jsonb,
	"default_payout_currency" text,
	"stripe_account_updated_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profiles_email_unique" UNIQUE("email"),
	CONSTRAINT "profiles_stripe_customer_id_unique" UNIQUE("stripe_customer_id"),
	CONSTRAINT "profiles_stripe_connect_account_id_unique" UNIQUE("stripe_connect_account_id"),
	CONSTRAINT "profiles_avatar_hex" CHECK ("profiles"."avatar_color" is null or "profiles"."avatar_color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "trip_currencies" (
	"trip_id" uuid NOT NULL,
	"currency_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_currencies_trip_id_currency_code_pk" PRIMARY KEY("trip_id","currency_code")
);
--> statement-breakpoint
CREATE TABLE "trip_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"profile_id" uuid,
	"name" text NOT NULL,
	"initial" text NOT NULL,
	"color" text NOT NULL,
	"role" "member_role" DEFAULT 'member' NOT NULL,
	"status" "member_status" DEFAULT 'pending' NOT NULL,
	"invite_token" text,
	"joined_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "trip_members_color_hex" CHECK ("trip_members"."color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"meta" text,
	"base_currency_code" text NOT NULL,
	"icon" text,
	"icon_bg" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "trips_iconbg_hex" CHECK ("trips"."icon_bg" is null or "trips"."icon_bg" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "expense_item_claims" (
	"expense_item_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_item_claims_expense_item_id_member_id_pk" PRIMARY KEY("expense_item_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "expense_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"expense_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price_minor" bigint DEFAULT 0 NOT NULL,
	"alcohol" boolean DEFAULT false NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_items_price_nonneg" CHECK ("expense_items"."price_minor" >= 0),
	CONSTRAINT "expense_items_qty_pos" CHECK ("expense_items"."quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "expense_participants" (
	"expense_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "expense_participants_expense_id_member_id_pk" PRIMARY KEY("expense_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "expenses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"title" text NOT NULL,
	"icon" text,
	"amount_minor" bigint DEFAULT 0 NOT NULL,
	"currency_code" text NOT NULL,
	"paid_by_member_id" uuid NOT NULL,
	"split_mode" "split_mode" DEFAULT 'equal' NOT NULL,
	"discount_type" "discount_type" DEFAULT 'percent' NOT NULL,
	"food_discount_pct_bps" integer DEFAULT 0 NOT NULL,
	"food_discount_minor" bigint DEFAULT 0 NOT NULL,
	"discount_split" "discount_split" DEFAULT 'proportional' NOT NULL,
	"service_rate_bps" integer DEFAULT 0 NOT NULL,
	"vat_rate_bps" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "expenses_amount_nonneg" CHECK ("expenses"."amount_minor" >= 0),
	CONSTRAINT "expenses_food_discount_nonneg" CHECK ("expenses"."food_discount_minor" >= 0),
	CONSTRAINT "expenses_pct_bps_range" CHECK ("expenses"."food_discount_pct_bps" between 0 and 10000),
	CONSTRAINT "expenses_service_bps_nonneg" CHECK ("expenses"."service_rate_bps" >= 0),
	CONSTRAINT "expenses_vat_bps_nonneg" CHECK ("expenses"."vat_rate_bps" >= 0)
);
--> statement-breakpoint
CREATE TABLE "bill_item_claims" (
	"bill_item_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bill_item_claims_bill_item_id_member_id_pk" PRIMARY KEY("bill_item_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "bill_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bill_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price_minor" bigint DEFAULT 0 NOT NULL,
	"alcohol" boolean DEFAULT false NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bill_items_price_nonneg" CHECK ("bill_items"."price_minor" >= 0),
	CONSTRAINT "bill_items_qty_pos" CHECK ("bill_items"."quantity" >= 1)
);
--> statement-breakpoint
CREATE TABLE "bill_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bill_id" uuid NOT NULL,
	"profile_id" uuid,
	"name" text NOT NULL,
	"initial" text NOT NULL,
	"color" text NOT NULL,
	"status" "member_status" DEFAULT 'pending' NOT NULL,
	"invite_token" text,
	"joined_at" timestamp with time zone,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bill_members_color_hex" CHECK ("bill_members"."color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"currency_code" text NOT NULL,
	"paid_by_member_id" uuid,
	"discount_type" "discount_type" DEFAULT 'percent' NOT NULL,
	"food_discount_pct_bps" integer DEFAULT 0 NOT NULL,
	"food_discount_minor" bigint DEFAULT 0 NOT NULL,
	"discount_split" "discount_split" DEFAULT 'proportional' NOT NULL,
	"service_rate_bps" integer DEFAULT 0 NOT NULL,
	"vat_rate_bps" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "bills_food_discount_nonneg" CHECK ("bills"."food_discount_minor" >= 0),
	CONSTRAINT "bills_pct_bps_range" CHECK ("bills"."food_discount_pct_bps" between 0 and 10000),
	CONSTRAINT "bills_service_bps_nonneg" CHECK ("bills"."service_rate_bps" >= 0),
	CONSTRAINT "bills_vat_bps_nonneg" CHECK ("bills"."vat_rate_bps" >= 0)
);
--> statement-breakpoint
CREATE TABLE "invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"trip_id" uuid,
	"bill_id" uuid,
	"created_by" uuid NOT NULL,
	"expires_at" timestamp with time zone,
	"max_uses" integer,
	"use_count" integer DEFAULT 0 NOT NULL,
	"revoked" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "invites_token_unique" UNIQUE("token"),
	CONSTRAINT "invites_trip_xor_bill" CHECK (num_nonnulls("invites"."trip_id", "invites"."bill_id") = 1),
	CONSTRAINT "invites_maxuses_pos" CHECK ("invites"."max_uses" is null or "invites"."max_uses" >= 1),
	CONSTRAINT "invites_usecount_nonneg" CHECK ("invites"."use_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"from_member_id" uuid NOT NULL,
	"to_member_id" uuid NOT NULL,
	"amount_minor" bigint DEFAULT 0 NOT NULL,
	"currency_code" text NOT NULL,
	"is_settled" boolean DEFAULT false NOT NULL,
	"settled_at" timestamp with time zone,
	"method" "settlement_method",
	"payout_id" uuid,
	"stripe_payment_intent_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settlements_stripe_payment_intent_id_unique" UNIQUE("stripe_payment_intent_id"),
	CONSTRAINT "settlements_trip_from_to_uk" UNIQUE("trip_id","from_member_id","to_member_id"),
	CONSTRAINT "settlements_distinct" CHECK ("settlements"."from_member_id" <> "settlements"."to_member_id"),
	CONSTRAINT "settlements_settled_flag" CHECK ("settlements"."is_settled" = ("settlements"."settled_at" is not null)),
	CONSTRAINT "settlements_amount_nonneg" CHECK ("settlements"."amount_minor" >= 0)
);
--> statement-breakpoint
CREATE TABLE "fund_contributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"fund_id" uuid NOT NULL,
	"trip_member_id" uuid NOT NULL,
	"payer_profile_id" uuid,
	"expected_amount_minor" bigint DEFAULT 0 NOT NULL,
	"amount_received_minor" bigint DEFAULT 0 NOT NULL,
	"currency_code" text NOT NULL,
	"status" "contribution_status" DEFAULT 'pending' NOT NULL,
	"stripe_payment_intent_id" text,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fund_contributions_stripe_payment_intent_id_unique" UNIQUE("stripe_payment_intent_id"),
	CONSTRAINT "fund_contributions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "payment_intents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"stripe_payment_intent_id" text NOT NULL,
	"contribution_id" uuid,
	"amount_minor" bigint NOT NULL,
	"currency_code" text NOT NULL,
	"status" "payment_intent_status" DEFAULT 'requires_payment_method' NOT NULL,
	"latest_charge_id" text,
	"livemode" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_intents_stripe_payment_intent_id_unique" UNIQUE("stripe_payment_intent_id")
);
--> statement-breakpoint
CREATE TABLE "payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid,
	"fund_id" uuid,
	"payee_profile_id" uuid,
	"destination_account" text,
	"stripe_transfer_id" text,
	"stripe_payout_id" text,
	"amount_minor" bigint NOT NULL,
	"currency_code" text NOT NULL,
	"status" "payout_status" DEFAULT 'pending' NOT NULL,
	"idempotency_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payouts_stripe_transfer_id_unique" UNIQUE("stripe_transfer_id"),
	CONSTRAINT "payouts_stripe_payout_id_unique" UNIQUE("stripe_payout_id"),
	CONSTRAINT "payouts_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "stripe_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"api_version" text,
	"livemode" boolean DEFAULT false NOT NULL,
	"payload" jsonb,
	"status" "stripe_event_status" DEFAULT 'received' NOT NULL,
	"error" text,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "trip_funds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"currency_code" text NOT NULL,
	"target_amount_minor" bigint DEFAULT 0 NOT NULL,
	"collected_amount_minor" bigint DEFAULT 0 NOT NULL,
	"status" "trip_fund_status" DEFAULT 'open' NOT NULL,
	"deadline_at" timestamp with time zone,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "trip_funds_trip_id_unique" UNIQUE("trip_id"),
	CONSTRAINT "trip_funds_target_nonneg" CHECK ("trip_funds"."target_amount_minor" >= 0),
	CONSTRAINT "trip_funds_collected_nonneg" CHECK ("trip_funds"."collected_amount_minor" >= 0)
);
--> statement-breakpoint
ALTER TABLE "fx_rates" ADD CONSTRAINT "fx_rates_quote_code_currencies_code_fk" FOREIGN KEY ("quote_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fx_rates" ADD CONSTRAINT "fx_rates_pivot_code_currencies_code_fk" FOREIGN KEY ("pivot_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_default_currency_code_currencies_code_fk" FOREIGN KEY ("default_currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_default_payout_currency_currencies_code_fk" FOREIGN KEY ("default_payout_currency") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_currencies" ADD CONSTRAINT "trip_currencies_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_currencies" ADD CONSTRAINT "trip_currencies_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_members" ADD CONSTRAINT "trip_members_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_members" ADD CONSTRAINT "trip_members_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_base_currency_code_currencies_code_fk" FOREIGN KEY ("base_currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_item_claims" ADD CONSTRAINT "expense_item_claims_expense_item_id_expense_items_id_fk" FOREIGN KEY ("expense_item_id") REFERENCES "public"."expense_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_item_claims" ADD CONSTRAINT "expense_item_claims_member_id_trip_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_items" ADD CONSTRAINT "expense_items_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_participants" ADD CONSTRAINT "expense_participants_expense_id_expenses_id_fk" FOREIGN KEY ("expense_id") REFERENCES "public"."expenses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expense_participants" ADD CONSTRAINT "expense_participants_member_id_trip_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_paid_by_member_id_trip_members_id_fk" FOREIGN KEY ("paid_by_member_id") REFERENCES "public"."trip_members"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_item_claims" ADD CONSTRAINT "bill_item_claims_bill_item_id_bill_items_id_fk" FOREIGN KEY ("bill_item_id") REFERENCES "public"."bill_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_item_claims" ADD CONSTRAINT "bill_item_claims_member_id_bill_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."bill_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_members" ADD CONSTRAINT "bill_members_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bill_members" ADD CONSTRAINT "bill_members_profile_id_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_owner_id_profiles_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bills" ADD CONSTRAINT "bills_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_bill_id_bills_id_fk" FOREIGN KEY ("bill_id") REFERENCES "public"."bills"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invites" ADD CONSTRAINT "invites_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_from_member_id_trip_members_id_fk" FOREIGN KEY ("from_member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_to_member_id_trip_members_id_fk" FOREIGN KEY ("to_member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fund_contributions" ADD CONSTRAINT "fund_contributions_fund_id_trip_funds_id_fk" FOREIGN KEY ("fund_id") REFERENCES "public"."trip_funds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fund_contributions" ADD CONSTRAINT "fund_contributions_trip_member_id_trip_members_id_fk" FOREIGN KEY ("trip_member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fund_contributions" ADD CONSTRAINT "fund_contributions_payer_profile_id_profiles_id_fk" FOREIGN KEY ("payer_profile_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fund_contributions" ADD CONSTRAINT "fund_contributions_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_contribution_id_fund_contributions_id_fk" FOREIGN KEY ("contribution_id") REFERENCES "public"."fund_contributions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_intents" ADD CONSTRAINT "payment_intents_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_fund_id_trip_funds_id_fk" FOREIGN KEY ("fund_id") REFERENCES "public"."trip_funds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_payee_profile_id_profiles_id_fk" FOREIGN KEY ("payee_profile_id") REFERENCES "public"."profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payouts" ADD CONSTRAINT "payouts_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_funds" ADD CONSTRAINT "trip_funds_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_funds" ADD CONSTRAINT "trip_funds_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_funds" ADD CONSTRAINT "trip_funds_created_by_profiles_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "currencies_active_idx" ON "currencies" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "fx_rates_quote_effective_idx" ON "fx_rates" USING btree ("quote_code","effective_at");--> statement-breakpoint
CREATE INDEX "profiles_country_idx" ON "profiles" USING btree ("country_code");--> statement-breakpoint
CREATE INDEX "trip_currencies_code_idx" ON "trip_currencies" USING btree ("currency_code");--> statement-breakpoint
CREATE UNIQUE INDEX "trip_members_trip_profile_uk" ON "trip_members" USING btree ("trip_id","profile_id") WHERE "trip_members"."profile_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "trip_members_one_owner_uk" ON "trip_members" USING btree ("trip_id") WHERE "trip_members"."role" = 'owner';--> statement-breakpoint
CREATE INDEX "trip_members_trip_idx" ON "trip_members" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "trip_members_profile_idx" ON "trip_members" USING btree ("profile_id");--> statement-breakpoint
CREATE INDEX "trips_owner_idx" ON "trips" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "trips_created_idx" ON "trips" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "trips_deleted_idx" ON "trips" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "expense_items_expense_idx" ON "expense_items" USING btree ("expense_id");--> statement-breakpoint
CREATE INDEX "expenses_trip_created_idx" ON "expenses" USING btree ("trip_id","created_at","id");--> statement-breakpoint
CREATE INDEX "bill_items_bill_idx" ON "bill_items" USING btree ("bill_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bill_members_bill_profile_uk" ON "bill_members" USING btree ("bill_id","profile_id") WHERE "bill_members"."profile_id" is not null;--> statement-breakpoint
CREATE INDEX "bill_members_bill_idx" ON "bill_members" USING btree ("bill_id");--> statement-breakpoint
CREATE INDEX "bills_owner_idx" ON "bills" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "bills_created_idx" ON "bills" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "bills_deleted_idx" ON "bills" USING btree ("deleted_at");--> statement-breakpoint
CREATE INDEX "invites_trip_idx" ON "invites" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "invites_bill_idx" ON "invites" USING btree ("bill_id");--> statement-breakpoint
CREATE INDEX "settlements_trip_idx" ON "settlements" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "fund_contributions_fund_idx" ON "fund_contributions" USING btree ("fund_id");
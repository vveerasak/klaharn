CREATE TABLE "settlement_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"from_member_id" uuid NOT NULL,
	"to_member_id" uuid NOT NULL,
	"amount_minor" bigint NOT NULL,
	"currency_code" text NOT NULL,
	"raw_amount_minor" bigint NOT NULL,
	"fx_rate_scaled" bigint,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settlement_payments_distinct" CHECK ("settlement_payments"."from_member_id" <> "settlement_payments"."to_member_id"),
	CONSTRAINT "settlement_payments_amount_nonneg" CHECK ("settlement_payments"."amount_minor" >= 0),
	CONSTRAINT "settlement_payments_raw_nonneg" CHECK ("settlement_payments"."raw_amount_minor" >= 0),
	CONSTRAINT "settlement_payments_fx_pos" CHECK ("settlement_payments"."fx_rate_scaled" is null or "settlement_payments"."fx_rate_scaled" > 0)
);
--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "occurred_at" date DEFAULT (now() AT TIME ZONE 'Asia/Bangkok')::date NOT NULL;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "fx_rate_scaled" bigint;--> statement-breakpoint
ALTER TABLE "expenses" ADD COLUMN "fx_is_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "bill_items" ADD COLUMN "added_by_member_id" uuid;--> statement-breakpoint
ALTER TABLE "settlement_payments" ADD CONSTRAINT "settlement_payments_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_payments" ADD CONSTRAINT "settlement_payments_from_member_id_trip_members_id_fk" FOREIGN KEY ("from_member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_payments" ADD CONSTRAINT "settlement_payments_to_member_id_trip_members_id_fk" FOREIGN KEY ("to_member_id") REFERENCES "public"."trip_members"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlement_payments" ADD CONSTRAINT "settlement_payments_currency_code_currencies_code_fk" FOREIGN KEY ("currency_code") REFERENCES "public"."currencies"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "settlement_payments_trip_idx" ON "settlement_payments" USING btree ("trip_id");--> statement-breakpoint
CREATE INDEX "settlement_payments_pair_idx" ON "settlement_payments" USING btree ("trip_id","from_member_id","to_member_id");--> statement-breakpoint
ALTER TABLE "bill_items" ADD CONSTRAINT "bill_items_added_by_member_id_bill_members_id_fk" FOREIGN KEY ("added_by_member_id") REFERENCES "public"."bill_members"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "expenses" ADD CONSTRAINT "expenses_fx_rate_pos" CHECK ("expenses"."fx_rate_scaled" is null or "expenses"."fx_rate_scaled" > 0);
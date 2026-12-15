ALTER TYPE "public"."dena_audit_entity_type" ADD VALUE 'ELITE_CLUB_SERVICE';--> statement-breakpoint
ALTER TYPE "public"."dena_audit_entity_type" ADD VALUE 'ELITE_CLUB_SERVICE_REQUEST';--> statement-breakpoint
CREATE TABLE "dena_elite_service_offers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category" text NOT NULL,
	"title" text NOT NULL,
	"description" text NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dena_elite_offer_category_ck" CHECK (category IN ('educational-support','business-support','welfare-support','teaching-support')),
	CONSTRAINT "dena_elite_offer_title_ck" CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
	CONSTRAINT "dena_elite_offer_desc_ck" CHECK (char_length(btrim(description)) BETWEEN 1 AND 800)
);
--> statement-breakpoint
CREATE TABLE "dena_elite_service_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"offer_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"status" text DEFAULT 'submitted' NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" uuid,
	CONSTRAINT "dena_elite_service_request_state_ck" CHECK (
    (status = 'submitted' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (status IN ('reviewed','declined') AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL
       AND reviewed_at >= submitted_at))
);
--> statement-breakpoint
ALTER TABLE "dena_elite_service_offers" ADD CONSTRAINT "dena_elite_service_offers_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_elite_service_requests" ADD CONSTRAINT "dena_elite_service_requests_offer_id_dena_elite_service_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."dena_elite_service_offers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_elite_service_requests" ADD CONSTRAINT "dena_elite_service_requests_application_id_dena_elite_intake_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."dena_elite_intake"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_elite_service_requests" ADD CONSTRAINT "dena_elite_service_requests_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dena_elite_offer_catalogue_idx" ON "dena_elite_service_offers" USING btree ("category","published","id");--> statement-breakpoint
CREATE UNIQUE INDEX "dena_elite_req_member_offer_uidx" ON "dena_elite_service_requests" USING btree ("application_id","offer_id");--> statement-breakpoint
CREATE INDEX "dena_elite_req_queue_idx" ON "dena_elite_service_requests" USING btree ("status","submitted_at","id");
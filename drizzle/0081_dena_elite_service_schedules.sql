ALTER TYPE "public"."dena_audit_entity_type" ADD VALUE 'ELITE_CLUB_SCHEDULE';--> statement-breakpoint
CREATE TABLE "dena_elite_service_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"offer_id" uuid NOT NULL,
	"category" text NOT NULL,
	"revision" integer NOT NULL,
	"action" text NOT NULL,
	"starts_at" timestamp with time zone,
	"recorded_by" uuid NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dena_elite_schedule_category_ck" CHECK (category IN ('educational-support','business-support','welfare-support')),
	CONSTRAINT "dena_elite_schedule_action_ck" CHECK (
    revision >= 1 AND (revision > 1 OR action = 'schedule')
    AND ((action IN ('schedule','reschedule') AND starts_at IS NOT NULL AND starts_at > recorded_at)
      OR (action = 'cancel' AND starts_at IS NULL)))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "dena_elite_offer_id_category_uidx" ON "dena_elite_service_offers" USING btree ("id","category");--> statement-breakpoint
CREATE UNIQUE INDEX "dena_elite_req_id_offer_uidx" ON "dena_elite_service_requests" USING btree ("id","offer_id");--> statement-breakpoint
ALTER TABLE "dena_elite_service_schedules" ADD CONSTRAINT "dena_elite_service_schedules_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_elite_service_schedules" ADD CONSTRAINT "dena_elite_schedule_request_offer_fk" FOREIGN KEY ("request_id","offer_id") REFERENCES "public"."dena_elite_service_requests"("id","offer_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_elite_service_schedules" ADD CONSTRAINT "dena_elite_schedule_offer_category_fk" FOREIGN KEY ("offer_id","category") REFERENCES "public"."dena_elite_service_offers"("id","category") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dena_elite_schedule_request_revision_uidx" ON "dena_elite_service_schedules" USING btree ("request_id","revision");
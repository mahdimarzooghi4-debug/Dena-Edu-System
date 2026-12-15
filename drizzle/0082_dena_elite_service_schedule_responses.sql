CREATE TABLE "dena_elite_service_schedule_responses" (
	"schedule_id" uuid PRIMARY KEY NOT NULL,
	"decision" text NOT NULL,
	"responded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dena_elite_schedule_response_decision_ck" CHECK (decision IN ('accepted','declined'))
);
--> statement-breakpoint
ALTER TABLE "dena_elite_service_schedule_responses" ADD CONSTRAINT "dena_elite_schedule_response_schedule_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."dena_elite_service_schedules"("id") ON DELETE restrict ON UPDATE no action;

CREATE UNIQUE INDEX "dena_service_order_institute_scope_uidx" ON "dena_institute_service_orders" ("id","institute_id");
--> statement-breakpoint
CREATE UNIQUE INDEX "dena_educator_affiliation_scope_uidx" ON "dena_educator_institute_affiliations" ("id","institute_id");
--> statement-breakpoint
CREATE TABLE "dena_counseling_case_assignments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL,
  "institute_id" uuid NOT NULL,
  "affiliation_id" uuid NOT NULL,
  "assigned_by_user_id" uuid NOT NULL,
  "assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ended_by_user_id" uuid,
  "ended_at" timestamp with time zone,
  CONSTRAINT "dena_counseling_case_ended_ck" CHECK (
    (ended_at IS NULL AND ended_by_user_id IS NULL)
    OR (ended_at IS NOT NULL AND ended_by_user_id IS NOT NULL AND ended_at >= assigned_at)
  )
);
--> statement-breakpoint
ALTER TABLE "dena_counseling_case_assignments" ADD CONSTRAINT "dena_counseling_case_order_scope_fk" FOREIGN KEY ("order_id","institute_id") REFERENCES "public"."dena_institute_service_orders"("id","institute_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dena_counseling_case_assignments" ADD CONSTRAINT "dena_counseling_case_affil_scope_fk" FOREIGN KEY ("affiliation_id","institute_id") REFERENCES "public"."dena_educator_institute_affiliations"("id","institute_id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dena_counseling_case_assignments" ADD CONSTRAINT "dena_counseling_case_assignments_assigned_by_user_id_user_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dena_counseling_case_assignments" ADD CONSTRAINT "dena_counseling_case_assignments_ended_by_user_id_user_id_fk" FOREIGN KEY ("ended_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "dena_counseling_case_active_uidx" ON "dena_counseling_case_assignments" ("order_id") WHERE "ended_at" IS NULL;
--> statement-breakpoint
CREATE INDEX "dena_counseling_case_affiliation_idx" ON "dena_counseling_case_assignments" ("affiliation_id","assigned_at","id");

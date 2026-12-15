CREATE TABLE "dena_org_course_report_assignments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"course_id" uuid NOT NULL,
	"assigned_by_user_id" uuid NOT NULL,
	"assigned_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_by_user_id" uuid,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "dena_org_course_report_assignment_revocation_ck" CHECK (
    (revoked_at IS NULL AND revoked_by_user_id IS NULL)
    OR (revoked_at IS NOT NULL AND revoked_by_user_id IS NOT NULL AND revoked_at >= assigned_at)
  )
);
--> statement-breakpoint
ALTER TABLE "dena_org_course_report_assignments" ADD CONSTRAINT "dena_org_course_report_assignments_organization_id_dena_verified_entities_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."dena_verified_entities"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_org_course_report_assignments" ADD CONSTRAINT "dena_org_course_report_assignments_course_id_dena_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."dena_courses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_org_course_report_assignments" ADD CONSTRAINT "dena_org_course_report_assignments_assigned_by_user_id_user_id_fk" FOREIGN KEY ("assigned_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dena_org_course_report_assignments" ADD CONSTRAINT "dena_org_course_report_assignments_revoked_by_user_id_user_id_fk" FOREIGN KEY ("revoked_by_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dena_org_course_report_assignment_active_uidx" ON "dena_org_course_report_assignments" USING btree ("organization_id","course_id") WHERE revoked_at IS NULL;
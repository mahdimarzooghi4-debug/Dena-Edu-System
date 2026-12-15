ALTER TYPE "public"."dena_audit_entity_type" ADD VALUE 'ELITE_CLUB_APPLICATION';
--> statement-breakpoint
ALTER TABLE "dena_elite_intake" ADD COLUMN "decided_at" timestamp with time zone;
--> statement-breakpoint
ALTER TABLE "dena_elite_intake" ADD COLUMN "decided_by" uuid;
--> statement-breakpoint
ALTER TABLE "dena_elite_intake" ADD CONSTRAINT "dena_elite_intake_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "dena_elite_intake" DROP CONSTRAINT "dena_elite_intake_state_ck";
--> statement-breakpoint
ALTER TABLE "dena_elite_intake" ADD CONSTRAINT "dena_elite_intake_state_ck" CHECK ((
      ("status" IN ('submitted', 'reviewed') AND "decided_at" IS NULL AND "decided_by" IS NULL)
      OR ("status" IN ('approved', 'rejected') AND "decided_at" IS NOT NULL AND "decided_by" IS NOT NULL
          AND "decided_by" <> "student_user_id" AND "decided_at" >= "submitted_at"
          AND ("reviewed_at" IS NULL OR "decided_at" >= "reviewed_at"))
    )
    AND (
      ("reviewed_at" IS NULL AND "reviewed_by" IS NULL)
      OR ("reviewed_at" IS NOT NULL AND "reviewed_by" IS NOT NULL
          AND "reviewed_by" <> "student_user_id" AND "reviewed_at" >= "submitted_at")
    )
    AND ("status" <> 'submitted' OR "reviewed_at" IS NULL)
    AND ("status" <> 'reviewed' OR "reviewed_at" IS NOT NULL));

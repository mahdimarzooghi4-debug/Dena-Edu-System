CREATE TABLE "dena_elite_intake" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "student_user_id" uuid NOT NULL CONSTRAINT "dena_elite_intake_student_user_id_user_id_fk" REFERENCES "user" ("id") ON DELETE CASCADE,
  "status" text DEFAULT 'submitted' NOT NULL,
  "submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid CONSTRAINT "dena_elite_intake_reviewed_by_user_id_fk" REFERENCES "user" ("id") ON DELETE RESTRICT,
  CONSTRAINT "dena_elite_intake_state_ck" CHECK (
    (status = 'submitted' AND reviewed_at IS NULL AND reviewed_by IS NULL)
    OR (status = 'reviewed' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL
        AND reviewed_by <> student_user_id AND reviewed_at >= submitted_at)
  )
);
--> statement-breakpoint
CREATE UNIQUE INDEX "dena_elite_intake_student_uidx" ON "dena_elite_intake" ("student_user_id");
--> statement-breakpoint
CREATE INDEX "dena_elite_intake_queue_idx" ON "dena_elite_intake" ("status", "submitted_at", "id");

CREATE TABLE "dena_ai_transcription_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "permission_event_id" uuid NOT NULL,
  "status" text DEFAULT 'queued' NOT NULL,
  "attempt_count" integer DEFAULT 0 NOT NULL,
  "claim_token" uuid,
  "lease_expires_at" timestamp with time zone,
  "draft_text" text,
  "draft_sha256" text,
  "chunk_count" integer,
  "failure_code" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "dena_ai_transcription_attempt_ck" CHECK (attempt_count BETWEEN 0 AND 10000),
  CONSTRAINT "dena_ai_transcription_state_ck" CHECK (
      (status = 'queued' AND attempt_count = 0 AND claim_token IS NULL AND lease_expires_at IS NULL
        AND draft_text IS NULL AND draft_sha256 IS NULL AND chunk_count IS NULL AND failure_code IS NULL)
      OR (status = 'running' AND attempt_count >= 1 AND claim_token IS NOT NULL AND lease_expires_at IS NOT NULL
        AND draft_text IS NULL AND draft_sha256 IS NULL AND chunk_count IS NULL AND failure_code IS NULL)
      OR (status = 'draft_ready' AND attempt_count >= 1 AND claim_token IS NULL AND lease_expires_at IS NULL
        AND draft_text IS NOT NULL AND char_length(draft_text) BETWEEN 1 AND 20000
        AND draft_sha256 IS NOT NULL AND draft_sha256 ~ '^[0-9a-f]{64}$'
        AND chunk_count IS NOT NULL AND chunk_count BETWEEN 1 AND 100 AND failure_code IS NULL)
      OR (status = 'failed' AND attempt_count >= 1 AND claim_token IS NULL AND lease_expires_at IS NULL
        AND draft_text IS NULL AND draft_sha256 IS NULL AND chunk_count IS NULL
        AND failure_code IS NOT NULL AND failure_code IN ('processor_failed', 'invalid_output', 'attempt_limit'))
      OR (status = 'cancelled' AND claim_token IS NULL AND lease_expires_at IS NULL
        AND draft_text IS NULL AND draft_sha256 IS NULL AND chunk_count IS NULL AND failure_code IS NULL)
    )
);
--> statement-breakpoint
ALTER TABLE "dena_ai_transcription_jobs" ADD CONSTRAINT "dena_ai_transcription_job_permission_fk" FOREIGN KEY ("permission_event_id") REFERENCES "public"."dena_ai_content_permission_events"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "dena_ai_transcription_permission_uidx" ON "dena_ai_transcription_jobs" USING btree ("permission_event_id");
--> statement-breakpoint
CREATE INDEX "dena_ai_transcription_queue_idx" ON "dena_ai_transcription_jobs" USING btree ("status","created_at","id");

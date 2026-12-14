ALTER TABLE "dena_assessment_exams" ADD COLUMN "passing_correct_count" integer;
--> statement-breakpoint
ALTER TABLE "dena_assessment_exam_attempts" ADD COLUMN "passing_correct_count" integer;
--> statement-breakpoint
ALTER TABLE "dena_assessment_exams" ADD CONSTRAINT "dena_assessment_exam_passing_threshold_ck" CHECK (passing_correct_count IS NULL OR (exam_type = 'institute_planned' AND passing_correct_count BETWEEN 1 AND 300));
--> statement-breakpoint
ALTER TABLE "dena_assessment_exam_attempts" ADD CONSTRAINT "dena_assessment_exam_attempt_passing_threshold_ck" CHECK (passing_correct_count IS NULL OR passing_correct_count BETWEEN 1 AND question_count);
--> statement-breakpoint
CREATE FUNCTION dena_lock_exam_attempt_passing_threshold() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.passing_correct_count IS DISTINCT FROM OLD.passing_correct_count THEN
    RAISE EXCEPTION 'Exam attempt passing threshold is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER dena_exam_attempt_passing_threshold_immutable
BEFORE UPDATE OF passing_correct_count ON dena_assessment_exam_attempts
FOR EACH ROW EXECUTE FUNCTION dena_lock_exam_attempt_passing_threshold();

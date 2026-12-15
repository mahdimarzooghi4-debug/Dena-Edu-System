ALTER TABLE "dena_organization_students" ADD COLUMN "provisioned_new_principal" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "dena_organization_students" ADD COLUMN "report_purpose_notice_version" text;--> statement-breakpoint
ALTER TABLE "dena_organization_students" ADD CONSTRAINT "dena_org_student_report_notice_ck" CHECK (
    report_purpose_notice_version IS NULL OR
    (provisioned_new_principal AND source = 'manual' AND report_purpose_notice_version = 'organization-grade-disclosure-v1')
  );--> statement-breakpoint
CREATE FUNCTION dena_keep_org_student_report_origin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.provisioned_new_principal IS DISTINCT FROM OLD.provisioned_new_principal
    OR NEW.report_purpose_notice_version IS DISTINCT FROM OLD.report_purpose_notice_version
    OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id THEN
    RAISE EXCEPTION 'organization student origin is immutable';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER dena_keep_org_student_report_origin
BEFORE UPDATE OF provisioned_new_principal, report_purpose_notice_version, organization_id, user_id
ON dena_organization_students FOR EACH ROW EXECUTE FUNCTION dena_keep_org_student_report_origin();

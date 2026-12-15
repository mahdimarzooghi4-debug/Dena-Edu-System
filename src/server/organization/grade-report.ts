import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { memberships, organizationCourseReportAssignments as assignments } from "@/db/schema";
import { organizationGradePilotEnabled } from "./grade-report-pilot";

export async function getOrganizationGradeFixtureReport(actorUserId: string) {
  if (!organizationGradePilotEnabled()) return [];
  return getDb().execute<{
    organization_name: string; course_title: string; exam_title: string;
    first_name: string; last_name: string; earned_points: number; total_points: number;
    before_percent: number | null; after_percent: number | null; delta_points: number | null;
  }>(sql`
    WITH authorized_grades AS (
      SELECT DISTINCT ON (org.id, exam.id, learner.id)
        org.name AS organization_name, c.title AS course_title, exam.title AS exam_title,
        roster.first_name, roster.last_name, score.earned_points, score.total_points,
        round(baseline.earned_points::numeric * 100 / NULLIF(score.total_points, 0), 1) AS before_percent,
        CASE WHEN baseline.earned_points IS NOT NULL
          THEN round(score.earned_points::numeric * 100 / NULLIF(score.total_points, 0), 1)
        END AS after_percent
      FROM ${assignments} assigned
      JOIN dena_verified_entities org ON org.id = assigned.organization_id AND org.role = 'organization'
      JOIN dena_courses c ON c.id = assigned.course_id AND c.publication_status = 'published'
      JOIN dena_organization_students roster ON roster.organization_id = org.id
        AND roster.provisioned_new_principal AND roster.report_purpose_notice_version = 'organization-grade-disclosure-v1'
      JOIN "user" learner ON learner.id = roster.user_id AND learner."phoneNumberVerified" = true
      JOIN dena_student_enrollments enrollment ON enrollment.student_user_id = learner.id
        AND enrollment.course_id = c.id AND enrollment.status = 'active'
      JOIN dena_assessment_exams exam ON exam.course_id = c.id AND exam.exam_type = 'institute_planned'
        AND exam.status = 'published' AND exam.ends_at <= now()
      JOIN dena_assessment_exam_attempts score ON score.exam_id = exam.id AND score.student_user_id = learner.id
        AND score.status = 'submitted' AND score.earned_points BETWEEN 0 AND score.total_points AND score.total_points > 0
      LEFT JOIN dena_assessment_exam_attempts baseline ON baseline.exam_id = score.exam_id
        AND baseline.student_user_id = score.student_user_id AND baseline.attempt_number = 1
        AND score.attempt_number > 1 AND baseline.status = 'submitted'
        AND baseline.submitted_at < score.submitted_at
        AND baseline.question_count = score.question_count AND baseline.total_points = score.total_points
        AND baseline.earned_points BETWEEN 0 AND baseline.total_points
      WHERE assigned.revoked_at IS NULL
        AND EXISTS (SELECT 1 FROM ${memberships} m WHERE m.user_id = ${actorUserId}
          AND m.role = 'organization' AND m.status = 'active' AND m.organization_id = org.id)
        AND EXISTS (SELECT 1 FROM ${memberships} student WHERE student.user_id = learner.id
          AND student.role = 'student' AND student.status = 'active')
      ORDER BY org.id, exam.id, learner.id, score.attempt_number DESC, score.id DESC
    )
    SELECT organization_name, course_title, exam_title, first_name, last_name, earned_points, total_points,
      before_percent::float8 AS before_percent, after_percent::float8 AS after_percent,
      (after_percent - before_percent)::float8 AS delta_points
    FROM authorized_grades ORDER BY organization_name, course_title, exam_title, last_name, first_name LIMIT 100
  `);
}

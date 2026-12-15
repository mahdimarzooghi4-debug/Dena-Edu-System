import { sql } from "drizzle-orm";
import { getDb } from "../../db";
import { memberships } from "../../db/schema";

/** Select only opaque recipient aliases and authorized course-level learning data. */
export async function getBenefactorLearning(userId: string, recipientId?: string) {
  return getDb().execute<{
    recipient_id: string; course_title: string; publication_status: string;
    total_videos: number; completed_videos: number; last_activity: string | null;
  }>(sql`
    SELECT r.id AS recipient_id, c.title AS course_title, c.publication_status,
      count(DISTINCT v.id)::int AS total_videos,
      count(DISTINCT done.id)::int AS completed_videos,
      max(done.completed_at)::text AS last_activity
    FROM dena_benefactor_recipients r
    JOIN dena_benefactor_learning_grants g ON g.recipient_id = r.id AND g.revoked_at IS NULL
    JOIN dena_student_enrollments e ON e.id = g.enrollment_id
      AND e.student_user_id = r.student_user_id AND e.status = 'active'
    JOIN dena_courses c ON c.id = e.course_id
    LEFT JOIN dena_private_media_assets v ON v.course_id = c.id AND v.status = 'ready'
    LEFT JOIN dena_student_video_completions done ON done.asset_id = v.id AND done.student_user_id = r.student_user_id
    WHERE EXISTS (SELECT 1 FROM ${memberships} m
      WHERE m.user_id = ${userId} AND m.benefactor_id = r.benefactor_id
        AND m.role = 'benefactor' AND m.status = 'active')
      ${recipientId ? sql`AND r.id = ${recipientId}` : sql``}
    GROUP BY r.id, c.id ORDER BY r.id, c.title, c.id
  `);
}

/** No learner identity, answer key or private note is selected. */
export async function getBenefactorAssessments(userId: string, recipientId: string) {
  return getDb().execute<{
    title: string; course_title: string; submitted_at: string;
    outcome: "completed" | "needs_review"; correct_count: number; question_count: number;
  }>(sql`
    SELECT a.title, c.title AS course_title, attempt.submitted_at::text,
      attempt.outcome, attempt.correct_count, a.question_count
    FROM dena_benefactor_recipients r
    JOIN dena_benefactor_learning_grants g ON g.recipient_id = r.id AND g.revoked_at IS NULL
    JOIN dena_student_enrollments e ON e.id = g.enrollment_id
      AND e.student_user_id = r.student_user_id AND e.status = 'active'
    JOIN dena_courses c ON c.id = e.course_id
    JOIN dena_student_learning_assessment_attempts attempt
      ON attempt.student_user_id = r.student_user_id AND attempt.course_id = c.id
      AND attempt.status = 'submitted'
    JOIN dena_course_learning_assessments a ON a.id = attempt.assessment_id
      AND a.course_id = c.id AND a.review_status = 'approved'
    WHERE r.id = ${recipientId} AND EXISTS (
      SELECT 1 FROM ${memberships} m WHERE m.user_id = ${userId}
        AND m.benefactor_id = r.benefactor_id AND m.role = 'benefactor' AND m.status = 'active'
    )
    ORDER BY attempt.submitted_at DESC, attempt.id DESC LIMIT 100
  `);
}

export async function getBenefactorVideoActivity(userId: string, recipientId: string) {
  return getDb().execute<{ course_title: string; completed_at: string }>(sql`
    SELECT c.title AS course_title, done.completed_at::text
    FROM dena_benefactor_recipients r
    JOIN dena_benefactor_learning_grants g ON g.recipient_id = r.id AND g.revoked_at IS NULL
    JOIN dena_student_enrollments e ON e.id = g.enrollment_id
      AND e.student_user_id = r.student_user_id AND e.status = 'active'
    JOIN dena_courses c ON c.id = e.course_id
    JOIN dena_private_media_assets v ON v.course_id = c.id AND v.status = 'ready'
    JOIN dena_student_video_completions done ON done.asset_id = v.id AND done.student_user_id = r.student_user_id
    WHERE r.id = ${recipientId} AND EXISTS (
      SELECT 1 FROM ${memberships} m WHERE m.user_id = ${userId}
        AND m.benefactor_id = r.benefactor_id AND m.role = 'benefactor' AND m.status = 'active'
    )
    ORDER BY done.completed_at DESC, done.id DESC LIMIT 100
  `);
}

/**
 * Anonymous before/current evidence only. Authorization is enforced here
 * independently of the page's course lookup. Keys and timestamps stay in SQL.
 */
export async function getBenefactorComparableGrowth(userId: string, recipientId: string) {
  return getDb().execute<{
    title: string; course_title: string; before_percent: number;
    after_percent: number; delta_points: number;
  }>(sql`
    WITH authorized_enrollments AS (
      SELECT DISTINCT e.id, e.course_id, e.student_user_id
      FROM dena_benefactor_recipients r
      JOIN dena_benefactor_learning_grants g ON g.recipient_id = r.id AND g.revoked_at IS NULL
      JOIN dena_student_enrollments e ON e.id = g.enrollment_id
        AND e.student_user_id = r.student_user_id AND e.status = 'active'
      WHERE r.id = ${recipientId} AND EXISTS (
        SELECT 1 FROM ${memberships} m WHERE m.user_id = ${userId}
          AND m.benefactor_id = r.benefactor_id AND m.role = 'benefactor' AND m.status = 'active'
      )
    ), recent AS (
      SELECT e.id AS enrollment_id, a.id AS assessment_id, a.title, c.title AS course_title,
        attempt.id, attempt.attempt_number, attempt.submitted_at, attempt.correct_count,
        a.question_count
      FROM authorized_enrollments e
      JOIN dena_courses c ON c.id = e.course_id AND c.publication_status = 'published'
      JOIN dena_student_learning_assessment_attempts attempt
        ON attempt.student_user_id = e.student_user_id AND attempt.course_id = e.course_id
        AND attempt.status = 'submitted' AND attempt.submitted_at IS NOT NULL
      JOIN dena_course_learning_assessments a ON a.id = attempt.assessment_id AND a.course_id = e.course_id
        AND a.review_status = 'approved'
      WHERE a.question_count > 0 AND attempt.correct_count BETWEEN 0 AND a.question_count
      ORDER BY attempt.submitted_at DESC, attempt.id DESC LIMIT 100
    ), ranked AS (
      SELECT *, row_number() OVER (PARTITION BY enrollment_id, assessment_id
        ORDER BY attempt_number DESC) AS recent_rank
      FROM recent
    ), matched AS (
      SELECT b.title, b.course_title,
        round(b.correct_count::numeric * 100 / b.question_count, 1) AS before_percent,
        round(a.correct_count::numeric * 100 / a.question_count, 1) AS after_percent
      FROM ranked b
      JOIN ranked a ON a.enrollment_id = b.enrollment_id AND a.assessment_id = b.assessment_id
        AND a.recent_rank = 1 AND a.attempt_number > b.attempt_number
        AND a.submitted_at > b.submitted_at AND a.question_count = b.question_count
      JOIN LATERAL (
        SELECT string_agg(q.question_id::text, ',' ORDER BY q.question_id) AS form_key
        FROM dena_student_learning_assessment_attempt_questions q
        WHERE q.attempt_id = b.id AND q.assessment_id = b.assessment_id
        HAVING count(*) = b.question_count
      ) before_form ON true
      JOIN LATERAL (
        SELECT string_agg(q.question_id::text, ',' ORDER BY q.question_id) AS form_key
        FROM dena_student_learning_assessment_attempt_questions q
        WHERE q.attempt_id = a.id AND q.assessment_id = a.assessment_id
        HAVING count(*) = a.question_count
      ) after_form ON after_form.form_key = before_form.form_key
      WHERE b.attempt_number = 1
    )
    SELECT title, course_title, before_percent::float8 AS before_percent,
      after_percent::float8 AS after_percent, (after_percent - before_percent)::float8 AS delta_points
    FROM matched ORDER BY course_title, title, before_percent, after_percent
  `);
}

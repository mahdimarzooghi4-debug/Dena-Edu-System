import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  courseLearningAssessments, courses, studentLearningAssessmentAttempts,
} from "../../db/schema";
import { getStudentProgressOverview } from "./progress-overview";

export type AssessmentGrowthRow = {
  courseId: string;
  courseTitle: string;
  assessmentId: string;
  assessmentTitle: string;
  questionCount: number;
  attemptNumber: number;
  correctCount: number;
  outcome: "completed" | "needs_review";
  submittedAt: Date;
  /** Internal only; never included in the student report. */
  formKey?: string | null;
};

export type AssessmentGrowthPoint = {
  attemptNumber: number;
  submittedAt: string;
  correctCount: number;
  questionCount: number;
  percentage: number;
  outcome: "completed" | "needs_review";
  comparableToPrevious: boolean;
};

export type AssessmentGrowthSeries = {
  courseId: string;
  courseTitle: string;
  assessmentId: string;
  assessmentTitle: string;
  points: AssessmentGrowthPoint[];
  comparison: { before: number; after: number; deltaPoints: number } | null;
};

/** Compare only submitted attempts with a complete matching question set. */
export function buildAssessmentGrowthSeries(
  rows: AssessmentGrowthRow[],
): AssessmentGrowthSeries[] {
  const groups = new Map<string, Omit<AssessmentGrowthSeries, "comparison" | "points"> & {
    points: Array<Omit<AssessmentGrowthPoint, "comparableToPrevious"> & { formKey: string | null }>;
  }>();
  for (const row of rows) {
    if (!Number.isInteger(row.questionCount) || row.questionCount <= 0 ||
        !Number.isInteger(row.correctCount) || row.correctCount < 0 ||
        row.correctCount > row.questionCount ||
        !Number.isInteger(row.attemptNumber) || row.attemptNumber < 1 ||
        Number.isNaN(row.submittedAt.getTime())) continue;

    let series = groups.get(row.assessmentId);
    if (!series) {
      series = {
        courseId: row.courseId,
        courseTitle: row.courseTitle,
        assessmentId: row.assessmentId,
        assessmentTitle: row.assessmentTitle,
        points: [],
      };
      groups.set(row.assessmentId, series);
    }
    if (series.courseId !== row.courseId ||
        series.courseTitle !== row.courseTitle ||
        series.assessmentTitle !== row.assessmentTitle) continue;

    series.points.push({
      attemptNumber: row.attemptNumber,
      submittedAt: row.submittedAt.toISOString(),
      correctCount: row.correctCount,
      questionCount: row.questionCount,
      percentage: Math.round((row.correctCount / row.questionCount) * 1000) / 10,
      outcome: row.outcome,
      formKey: row.formKey || null,
    });
  }

  return [...groups.values()]
    .map((series): AssessmentGrowthSeries => {
      const points = series.points.sort((a, b) => a.attemptNumber - b.attemptNumber);
      function comparable(a: (typeof points)[number], b: (typeof points)[number]) {
        return a.attemptNumber < b.attemptNumber && a.submittedAt < b.submittedAt && a.formKey !== null &&
          a.formKey === b.formKey && a.questionCount === b.questionCount;
      }
      const first = points[0];
      const latest = points[points.length - 1];
      const comparison = first.attemptNumber === 1 && comparable(first, latest) ? {
        before: first.percentage,
        after: latest.percentage,
        deltaPoints: Math.round((latest.percentage - first.percentage) * 10) / 10,
      } : null;
      return {
        ...series,
        points: points.map((point, i) => ({
          attemptNumber: point.attemptNumber, submittedAt: point.submittedAt,
          correctCount: point.correctCount, questionCount: point.questionCount,
          percentage: point.percentage, outcome: point.outcome,
          comparableToPrevious: i > 0 && comparable(points[i - 1], point),
        })),
        comparison,
      };
    })
    .sort((a, b) => a.courseTitle.localeCompare(b.courseTitle, "fa") ||
      a.assessmentTitle.localeCompare(b.assessmentTitle, "fa"));
}

/**
 * Current access is re-used from the student progress summary: only the 20
 * newest currently accessible courses are considered. Attempts are private
 * to the caller and restricted to approved assessments and submitted records.
 */
export async function getStudentAssessmentGrowth(studentUserId: string) {
  const overview = await getStudentProgressOverview(studentUserId);
  if (overview.courses.length === 0) return [];

  const db = getDb();
  const rows = await db.select({
    courseId: courses.id,
    courseTitle: courses.title,
    assessmentId: courseLearningAssessments.id,
    assessmentTitle: courseLearningAssessments.title,
    questionCount: courseLearningAssessments.questionCount,
    attemptNumber: studentLearningAssessmentAttempts.attemptNumber,
    correctCount: studentLearningAssessmentAttempts.correctCount,
    outcome: studentLearningAssessmentAttempts.outcome,
    submittedAt: studentLearningAssessmentAttempts.submittedAt,
    formKey: sql<string | null>`(
      select case when count(*) = ${courseLearningAssessments.questionCount}
        then string_agg(q.question_id::text, ',' order by q.question_id) else null end
      from dena_student_learning_assessment_attempt_questions q
      where q.attempt_id = ${studentLearningAssessmentAttempts.id}
    )`,
  }).from(studentLearningAssessmentAttempts)
    .innerJoin(courseLearningAssessments, and(
      eq(courseLearningAssessments.id,
        studentLearningAssessmentAttempts.assessmentId),
      eq(courseLearningAssessments.courseId,
        studentLearningAssessmentAttempts.courseId),
      eq(courseLearningAssessments.reviewStatus, "approved"),
    ))
    .innerJoin(courses, eq(courses.id, courseLearningAssessments.courseId))
    .where(and(
      inArray(courses.id, overview.courses.map((course) => course.courseId)),
      eq(studentLearningAssessmentAttempts.studentUserId, studentUserId),
      eq(studentLearningAssessmentAttempts.status, "submitted"),
    ))
    .orderBy(desc(studentLearningAssessmentAttempts.submittedAt))
    .limit(100);

  return buildAssessmentGrowthSeries(rows.flatMap((row) =>
    row.correctCount === null || row.outcome === null ||
      row.submittedAt === null ? [] : [{
      ...row,
      correctCount: row.correctCount,
      outcome: row.outcome as "completed" | "needs_review",
      submittedAt: row.submittedAt,
    }]));
}

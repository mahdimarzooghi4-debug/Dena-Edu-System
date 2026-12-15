export type RecordedExamScore = {
  status: "in_progress" | "submitted" | "expired";
  attemptNumber: number;
  submittedAt: Date | null;
  earnedPoints: number | null;
  totalPoints: number | null;
};

/**
 * Caller supplies a single exam's own-student attempts, never different exams.
 * The scheduled exam question set/weights cannot be edited once an attempt exists.
 */
export function summarizeScheduledScoreHistory(rows: RecordedExamScore[]) {
  const points = rows.slice(0, 20).flatMap((row) => {
    const { status, attemptNumber, submittedAt, earnedPoints, totalPoints } = row;
    if (status !== "submitted" || !Number.isInteger(attemptNumber) || attemptNumber < 1 ||
        !submittedAt || !Number.isFinite(submittedAt.getTime()) || earnedPoints === null ||
        totalPoints === null || !Number.isSafeInteger(earnedPoints) ||
        !Number.isSafeInteger(totalPoints) || totalPoints <= 0 ||
        earnedPoints < 0 || earnedPoints > totalPoints) return [];
    return [{
      attemptNumber, submittedAt: submittedAt.toISOString(),
      earnedPoints, totalPoints, percentage: Math.round(earnedPoints / totalPoints * 1000) / 10,
    }];
  }).sort((a, b) => a.attemptNumber - b.attemptNumber);
  if (!points.length) return null;
  const before = points[0];
  const after = points[points.length - 1];
  const comparable = before.attemptNumber === 1 && points.length > 1 &&
    points.every((point, index) => point.totalPoints === before.totalPoints &&
      (index === 0 || (point.attemptNumber > points[index - 1].attemptNumber &&
        point.submittedAt > points[index - 1].submittedAt)));
  return { points, deltaPoints: comparable
    ? Math.round((after.percentage - before.percentage) * 10) / 10 : null };
}

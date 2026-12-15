import { describe, expect, it } from "vitest";
import { summarizeScheduledScoreHistory, type RecordedExamScore } from "./scheduled-score-history";

function attempt(n: number, earnedPoints = n, totalPoints = 4, status: RecordedExamScore["status"] = "submitted"): RecordedExamScore {
  return { attemptNumber: n, earnedPoints, totalPoints, status,
    submittedAt: new Date(Date.UTC(2026, 8, 1, n)) };
}

describe("own scheduled exam score history", () => {
  it("uses only submitted results and summarizes the first and latest of one exam", () => {
    const history = summarizeScheduledScoreHistory([
      attempt(3), attempt(2, 0, 4, "expired"), attempt(1),
    ]);
    expect(history?.points.map((point) => point.attemptNumber)).toEqual([1, 3]);
    expect(history?.deltaPoints).toBe(50);
    expect(summarizeScheduledScoreHistory([attempt(1, 4), attempt(2, 1)])?.deltaPoints).toBe(-75);
    expect(summarizeScheduledScoreHistory([attempt(1, 2), attempt(2, 2)])?.deltaPoints).toBe(0);
  });

  it("does not claim a change without valid comparable evidence", () => {
    expect(summarizeScheduledScoreHistory([attempt(1, 0, 4, "in_progress")])).toBeNull();
    for (const rows of [[attempt(1)], [attempt(1), attempt(2, 3, 5)],
      [attempt(2), attempt(3)], [attempt(1), attempt(2, 5)]]) {
      expect(summarizeScheduledScoreHistory(rows)?.deltaPoints).toBeNull();
    }
  });
});

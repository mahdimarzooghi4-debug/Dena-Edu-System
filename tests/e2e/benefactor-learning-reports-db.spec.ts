import { randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { eq, inArray, sql } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { test, expect } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  courseLearningAssessmentQuestions, courseLearningAssessments, courses, memberships,
  privateMediaAssets, session, studentEnrollments, studentLearningAssessmentAttemptQuestions,
  studentLearningAssessmentAttempts, user, verifiedEntities,
} from "../../src/db/schema";

test("benefactor report pages show only funded enrollments and remove revoked reports", async ({ page, context }) => {
  const db = getDb();
  const [actor, student, otherActor, institute, benefactor, otherBenefactor, course, privateCourse,
    enrollment, otherEnrollment, recipient, foreignRecipient, token,
    assessment, question, video, beforeAttempt, afterAttempt] = Array.from({ length: 18 }, () => randomUUID());
  try {
    await db.insert(user).values([
      { id: actor, name: "Funded fixture benefactor", email: actor + "@example.test" },
      { id: otherActor, name: "Other fixture benefactor", email: otherActor + "@example.test" },
      { id: student, name: "Synthetic Hidden Learner", email: student + "@example.test" },
    ]);
    await db.insert(verifiedEntities).values([
      { id: benefactor, name: "Report fixture", role: "benefactor", evidenceReference: "test", verifiedByUserId: actor },
      { id: otherBenefactor, name: "Other report fixture", role: "benefactor", evidenceReference: "test", verifiedByUserId: actor },
      { id: institute, name: "Institute fixture", role: "institute", evidenceReference: "test", verifiedByUserId: actor },
    ]);
    await db.insert(memberships).values([
      { userId: actor, role: "benefactor", benefactorId: benefactor },
      { userId: otherActor, role: "benefactor", benefactorId: otherBenefactor },
    ]);
    await db.insert(session).values({ userId: actor, token, expiresAt: new Date(Date.now() + 3600000) });
    await db.insert(courses).values([
      { id: course, title: "Funded Course Fixture", ownerType: "institute", responsibleInstituteId: institute, publicationStatus: "published", publishedAt: new Date() },
      { id: privateCourse, title: "Unfunded Course Fixture", ownerType: "institute", responsibleInstituteId: institute },
    ]);
    await db.insert(studentEnrollments).values([
      { id: enrollment, studentUserId: student, courseId: course },
      { id: otherEnrollment, studentUserId: student, courseId: privateCourse },
    ]);
    await db.execute(sql`INSERT INTO dena_benefactor_recipients (id, benefactor_id, student_user_id)
      VALUES (${recipient}, ${benefactor}, ${student}), (${foreignRecipient}, ${otherBenefactor}, ${student})`);
    await db.execute(sql`INSERT INTO dena_benefactor_learning_grants
      (recipient_id, enrollment_id, payment_reference, confirmed_by)
      VALUES (${recipient}, ${enrollment}, 'synthetic-only', ${actor}),
             (${foreignRecipient}, ${otherEnrollment}, 'synthetic-only', ${actor})`);
    const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
    const cookie = signed.split(";")[0];
    await context.addCookies([{ name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://127.0.0.1:3000" }]);

    await page.goto("/benefactor/reports");
    await expectAuthenticatedRtlLayout(page, "benefactor", "both");
    const reportLink = page.getByRole("link", { name: "مشاهدهٔ گزارش", exact: true });
    await expect(reportLink).toHaveCount(3);
    await reportLink.nth(1).click();
    await expect(page.getByRole("cell", { name: "Funded Course Fixture" })).toBeVisible();
    await expect(page.getByText("Unfunded Course Fixture")).toHaveCount(0);
    await expect(page.getByText("Synthetic Hidden Learner")).toHaveCount(0);
    await expect(page.getByRole("table").getByRole("link")).toHaveAttribute("href",
      `/benefactor/students/learning?recipient=${recipient}&tab=courses`);
    await page.getByRole("table").getByRole("link").click();
    await expect(page.getByRole("main").getByRole("heading", { name: "Funded Course Fixture" })).toBeVisible();

    for (const path of ["/benefactor/reports/student", "/benefactor/reports/growth", "/benefactor/growth"]) {
      const response = await page.goto(path);
      expect(response?.headers()["cache-control"]).toContain("no-store");
      await expect(page.getByRole("table").getByRole("link")).toHaveCount(1);
      expect(await page.locator("main").getAttribute("id")).toBe("main-content");
      expect(await page.locator("main").innerHTML()).not.toContain(foreignRecipient);
    }

    const growth = await page.goto(`/benefactor/students/learning?recipient=${recipient}&tab=growth`);
    expect(growth?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByText("هنوز دو نتیجهٔ قابل‌مقایسه در یک ارزیابی تحت حمایت ثبت نشده است.")).toBeVisible();
    await expect(page.getByText("Synthetic Hidden Learner")).toHaveCount(0);
    expect(await page.locator("main").innerHTML()).not.toContain(student);
    await db.insert(privateMediaAssets).values({
      id: video, courseId: course, title: "Synthetic approved course video", objectKey: `${course}/${video}.mp4`,
    });
    await db.insert(courseLearningAssessments).values({
      id: assessment, courseId: course, title: "Synthetic Comparable Assessment",
      instructions: "Synthetic assessment fixture", questionCount: 1, requiredCorrectCount: 1,
      authoredByProviderUserId: actor, reviewStatus: "approved", reviewedByInstituteUserId: actor,
      reviewedAt: new Date(), reviewReason: "Approved strictly for synthetic tests",
    });
    await db.insert(courseLearningAssessmentQuestions).values({
      id: question, assessmentId: assessment, courseId: course, lessonAssetId: video,
      prompt: "Synthetic question fixture?", option0: "correct fixture", option1: "incorrect fixture",
      option2: "incorrect fixture two", option3: "incorrect fixture three", correctOption: 0,
    });
    await db.insert(studentLearningAssessmentAttempts).values([
      { id: beforeAttempt, assessmentId: assessment, courseId: course, studentUserId: student,
        attemptNumber: 1, status: "submitted", correctCount: 0, outcome: "needs_review",
        startedAt: new Date("2026-02-01T10:00:00Z"), submittedAt: new Date("2026-02-01T10:05:00Z") },
      { id: afterAttempt, assessmentId: assessment, courseId: course, studentUserId: student,
        attemptNumber: 2, status: "submitted", correctCount: 1, outcome: "completed",
        startedAt: new Date("2026-02-02T10:00:00Z"), submittedAt: new Date("2026-02-02T10:05:00Z") },
    ]);
    await db.insert(studentLearningAssessmentAttemptQuestions).values([
      { attemptId: beforeAttempt, assessmentId: assessment, courseId: course, questionId: question,
        position: 0, selectedOption: 1, correct: false },
      { attemptId: afterAttempt, assessmentId: assessment, courseId: course, questionId: question,
        position: 0, selectedOption: 0, correct: true },
    ]);
    await page.reload();
    await expect(page.getByText("افزایش · ۱۰۰ واحد درصد")).toBeVisible();
    const growthHtml = await page.locator("main").innerHTML();
    for (const hidden of [student, beforeAttempt, afterAttempt, question, assessment, enrollment, "Synthetic Hidden Learner", "2026-02"]) {
      expect(growthHtml).not.toContain(hidden);
    }
    const foreignGrowth = await page.goto(`/benefactor/students/learning?recipient=${foreignRecipient}&tab=growth`);
    expect(foreignGrowth?.status()).toBe(404);
    await page.goto("/benefactor/growth");

    await db.execute(sql`UPDATE dena_benefactor_learning_grants
      SET revoked_at=now(), revoked_by=${actor} WHERE recipient_id=${recipient}`);
    await page.reload();
    await expect(page.getByText("ثبت‌نام فعالی با حمایت تأییدشده برای نمایش گزارش وجود ندارد.")).toBeVisible();
    await expect(page.getByRole("table")).toHaveCount(0);
    const revokedGrowth = await page.goto(`/benefactor/students/learning?recipient=${recipient}&tab=growth`);
    expect(revokedGrowth?.status()).toBe(404);
  } finally {
    await db.delete(studentLearningAssessmentAttemptQuestions).where(eq(studentLearningAssessmentAttemptQuestions.assessmentId, assessment));
    await db.delete(studentLearningAssessmentAttempts).where(eq(studentLearningAssessmentAttempts.assessmentId, assessment));
    await db.delete(courseLearningAssessmentQuestions).where(eq(courseLearningAssessmentQuestions.id, question));
    await db.delete(courseLearningAssessments).where(eq(courseLearningAssessments.id, assessment));
    await db.delete(privateMediaAssets).where(eq(privateMediaAssets.id, video));
    await db.execute(sql`DELETE FROM dena_benefactor_learning_grants WHERE recipient_id IN (${recipient}, ${foreignRecipient})`);
    await db.execute(sql`DELETE FROM dena_benefactor_recipients WHERE id IN (${recipient}, ${foreignRecipient})`);
    await db.delete(studentEnrollments).where(inArray(studentEnrollments.id, [enrollment, otherEnrollment]));
    await db.delete(courses).where(inArray(courses.id, [course, privateCourse]));
    await db.delete(session).where(eq(session.token, token));
    await db.delete(memberships).where(inArray(memberships.userId, [actor, otherActor]));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, [benefactor, otherBenefactor, institute]));
    await db.delete(user).where(inArray(user.id, [actor, otherActor, student]));
  }
});

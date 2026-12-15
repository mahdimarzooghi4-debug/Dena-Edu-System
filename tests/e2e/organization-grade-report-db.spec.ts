import { randomInt, randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { inArray, sql } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { test, expect } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  assessmentExamAttempts, assessmentExams, assessmentQuestionBanks, auditLogs, courses, memberships,
  organizationCourseReportAssignments as assignments, organizationStudents, session,
  studentEnrollments, user, verifiedEntities,
} from "../../src/db/schema";
import { changeOrganizationCourseReportAssignment } from "../../src/server/organization/course-report-assignments";
import { organizationGradePilotEnabled } from "../../src/server/organization/grade-report-pilot";

function nationalCode() {
  const digits = String(randomInt(100_000_000, 999_999_999));
  const n = [...digits].reduce((sum, digit, index) => sum + Number(digit) * (10 - index), 0) % 11;
  return digits + (n < 2 ? n : 11 - n);
}

test("synthetic organization report compares only valid scores of a newly authored verified learner", async ({ page, context }) => {
  test.setTimeout(60_000);
  expect(organizationGradePilotEnabled()).toBe(true);
  expect(organizationGradePilotEnabled({ ...process.env, DENA_DB_INTEGRATION: "0" })).toBe(false);
  expect(organizationGradePilotEnabled({ ...process.env, DATABASE_URL: "postgresql://dena_app_ci@external.example.test/dena_integration" })).toBe(false);
  const db = getDb();
  const [admin, manager, foreignManager, existingStudent, organization, foreignOrg, institute, course,
    bank, exam, managerToken, foreignToken] = Array.from({ length: 12 }, () => randomUUID());
  const actors = [admin, manager, foreignManager];
  const entities = [organization, foreignOrg, institute];
  const phones = [`+989000${randomInt(100_000, 999_990)}`];
  phones.push(phones[0].slice(0, -6) + (Number(phones[0].slice(-6)) + 1));
  const report = "http://localhost:3000/organization/reports/course";
  const reg = "http://localhost:3000/organization/students/registration/manual";
  const knownUsers: string[] = [...actors, existingStudent];
  async function signIn(token: string) {
    const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
    const cookie = signed.split(";")[0];
    await context.addCookies([{ name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://localhost:3000" }]);
  }
  async function register(firstName: string, phone: string) {
    await page.goto(reg);
    await page.getByLabel("نام", { exact: true }).fill(firstName);
    await page.getByLabel("نام خانوادگی", { exact: true }).fill("Fixture");
    await page.getByLabel("شمارهٔ موبایل").fill(phone);
    await page.getByLabel("کد ملی").fill(nationalCode());
    await page.getByLabel("تاریخ تولد (میلادی)").fill("2010-01-01");
    await page.locator('input[name="guardianConsentConfirmed"]').check();
    await page.locator('input[name="gradeReportPurposeNoticeAcknowledged"]').check();
    await page.getByRole("button", { name: "ثبت دانش‌آموز", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "پروندهٔ سازمانی ثبت شد." })).toBeVisible();
  }
  try {
    await db.insert(user).values([
      ...actors.map((id) => ({ id, name: "Actor fixture", email: id + "@example.test" })),
      { id: existingStudent, name: "Existing Account", email: existingStudent + "@example.test", phoneNumber: phones[1], phoneNumberVerified: true },
    ]);
    await db.insert(verifiedEntities).values([
      { id: organization, role: "organization", name: "Same organization", evidenceReference: "test", verifiedByUserId: admin },
      { id: foreignOrg, role: "organization", name: "Foreign organization", evidenceReference: "test", verifiedByUserId: admin },
      { id: institute, role: "institute", name: "Test institute", evidenceReference: "test", verifiedByUserId: admin },
    ]);
    await db.insert(memberships).values([
      { userId: admin, role: "admin" }, { userId: manager, role: "organization", organizationId: organization },
      { userId: foreignManager, role: "organization", organizationId: foreignOrg },
      { userId: existingStudent, role: "student" },
    ]);
    await db.insert(session).values([
      { userId: manager, token: managerToken, expiresAt: new Date(Date.now() + 3600000) },
      { userId: foreignManager, token: foreignToken, expiresAt: new Date(Date.now() + 3600000) },
    ]);
    await db.insert(courses).values({
      id: course, title: "Test assigned course", ownerType: "institute", publicationStatus: "published",
      publishedAt: new Date(), responsibleInstituteId: institute,
    });
    const assigned = await changeOrganizationCourseReportAssignment(admin, { action: "assign", organizationId: organization, courseId: course });
    expect(assigned).not.toBeNull();
    await changeOrganizationCourseReportAssignment(admin, { action: "assign", organizationId: foreignOrg, courseId: course });
    await signIn(managerToken);
    await page.goto(report);
    await expect(page.getByText("نتیجهٔ آزمایشی واجد شرایطی ثبت نشده است.")).toBeVisible();

    await register("AuthorizedLearner", phones[0]);
    await register("PreexistingLearner", phones[1]);
    const provisioned = await db.execute<{ user_id: string; first_name: string; created: boolean; notice: string | null }>(sql`
      SELECT user_id, first_name, provisioned_new_principal AS created, report_purpose_notice_version AS notice
      FROM dena_organization_students WHERE organization_id = ${organization}
    `);
    const created = provisioned.find((r) => r.first_name === "AuthorizedLearner")!;
    expect(created).toMatchObject({ created: true, notice: "organization-grade-disclosure-v1" });
    expect(provisioned.find((r) => r.first_name === "PreexistingLearner")).toMatchObject({ user_id: existingStudent, created: false, notice: null });
    knownUsers.push(created.user_id);
    await db.execute(sql`UPDATE "user" SET "phoneNumberVerified" = true WHERE id = ${created.user_id}`);
    await db.insert(studentEnrollments).values([created.user_id, existingStudent].map((studentUserId) => ({ studentUserId, courseId: course })));
    await db.insert(assessmentQuestionBanks).values({ id: bank, ownerType: "institute", ownerId: institute });
    const startsAt = new Date(Date.now() - 3_600_000);
    const deadlineAt = new Date(Date.now() - 300_000);
    await db.insert(assessmentExams).values({
      id: exam, examType: "institute_planned", ownerType: "institute", ownerId: institute, bankId: bank,
      courseId: course, title: "Recorded Stage Exam", instructions: "Synthetic only", startsAt,
      endsAt: deadlineAt, durationMinutes: 30, attemptLimit: 3, status: "published", createdByUserId: admin,
    });
    await db.insert(assessmentExamAttempts).values([created.user_id, existingStudent].map((studentUserId) => ({
      studentUserId, examId: exam, attemptNumber: 1, status: "submitted" as const, questionCount: 10,
      correctCount: 4, earnedPoints: 4, totalPoints: 10,
      startedAt: startsAt, deadlineAt, submittedAt: new Date(deadlineAt.getTime() - 30_000),
    })));
    await page.goto(report);
    const table = page.getByRole("table", { name: "نتیجهٔ ثبت‌شدهٔ آزمون‌ها" });
    await expectAuthenticatedRtlLayout(page, "organization/reports/course", "text", [320, 390, 1440]);
    const originalViewport = page.viewportSize();
    await page.setViewportSize({ width: 320, height: 900 });
    const scrollRegion = page.getByRole("region", { name: /نتیجهٔ ثبت‌شدهٔ آزمون‌ها/ });
    await scrollRegion.focus();
    await expect(scrollRegion).toBeFocused();
    expect(await scrollRegion.evaluate((region) => region.scrollWidth > region.clientWidth)).toBe(true);
    await page.keyboard.press("ArrowLeft");
    await expect.poll(() => scrollRegion.evaluate((region) => Math.abs(region.scrollLeft))).toBeGreaterThan(0);
    if (originalViewport) await page.setViewportSize(originalViewport);
    await expect(table.getByRole("cell", { name: "AuthorizedLearner Fixture", exact: true })).toBeVisible();
    await expect(table.getByRole("cell", { name: "۴ از ۱۰", exact: true })).toBeVisible();
    await expect(table.getByText("نتیجهٔ قابل‌مقایسه کافی نیست.")).toBeVisible();
    const [later] = await db.insert(assessmentExamAttempts).values([
      { studentUserId: created.user_id, examId: exam, attemptNumber: 2, status: "submitted",
        questionCount: 10, correctCount: 7, earnedPoints: 7, totalPoints: 10, startedAt: startsAt,
        deadlineAt, submittedAt: new Date(deadlineAt.getTime() - 20_000) },
      { studentUserId: created.user_id, examId: exam, attemptNumber: 3, status: "expired",
        questionCount: 10, correctCount: 10, earnedPoints: 10, totalPoints: 10, startedAt: startsAt,
        deadlineAt, submittedAt: deadlineAt },
    ]).returning({ id: assessmentExamAttempts.id });
    await page.reload();
    await expect(table.getByRole("cell", { name: "۷ از ۱۰", exact: true })).toBeVisible();
    await expect(table.getByText("تلاش اول · ۴۰٪")).toBeVisible();
    await expect(table.getByText("آخرین تلاش · ۷۰٪")).toBeVisible();
    await expect(table.getByText("افزایش · ۳۰ واحد درصد")).toBeVisible();
    await expect(table.getByText("PreexistingLearner")).toHaveCount(0);
    const html = await table.innerHTML();
    for (const hidden of [created.user_id, existingStudent, later.id, phones[0]]) {
      expect(html).not.toContain(hidden);
    }

    await signIn(foreignToken);
    await page.reload();
    await expect(table).toHaveCount(0);
    await signIn(managerToken);
    await changeOrganizationCourseReportAssignment(admin, { action: "revoke", assignmentId: assigned!.id });
    await page.reload();
    await expect(table).toHaveCount(0);
  } finally {
    const extra = await db.select({ id: user.id }).from(user).where(inArray(user.phoneNumber, phones));
    const cleanupUsers = [...new Set([...knownUsers, ...extra.map((row) => row.id)])];
    await db.delete(assessmentExamAttempts).where(inArray(assessmentExamAttempts.examId, [exam]));
    await db.delete(assessmentExams).where(inArray(assessmentExams.id, [exam]));
    await db.delete(assessmentQuestionBanks).where(inArray(assessmentQuestionBanks.id, [bank]));
    await db.delete(studentEnrollments).where(inArray(studentEnrollments.courseId, [course]));
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, actors));
    await db.delete(assignments).where(inArray(assignments.organizationId, [organization, foreignOrg]));
    await db.delete(organizationStudents).where(inArray(organizationStudents.organizationId, [organization, foreignOrg]));
    await db.delete(courses).where(inArray(courses.id, [course]));
    await db.delete(session).where(inArray(session.userId, actors));
    await db.delete(memberships).where(inArray(memberships.userId, cleanupUsers));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, entities));
    await db.delete(user).where(inArray(user.id, cleanupUsers));
  }
});

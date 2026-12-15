import { randomInt, randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { and, eq, inArray } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { getDb } from "../../src/db";
import { getInstituteEnrollmentProfile } from "../../src/server/institute/students";
import { getExamReport } from "../../src/server/assessments/exam-management";
import {
  assessmentExamAttemptAnswers, assessmentExamAttempts, assessmentExams, assessmentQuestionBanks, auditLogs,
  assessmentExamQuestions, assessmentQuestionBankQuestions,
  courseLearningAssessmentQuestions, courseLearningAssessments, courseOwnershipEvents,
  coursePracticeQuestions, courses,
  educatorInstituteAffiliationEvents, educatorInstituteAffiliations,
  independentEducatorProfiles,
  memberships, privateMediaAssets, session, studentEnrollments,
  studentLearningAssessmentAttempts,
  studentLearningAssessmentAttemptQuestions,
  studentLearningAssessmentLessonReviews, supervisionGrants, user,
  verifiedEntities,
} from "../../src/db/schema";

test.describe.configure({ mode: "serial" });

test.describe("student learning assessment lifecycle", () => {
  const db = getDb();
  const users = { admin: randomUUID(), provider: randomUUID(), institute: randomUUID(),
    student: randomUUID(), other: randomUUID(), browserStudent: randomUUID() };
  const tokens = {
    student: randomUUID(), other: randomUUID(), browserStudent: randomUUID(), institute: randomUUID(),
    provider: randomUUID(),
  };
  const providerId = randomUUID();
  const instituteId = randomUUID();
  const courseId = randomUUID();
  const assessmentId = randomUUID();
  const pendingAssessmentId = randomUUID();
  const pendingQuestionId = randomUUID();
  const assetIds = [randomUUID(), randomUUID(), randomUUID()];
  const questions = [randomUUID(), randomUUID(), randomUUID()];
  const denaBankId = "00000000-0000-0000-0000-000000000002";
  const instituteBankId = randomUUID();
  const denaExamId = randomUUID();
  const instituteExamId = randomUUID();
  const uiExamId = randomUUID();
  const resumeStudentPhone = `+989${String(randomInt(1_000_000_000)).padStart(9, "0")}`;
  const denaExamQuestionIds = [randomUUID(), randomUUID()];
  const instituteExamQuestionId = randomUUID();
  const denaOwnerId = "00000000-0000-0000-0000-000000000001";

  async function client(as: keyof typeof tokens): Promise<APIRequestContext> {
    const cookie = await serializeSignedCookie(
      "better-auth.session_token", tokens[as], process.env.BETTER_AUTH_SECRET!,
    );
    return request.newContext({ baseURL: "http://localhost:3000",
      extraHTTPHeaders: { Cookie: cookie.split(";")[0] } });
  }
  const post = (ctx: APIRequestContext, path: string, data: object) =>
    ctx.post(path, { data, headers: { Origin: "http://localhost:3000" } });
  const listPath = `/api/student/courses/${courseId}/assessments`;
  const basePath = `${listPath}/${assessmentId}`;

  test.beforeAll(async () => {
    await db.insert(user).values(Object.entries(users).map(([name, id]) => ({
      id, name, email: `${id}@assessment.example.test`,
      ...(name === "student" ? { phoneNumber: resumeStudentPhone, phoneNumberVerified: true } : {}),
    })));
    await db.insert(verifiedEntities).values([
      { id: providerId, role: "provider", name: "assessment provider",
        evidenceReference: "test/assessment-provider", verifiedByUserId: users.admin },
      { id: instituteId, role: "institute", name: "assessment institute",
        evidenceReference: "test/assessment-institute", verifiedByUserId: users.admin },
    ]);
    await db.insert(memberships).values([
      { userId: users.admin, role: "admin" },
      { userId: users.provider, role: "provider", providerId },
      { userId: users.institute, role: "institute", instituteId },
      { userId: users.student, role: "student" },
      { userId: users.other, role: "student" },
      { userId: users.browserStudent, role: "student" },
    ]);
    const expiresAt = new Date(Date.now() + 3_600_000);
    await db.insert(session).values([
      { userId: users.student, token: tokens.student, expiresAt },
      { userId: users.other, token: tokens.other, expiresAt },
      { userId: users.browserStudent, token: tokens.browserStudent, expiresAt },
      { userId: users.institute, token: tokens.institute, expiresAt },
      { userId: users.provider, token: tokens.provider, expiresAt },
    ]);
    await db.insert(courses).values({
      id: courseId, providerId, responsibleInstituteId: instituteId,
      publicationStatus: "published", title: "دوره ارزیابی یادگیری",
      createdByProviderUserId: users.provider, clientRequestId: randomUUID(),
    });
    await db.insert(supervisionGrants).values({
      courseId, providerId, instituteId, status: "approved",
      requestedByProviderUserId: users.provider,
      approvedByInstituteUserId: users.institute, approvedAt: new Date(),
    });
    await db.insert(assessmentQuestionBanks).values({
      id: instituteBankId, ownerType: "institute", ownerId: instituteId,
    });
    const examStartsAt = new Date(Date.now() - 60_000);
    const examEndsAt = new Date(Date.now() + 3_600_000);
    await db.insert(assessmentExams).values([
      { id: denaExamId, examType: "dena_coordinated",
        ownerType: "dena", ownerId: denaOwnerId, bankId: denaBankId,
        courseId: null, title: "آزمون هماهنگ دنا", instructions: "آزمون آزمایشی",
        startsAt: examStartsAt, endsAt: examEndsAt, durationMinutes: 30,
        attemptLimit: 3, status: "published", createdByUserId: users.admin },
      { id: instituteExamId, examType: "institute_planned",
        ownerType: "institute", ownerId: instituteId, bankId: instituteBankId,
        courseId, title: "آزمون مؤسسه", instructions: "آزمون آزمایشی",
        startsAt: examStartsAt, endsAt: examEndsAt, durationMinutes: 30,
        attemptLimit: 1, passingCorrectCount: 1, status: "published", createdByUserId: users.admin },
      { id: uiExamId, examType: "dena_coordinated",
        ownerType: "dena", ownerId: denaOwnerId, bankId: denaBankId,
        courseId: null, title: "آزمون رابط کاربری",
        instructions: "پاسخ‌ها را از رابط دانش‌آموز ثبت کنید.",
        startsAt: examStartsAt, endsAt: examEndsAt, durationMinutes: 300,
        attemptLimit: 1, status: "published", createdByUserId: users.admin },
    ]);
    await db.insert(assessmentQuestionBankQuestions).values(denaExamQuestionIds.map(
      (id, index) => ({
        id, bankId: denaBankId, ownerType: "dena" as const, ownerId: denaOwnerId,
        courseId: null, lessonAssetId: null,
        prompt: `پرسش آزمون دنا ${index + 1} چیست؟`,
        option0: "پاسخ درست", option1: "گزینه دوم", option2: "گزینه سوم",
        option3: "گزینه چهارم", correctOption: 0, createdByUserId: users.admin,
      }),
    ));
    await db.insert(assessmentExamQuestions).values(denaExamQuestionIds.map(
      (bankQuestionId, position) => ({
        examId: denaExamId, bankId: denaBankId, ownerType: "dena" as const,
        ownerId: denaOwnerId, bankQuestionId, position,
        prompt: `پرسش آزمون دنا ${position + 1} چیست؟`,
        option0: "پاسخ درست", option1: "گزینه دوم", option2: "گزینه سوم",
        option3: "گزینه چهارم", correctOption: 0, points: 1,
      }),
    ));
    await db.insert(assessmentExamQuestions).values(denaExamQuestionIds.map(
      (bankQuestionId, position) => ({
        examId: uiExamId, bankId: denaBankId, ownerType: "dena" as const,
        ownerId: denaOwnerId, bankQuestionId, position,
        prompt: `پرسش آزمون رابط کاربری ${position + 1} چیست؟`,
        option0: "پاسخ درست", option1: "گزینه دوم", option2: "گزینه سوم",
        option3: "گزینه چهارم", correctOption: 0, points: 1,
      }),
    ));
    await db.insert(privateMediaAssets).values(assetIds.map((id, index) => ({
      id, courseId, title: `درس ${index + 1}`, objectKey: `${courseId}/${id}.mp4`,
    })));
    await db.insert(assessmentQuestionBankQuestions).values({
      id: instituteExamQuestionId, bankId: instituteBankId, ownerType: "institute",
      ownerId: instituteId, courseId, lessonAssetId: assetIds[0],
      prompt: "پرسش آزمون مؤسسه چیست؟", option0: "پاسخ درست", option1: "گزینه دوم",
      option2: "گزینه سوم", option3: "گزینه چهارم", correctOption: 0,
      createdByUserId: users.institute,
    });
    await db.insert(assessmentExamQuestions).values({
      examId: instituteExamId, bankId: instituteBankId, ownerType: "institute",
      ownerId: instituteId, bankQuestionId: instituteExamQuestionId, position: 0,
      prompt: "پرسش آزمون مؤسسه چیست؟", option0: "پاسخ درست", option1: "گزینه دوم",
      option2: "گزینه سوم", option3: "گزینه چهارم", correctOption: 0, points: 1,
    });
    await db.insert(studentEnrollments).values({
      studentUserId: users.student, courseId, status: "active",
    });
    await db.insert(studentEnrollments).values({
      studentUserId: users.browserStudent, courseId, status: "active",
    });
    await db.insert(courseLearningAssessments).values({
      id: assessmentId, courseId, title: "ارزیابی فصل",
      instructions: "به پرسش‌ها پاسخ دهید.", questionCount: 2,
      requiredCorrectCount: 2, authoredByProviderUserId: users.provider,
      reviewStatus: "approved", reviewedByInstituteUserId: users.institute,
      reviewedAt: new Date(), reviewReason: "متن و کلیدها بررسی شدند.",
    });
    await db.insert(courseLearningAssessmentQuestions).values(questions.map((id, index) => ({
      id, assessmentId, courseId, lessonAssetId: assetIds[index],
      prompt: `کدام گزینه پاسخ درست پرسش ${index + 1} است؟`,
      option0: "پاسخ درست", option1: "گزینه دوم", option2: "گزینه سوم",
      option3: "گزینه چهارم", correctOption: 0,
    })));
    await db.insert(courseLearningAssessments).values({
      id: pendingAssessmentId, courseId, title: "ارزیابی منتظر بازبینی",
      instructions: "این ارزیابی هنوز در انتظار بازبینی است.", questionCount: 1,
      requiredCorrectCount: 1, authoredByProviderUserId: users.provider,
    });
    await db.insert(courseLearningAssessmentQuestions).values({
      id: pendingQuestionId, assessmentId: pendingAssessmentId, courseId,
      lessonAssetId: assetIds[0], prompt: "پرسش خصوصی ارزیابی در انتظار بازبینی چیست؟",
      option0: "پاسخ یک", option1: "پاسخ دو", option2: "پاسخ سه",
      option3: "پاسخ چهار", correctOption: 0,
    });
    await db.insert(coursePracticeQuestions).values({
      courseId, prompt: "پرسش تمرینی در انتظار بازبینی برای آزمون؟",
      option0: "گزینه یک", option1: "گزینه دو", option2: "گزینه سه",
      option3: "گزینه چهار", correctOption: 0,
      authoredByProviderUserId: users.provider,
    });
  });

  test.afterAll(async () => {
    await db.delete(assessmentExamAttempts).where(inArray(
      assessmentExamAttempts.examId, [denaExamId, instituteExamId, uiExamId],
    ));
    await db.delete(assessmentExams).where(inArray(assessmentExams.id,
      [denaExamId, instituteExamId, uiExamId]));
    await db.delete(assessmentQuestionBankQuestions)
      .where(inArray(assessmentQuestionBankQuestions.id,
        [...denaExamQuestionIds, instituteExamQuestionId]));
    await db.delete(assessmentQuestionBanks)
      .where(eq(assessmentQuestionBanks.id, instituteBankId));
    await db.delete(studentLearningAssessmentLessonReviews)
      .where(eq(studentLearningAssessmentLessonReviews.assessmentId, assessmentId));
    await db.delete(studentLearningAssessmentAttemptQuestions)
      .where(eq(studentLearningAssessmentAttemptQuestions.assessmentId, assessmentId));
    await db.delete(studentLearningAssessmentAttempts)
      .where(eq(studentLearningAssessmentAttempts.assessmentId, assessmentId));
    await db.delete(courseLearningAssessmentQuestions)
      .where(inArray(courseLearningAssessmentQuestions.assessmentId,
        [assessmentId, pendingAssessmentId]));
    await db.delete(courseLearningAssessments)
      .where(inArray(courseLearningAssessments.id, [assessmentId, pendingAssessmentId]));
    await db.delete(coursePracticeQuestions)
      .where(eq(coursePracticeQuestions.courseId, courseId));
    await db.delete(studentEnrollments).where(eq(studentEnrollments.courseId, courseId));
    await db.delete(privateMediaAssets).where(eq(privateMediaAssets.courseId, courseId));
    await db.delete(supervisionGrants).where(eq(supervisionGrants.courseId, courseId));
    await db.delete(courses).where(eq(courses.id, courseId));
    await db.delete(session).where(inArray(session.userId, Object.values(users)));
    await db.delete(memberships).where(inArray(memberships.userId, Object.values(users)));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, [providerId, instituteId]));
    await db.delete(user).where(inArray(user.id, Object.values(users)));
  });

  test("ended exam question analysis counts one consistent submitted attempt and keeps existing report scopes", async ({ page }) => {
    const id = randomUUID(), national = randomUUID(), alien = randomUUID(), alienInstitute = randomUUID();
    const adminToken = randomUUID(), alienToken = randomUUID(), origin = "http://localhost:3000";
    const reference = Date.now();
    const startsAt = new Date(reference - 3_600_000), endsAt = new Date(reference - 60_000);
    const startedAt = new Date(reference - 1_800_000), deadlineAt = new Date(reference - 100_000);
    const submittedAt = new Date(reference - 600_000), expiresAt = new Date(reference + 3_600_000);
    const examPath = "/institute/exams/" + id, nationalPath = "/admin/exams/" + national;
    const caption = "تحلیل پاسخ‌ها به تفکیک سؤال";
    const tableName = "جدول تحلیل سؤال‌ها";
    const analysis = page.getByRole("region", { name: caption });
    const exactTable = page.getByRole("region", { name: tableName });
    const prompt = "پرسش آزمایشی تحلیل مؤسسه چیست؟";
    const fixedOptions = { option0: "کلید ساختگی پنهان", option1: "پاسخ ساختگی نادرست",
      option2: "گزینه ساختگی دیگر", option3: "گزینه ساختگی آخر", correctOption: 0, points: 2, position: 0 };
    async function signIn(token: string) {
      const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
      await page.context().clearCookies();
      await page.context().addCookies([{
        url: origin, name: "better-auth.session_token", value: signed.split(";")[0]!.slice("better-auth.session_token=".length),
        httpOnly: true, secure: false, sameSite: "Lax",
      }]);
    }
    try {
      await db.insert(user).values({ id: alien, name: "Synthetic unrelated institute", email: alien + "@example.test" });
      await db.insert(verifiedEntities).values({ id: alienInstitute, role: "institute", name: "Synthetic outside scope",
        evidenceReference: "test/question-analysis-foreign", verifiedByUserId: users.admin });
      await db.insert(memberships).values({ userId: alien, role: "institute", instituteId: alienInstitute });
      await db.insert(session).values([{ userId: alien, token: alienToken, expiresAt }, { userId: users.admin, token: adminToken, expiresAt }]);
      await db.insert(assessmentExams).values([
        { id, examType: "institute_planned", ownerType: "institute", ownerId: instituteId, bankId: instituteBankId,
          courseId, title: "آزمون بستهٔ مؤسسه", instructions: "نمونهٔ ساختگی برای آزمون", startsAt, endsAt, durationMinutes: 45,
          attemptLimit: 3, status: "published", createdByUserId: users.institute },
        { id: national, examType: "dena_coordinated", ownerType: "dena", ownerId: denaOwnerId, bankId: denaBankId,
          courseId: null, title: "آزمون بستهٔ هماهنگ", instructions: "نمونهٔ ساختگی برای آزمون", startsAt, endsAt, durationMinutes: 45,
          attemptLimit: 3, status: "published", createdByUserId: users.admin },
      ]);
      const snapshots = await db.insert(assessmentExamQuestions).values([
        { examId: id, bankId: instituteBankId, ownerType: "institute", ownerId: instituteId, bankQuestionId: instituteExamQuestionId,
          prompt, ...fixedOptions },
        { examId: national, bankId: denaBankId, ownerType: "dena", ownerId: denaOwnerId, bankQuestionId: denaExamQuestionIds[0],
          prompt: "پرسش آزمایشی تحلیل آزمون هماهنگ؟", ...fixedOptions },
      ]).returning();
      const instituteSnapshot = snapshots.find((item) => item.examId === id)!;
      const nationalSnapshot = snapshots.find((item) => item.examId === national)!;
      await signIn(tokens.institute);
      await page.goto(origin + examPath);
      await expect(analysis.getByText("هنوز تلاش ثبت‌شدهٔ معتبر برای تحلیل وجود ندارد.")).toBeVisible();
      await expect(exactTable).toHaveCount(0);
      await page.goto(origin + "/institute/exams/" + instituteExamId);
      await expect(analysis.getByText("تحلیل سؤال‌ها پس از پایان آزمونِ منتشرشده در دسترس است.")).toBeVisible();
      await expect(exactTable).toHaveCount(0);

      async function seed(examId: string, questionId: string, studentUserId: string, attemptNumber: number,
        selected: number | null | undefined, status: "submitted" | "expired" | "in_progress" = "submitted", correctCount = selected === 0 ? 1 : 0) {
        const [attempt] = await db.insert(assessmentExamAttempts).values({
          examId, studentUserId, attemptNumber, questionCount: 1, startedAt, deadlineAt, status,
          ...(status === "in_progress" ? {} : { submittedAt, correctCount, totalPoints: 2, earnedPoints: correctCount * 2 }),
        }).returning();
        if (selected !== undefined) await db.insert(assessmentExamAttemptAnswers).values({
          attemptId: attempt.id, examId, studentUserId, examQuestionId: questionId,
          selectedOption: selected, answeredAt: selected === null ? null : startedAt,
        });
      }
      const a = instituteSnapshot.id;
      await seed(id, a, users.student, 1, 0);
      await seed(id, a, users.student, 2, 1); // Later valid try must not double count.
      await seed(id, a, users.other, 1, undefined); // Missing row is not a blank response.
      await seed(id, a, users.other, 2, 1);
      await seed(id, a, users.browserStudent, 1, 0, "expired");
      await seed(id, a, users.browserStudent, 2, 0, "submitted", 0); // Stale/inconsistent score.
      await seed(id, a, users.browserStudent, 3, null); // Actual blank.
      await seed(national, nationalSnapshot.id, users.student, 1, 1);
      await seed(national, nationalSnapshot.id, users.other, 1, 0, "in_progress");

      await page.setViewportSize({ width: 320, height: 900 });
      const expected = ["۱", "۱", "۱", "۳"];
      await page.goto(origin + examPath);
      const analyzed = exactTable.getByRole("row").filter({ hasText: prompt });
      await expect(analyzed.getByRole("cell")).toHaveText(expected);
      await expect(exactTable).toHaveAttribute("tabindex", "0");
      await expect(exactTable).not.toContainText(fixedOptions.option0);
      await expect(exactTable).not.toContainText(fixedOptions.option1);
      await expect(exactTable).not.toContainText(users.student);
      await page.getByLabel("وضعیت تلاش").selectOption("expired");
      await page.getByRole("button", { name: "اعمال فیلتر" }).click();
      await expect(page).toHaveURL(/[?&]status=expired/);
      await expect(analyzed.getByRole("cell")).toHaveText(expected);
      const csv = await page.request.get(origin + "/api/institute/exams/" + id + "/report.csv");
      expect(csv.status()).toBe(200);
      expect(await csv.text()).not.toContain(prompt);
      expect((await page.goto(origin + nationalPath))?.status()).toBe(404);

      await signIn(alienToken);
      expect((await page.goto(origin + examPath))?.status()).toBe(404);
      await expect(exactTable).toHaveCount(0);
      await signIn(tokens.student);
      expect((await page.goto(origin + examPath))?.status()).toBe(404);
      await expect(exactTable).toHaveCount(0);
      await signIn(adminToken);
      expect((await page.goto(origin + examPath))?.status()).toBe(404);
      expect((await page.goto(origin + nationalPath))?.status()).toBe(200);
      await expect(exactTable.getByRole("row").filter({ hasText: "پرسش آزمایشی تحلیل آزمون هماهنگ" }).getByRole("cell"))
        .toHaveText(["۰", "۱", "۰", "۱"]);
    } finally {
      await db.delete(assessmentExamAttempts).where(inArray(assessmentExamAttempts.examId, [id, national]));
      await db.delete(assessmentExams).where(inArray(assessmentExams.id, [id, national]));
      await db.delete(session).where(inArray(session.token, [alienToken, adminToken]));
      await db.delete(memberships).where(eq(memberships.userId, alien));
      await db.delete(verifiedEntities).where(eq(verifiedEntities.id, alienInstitute));
      await db.delete(user).where(eq(user.id, alien));
    }
  });

  test("institute exam edit preserves scope and refuses started or cancelled exams", async ({ page }) => {
    const institute = await client("institute");
    const student = await client("student");
    const provider = await client("provider");
    const root = "/api/institute/exams";
    const origin = { Origin: "http://localhost:3000" };
    const input = {
      title: "پیش‌نویس آزمون ویرایش", instructions: "راهنمای آزمون",
      startsAt: new Date(Date.now() + 3_600_000).toISOString(),
      endsAt: new Date(Date.now() + 7_200_000).toISOString(),
      durationMinutes: 30, attemptLimit: 1, courseId,
      questionIds: [instituteExamQuestionId],
    };
    let id: string | undefined;
    try {
      expect((await post(institute, root, { ...input, passingCorrectCount: 2 })).status()).toBe(400);
      const created = await post(institute, root, input);
      expect(created.status()).toBe(201);
      id = (await created.json()).exam.id as string;
      const path = root + "/" + id;
      const changed = { ...input, title: "آزمون ویرایش‌شده", durationMinutes: 45 };
      expect((await institute.put(path, { data: changed, headers: { Origin: "https://attacker.invalid" } })).status()).toBe(403);
      expect((await provider.put(path, { data: changed, headers: origin })).status()).toBe(404);
      expect((await student.put(path, { data: changed, headers: origin })).status()).toBe(404);
      expect((await institute.put(path, { data: { ...changed, questionIds: [denaExamQuestionIds[0]] }, headers: origin })).status()).toBe(422);
      expect((await institute.put(path, { data: changed, headers: origin })).status()).toBe(200);
      const [edited] = await db.select().from(assessmentExams).where(eq(assessmentExams.id, id));
      expect(edited).toMatchObject({ title: changed.title, durationMinutes: 45, status: "draft", passingCorrectCount: null });
      const snapshots = await db.select().from(assessmentExamQuestions).where(eq(assessmentExamQuestions.examId, id));
      expect(snapshots).toHaveLength(1);
      expect(snapshots[0].bankQuestionId).toBe(instituteExamQuestionId);
      const editPath = "/institute/exams/" + id + "/edit";
      expect((await student.get(editPath)).status()).toBe(404);
      expect((await provider.get(editPath)).status()).toBe(404);
      expect((await institute.get("/institute/exams/" + instituteExamId + "/edit")).status()).toBe(404);
      const cookie = await serializeSignedCookie("better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!);
      await page.context().addCookies([{
        name: "better-auth.session_token", value: cookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto("http://localhost:3000/institute/exams/" + id);
      await page.getByRole("link", { name: "ویرایش آزمون", exact: true }).click();
      await expect(page.getByLabel("عنوان آزمون")).toHaveValue(changed.title);
      await expect(page.getByRole("checkbox", { name: /پرسش آزمون مؤسسه چیست/ })).toBeChecked();
      await expect(page.getByRole("button", { name: "ذخیره تغییرات آزمون" })).toBeDisabled();
      await page.getByLabel("عنوان آزمون").fill("ویرایش واقعی از مرورگر");
      const threshold = page.getByLabel("حداقل پاسخ درست (اختیاری)");
      await expect(threshold).toHaveValue("");
      await threshold.fill("1");
      await page.getByRole("checkbox", { name: /تأیید می‌کنم نسخه/ }).check();
      const saved = page.waitForResponse((response) => response.url().endsWith(path) && response.request().method() === "PUT");
      await page.getByRole("button", { name: "ذخیره تغییرات آزمون" }).click();
      expect((await saved).status()).toBe(200);
      await expect(page).toHaveURL("http://localhost:3000/institute/exams/" + id);
      const [browserEdited] = await db.select().from(assessmentExams).where(eq(assessmentExams.id, id));
      expect(browserEdited).toMatchObject({ title: "ویرایش واقعی از مرورگر", status: "draft", startsAt: new Date(input.startsAt), endsAt: new Date(input.endsAt), passingCorrectCount: 1 });
      await expect(page.getByText("حدنصاب: ۱ پاسخ درست")).toBeVisible();
      expect((await institute.patch(path, { data: { status: "published" }, headers: origin })).status()).toBe(200);
      expect((await institute.put(path, { data: { ...changed, startsAt: new Date(Date.now() - 60_000).toISOString() }, headers: origin })).status()).toBe(409);
      expect((await institute.put(path, { data: { ...changed, title: "ویرایش پیش از شروع" }, headers: origin })).status()).toBe(200);
      const [legacyEdit] = await db.select({ threshold: assessmentExams.passingCorrectCount }).from(assessmentExams).where(eq(assessmentExams.id, id));
      expect(legacyEdit.threshold).toBe(1);
      expect((await institute.put(root + "/" + instituteExamId, { data: changed, headers: origin })).status()).toBe(409);
      expect((await institute.put(root + "/" + denaExamId, { data: changed, headers: origin })).status()).toBe(409);
      expect((await institute.patch(path, { data: { status: "cancelled" }, headers: origin })).status()).toBe(200);
      expect((await institute.put(path, { data: changed, headers: origin })).status()).toBe(409);
      expect(await db.select().from(auditLogs).where(and(eq(auditLogs.entityId, id),
        eq(auditLogs.action, "institute.exam.updated")))).toHaveLength(3);
      expect((await institute.get(editPath)).status()).toBe(404);
    } finally {
      if (id) {
        // Remove only audit records created for this synthetic exam fixture
        // before teardown removes the fixture's actor.
        await db.delete(auditLogs).where(and(
          eq(auditLogs.entityId, id),
          eq(auditLogs.actorId, users.institute),
          eq(auditLogs.entityType, "ASSESSMENT_EXAM"),
        ));
        await db.delete(assessmentExams).where(eq(assessmentExams.id, id));
      }
      await institute.dispose(); await student.dispose(); await provider.dispose();
    }
  });

  test("institute exam listing filters and coordinated exam metadata are scoped", async () => {
    const institute = await client("institute");
    const student = await client("student");
    const provider = await client("provider");
    const path = "/institute/exams";
    const nationalPath = path + "/national/" + denaExamId;
    try {
      const listing = await institute.get(path + "?" + new URLSearchParams({ search: "آزمون مؤسسه", status: "published" }));
      expect(listing.status()).toBe(200);
      const html = await listing.text();
      expect(html).toContain(instituteExamId);
      expect(html).toContain(nationalPath);
      const empty = await institute.get(path + "?status=draft");
      expect(empty.status()).toBe(200);
      expect(await empty.text()).not.toContain("/institute/exams/" + instituteExamId);
      expect((await institute.get(path + "?status=invalid")).status()).toBe(404);
      const national = await institute.get(nationalPath);
      expect(national.status()).toBe(200);
      const metadata = await national.text();
      expect(metadata).toContain("۲ سؤال");
      expect(metadata).not.toContain("پاسخ درست");
      expect((await institute.get(path + "/national/" + instituteExamId)).status()).toBe(404);
      expect((await student.get(nationalPath)).status()).toBe(404);
      expect((await provider.get(nationalPath)).status()).toBe(404);
    } finally { await institute.dispose(); await student.dispose(); await provider.dispose(); }
  });

  test("institute deletes only unused own questions and preserves referenced snapshots", async ({ page }) => {
    const institute = await client("institute");
    const provider = await client("provider");
    const student = await client("student");
    const root = "/api/institute/question-bank";
    const origin = { Origin: "http://localhost:3000" };
    let id: string | undefined;
    try {
      const linked = await institute.delete(root + "/" + instituteExamQuestionId, { headers: origin });
      expect(linked.status()).toBe(409);
      expect(await linked.json()).toMatchObject({ error: "question_in_use" });
      expect(await db.select().from(assessmentExamQuestions).where(eq(assessmentExamQuestions.bankQuestionId, instituteExamQuestionId))).toHaveLength(1);
      expect(await db.select().from(assessmentQuestionBankQuestions).where(eq(assessmentQuestionBankQuestions.id, instituteExamQuestionId))).toHaveLength(1);
      const created = await post(institute, root, { courseId, lessonAssetId: assetIds[0],
        prompt: "پرسش آزمایشی بدون وابستگی چیست؟", options: ["یک", "دو", "سه", "چهار"], correctOption: 0 });
      expect(created.status()).toBe(201);
      id = (await created.json()).question.id as string;
      const path = root + "/" + id;
      expect((await institute.delete(path, { headers: { Origin: "https://attacker.invalid" } })).status()).toBe(403);
      expect((await provider.delete(path, { headers: origin })).status()).toBe(404);
      expect((await student.delete(path, { headers: origin })).status()).toBe(404);
      expect((await institute.delete(root + "/" + denaExamQuestionIds[0], { headers: origin })).status()).toBe(404);
      const cookie = await serializeSignedCookie("better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!);
      await page.context().addCookies([{
        name: "better-auth.session_token", value: cookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto("http://localhost:3000/institute/question-bank/" + id + "/edit");
      await page.getByRole("button", { name: "حذف سؤال", exact: true }).click();
      await page.getByRole("button", { name: "انصراف از حذف" }).click();
      expect(await db.select().from(assessmentQuestionBankQuestions).where(eq(assessmentQuestionBankQuestions.id, id))).toHaveLength(1);
      await page.getByRole("button", { name: "حذف سؤال", exact: true }).click();
      const deleted = page.waitForResponse((response) => response.url().endsWith(path) && response.request().method() === "DELETE");
      await page.getByRole("button", { name: "تأیید حذف سؤال" }).click();
      expect((await deleted).status()).toBe(200);
      await expect(page).toHaveURL("http://localhost:3000/institute/question-bank");
      expect(await db.select().from(assessmentQuestionBankQuestions).where(eq(assessmentQuestionBankQuestions.id, id))).toHaveLength(0);
      expect(await db.select().from(auditLogs).where(and(eq(auditLogs.entityId, id),
        eq(auditLogs.action, "institute.assessment.question.deleted")))).toHaveLength(1);
      expect((await institute.delete(path, { headers: origin })).status()).toBe(404);
    } finally {
      if (id) {
        await db.delete(auditLogs).where(and(eq(auditLogs.entityId, id), eq(auditLogs.actorId, users.institute)));
        await db.delete(assessmentQuestionBankQuestions).where(eq(assessmentQuestionBankQuestions.id, id));
      }
      await institute.dispose(); await provider.dispose(); await student.dispose();
    }
  });

  test("institute can reach older filtered questions without using a foreign or mismatched cursor", async ({ page }) => {
    const group = "آزمون پیمایش بانک سؤال";
    const ids = Array.from({ length: 101 }, () => randomUUID()).sort();
    const path = "/institute/question-bank";
    const query = new URLSearchParams({ courseId, lessonId: assetIds[0], search: group });
    const cookie = await serializeSignedCookie("better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!);
    await page.context().addCookies([{
      name: "better-auth.session_token", value: cookie.split(";")[0].split("=").slice(1).join("="),
      url: "http://localhost:3000", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    try {
      await db.insert(assessmentQuestionBankQuestions).values(ids.map((id, index) => ({
        id, bankId: instituteBankId, ownerType: "institute" as const, ownerId: instituteId,
        courseId, lessonAssetId: assetIds[0], prompt: `${group} ${index}`,
        option0: "یک", option1: "دو", option2: "سه", option3: "چهار", correctOption: 0,
        createdAt: new Date("2026-01-02T03:04:05.001Z"), createdByUserId: users.institute,
      })));
      await page.goto("http://localhost:3000" + path + "?" + query);
      await expect(page.getByText(group + " 0", { exact: true })).toHaveCount(0);
      await expect(page.getByRole("link", { name: "ویرایش", exact: true })).toHaveCount(100);
      await page.getByRole("link", { name: "سؤال‌های قدیمی‌تر", exact: true }).click();
      await expect(page.getByRole("cell", { name: group + " 0", exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "ویرایش", exact: true })).toHaveCount(1);
      const pageQuery = new URL(page.url()).searchParams;
      expect(pageQuery.get("before")).toBe(ids[1]);
      for (const [key, value] of query) expect(pageQuery.get(key)).toBe(value);
      await page.getByRole("link", { name: "تازه‌ترین سؤال‌ها" }).click();
      await expect(page.getByRole("link", { name: "ویرایش", exact: true })).toHaveCount(100);
      for (const before of [denaExamQuestionIds[0], instituteExamQuestionId, randomUUID()]) {
        const denied = new URLSearchParams(query);
        denied.set("before", before);
        await page.goto("http://localhost:3000" + path + "?" + denied);
        await expect(page.getByRole("link", { name: "ویرایش", exact: true })).toHaveCount(0);
        await expect(page.getByRole("link", { name: "تازه‌ترین سؤال‌ها" })).toBeVisible();
      }
      const invalid = await page.goto("http://localhost:3000" + path + "?before=invalid");
      expect(invalid?.status()).toBe(404);
    } finally {
      await db.delete(assessmentQuestionBankQuestions).where(inArray(assessmentQuestionBankQuestions.id, ids));
    }
  });

  test("institute question bank filters exact course and lesson with literal search", async () => {
    const institute = await client("institute");
    const student = await client("student");
    const provider = await client("provider");
    const path = "/institute/question-bank";
    const prompt = "پرسش آزمون مؤسسه چیست؟";
    try {
      const own = await institute.get(path + "?" + new URLSearchParams({ courseId, lessonId: assetIds[0], search: prompt }));
      expect(own.status()).toBe(200);
      expect(await own.text()).toContain(prompt);
      const wrongLesson = await institute.get(path + "?" + new URLSearchParams({ courseId, lessonId: assetIds[1] }));
      expect(wrongLesson.status()).toBe(200);
      expect(await wrongLesson.text()).not.toContain(prompt);
      const literal = await institute.get(path + "?" + new URLSearchParams({ search: "%" }));
      expect(literal.status()).toBe(200);
      expect(await literal.text()).not.toContain(prompt);
      expect((await institute.get(path + "?courseId=invalid")).status()).toBe(404);
      expect((await institute.get(path + "?search=a&search=b")).status()).toBe(404);
      expect((await student.get(path)).status()).toBe(404);
      expect((await provider.get(path)).status()).toBe(404);
    } finally { await institute.dispose(); await student.dispose(); await provider.dispose(); }
  });

  test("AI tutor enforces student access, blocks both exam types, and uses its starter corpus", async () => {
    const student = await client("student");
    const otherStudent = await client("other");
    const institute = await client("institute");
    const anonymous = await request.newContext({ baseURL: "http://localhost:3000" });

    const noOrigin = await student.post("/api/student/ai-tutor", {
      data: { courseId, message: "این مفهوم را توضیح بده." },
      headers: { Origin: "https://attacker.example" },
    });
    expect(noOrigin.status()).toBe(403);
    const unauthenticated = await anonymous.post("/api/student/ai-tutor", {
      data: { courseId, message: "این مفهوم را توضیح بده." },
      headers: { Origin: "http://localhost:3000" },
    });
    expect(unauthenticated.status()).toBe(401);
    const wrongRole = await post(institute, "/api/student/ai-tutor", {
      courseId, message: "این مفهوم را توضیح بده.",
    });
    expect(wrongRole.status()).toBe(404);
    const invalidPayload = await post(student, "/api/student/ai-tutor", {
      courseId, message: "", unexpected: true,
    });
    expect(invalidPayload.status()).toBe(400);
    const noCourseEntitlement = await post(otherStudent, "/api/student/ai-tutor", {
      courseId, message: "این مفهوم را توضیح بده.",
    });
    expect(noCourseEntitlement.status()).toBe(404);

    for (const examId of [denaExamId, instituteExamId]) {
      const attemptId = randomUUID();
      const now = new Date();
      await db.insert(assessmentExamAttempts).values({
        id: attemptId, examId, studentUserId: users.student, attemptNumber: 1,
        status: "in_progress", questionCount: 1,
        startedAt: now, deadlineAt: new Date(now.getTime() + 1_800_000),
      });
      const blocked = await post(student, "/api/student/ai-tutor", {
        courseId, message: "این مفهوم را توضیح بده.",
      });
      expect(blocked.status()).toBe(403);
      expect(await blocked.json()).toMatchObject({ code: "ACTIVE_EXAM" });
      expect(blocked.headers()["cache-control"]).toContain("no-store");
      const practiceDuringExam = await student.get(
        "/api/student/ai-tutor/practice?courseId=" + courseId,
      );
      expect(practiceDuringExam.status()).toBe(403);
      await db.delete(assessmentExamAttempts)
        .where(eq(assessmentExamAttempts.id, attemptId));
    }

    const noProfilePractice = await student.get(
      "/api/student/ai-tutor/practice?courseId=" + courseId,
    );
    expect(noProfilePractice.status()).toBe(404);

    const supported = await post(student, "/api/student/ai-tutor", {
      courseId, message: "معادلهٔ یک‌مجهولی را چطور حل کنم؟",
      rememberTopic: true,
    });
    expect(supported.status()).toBe(200);
    expect(await supported.json()).toMatchObject({
      source: { id: "math.linear-equation.v1", corpusVersion: expect.any(String) },
      topicRecorded: true,
    });
    expect(supported.headers()["cache-control"]).toContain("no-store");

    const ownProfile = await student.get("/api/student/ai-tutor/profile");
    expect(ownProfile.status()).toBe(200);
    expect(await ownProfile.json()).toMatchObject({
      topics: [{ topicId: "math.linear-equation.v1", questionCount: 1 }],
    });
    const otherProfile = await otherStudent.get("/api/student/ai-tutor/profile");
    expect(await otherProfile.json()).toMatchObject({ topics: [] });
    const practiceResponse = await student.get(
      "/api/student/ai-tutor/practice?courseId=" + courseId,
    );
    expect(practiceResponse.status()).toBe(200);
    const practiceQuestion = await practiceResponse.json();
    expect(practiceQuestion).toMatchObject({
      questionId: "practice.linear-equation.v1",
      topicTitle: "معادلهٔ یک‌مجهولی",
      options: expect.any(Array),
    });
    expect(practiceQuestion).not.toHaveProperty("correctOption");
    const correctPractice = await post(student, "/api/student/ai-tutor/practice", {
      courseId, questionId: practiceQuestion.questionId, selectedOption: 1,
      rememberResult: true,
    });
    expect(correctPractice.status()).toBe(200);
    expect(await correctPractice.json()).toMatchObject({
      correct: true, explanation: expect.stringContaining("x = ۴"), resultRecorded: true,
    });
    const wrongPractice = await post(student, "/api/student/ai-tutor/practice", {
      courseId, questionId: practiceQuestion.questionId, selectedOption: 0,
      rememberResult: true,
    });
    expect(await wrongPractice.json()).toMatchObject({ correct: false, resultRecorded: true });
    const profileWithResults = await (await student.get("/api/student/ai-tutor/profile")).json();
    expect(profileWithResults).toMatchObject({ topics: [{
      topicId: "math.linear-equation.v1", practiceAttemptCount: 2, practiceCorrectCount: 1,
      practiceNeedsGuidance: true,
    }] });
    const nextPractice = await (await student.get(
      "/api/student/ai-tutor/practice?courseId=" + courseId,
    )).json();
    expect(nextPractice.guidedHint).toEqual(expect.any(String));
    const unrecordedPractice = await post(student, "/api/student/ai-tutor/practice", {
      courseId, questionId: practiceQuestion.questionId, selectedOption: 1,
      rememberResult: false,
    });
    expect(await unrecordedPractice.json()).toMatchObject({ correct: true, resultRecorded: false });
    const profileWithoutThirdResult = await (await student.get("/api/student/ai-tutor/profile")).json();
    expect(profileWithoutThirdResult).toMatchObject({ topics: [{
      topicId: "math.linear-equation.v1", practiceAttemptCount: 2, practiceCorrectCount: 1,
      practiceNeedsGuidance: true,
    }] });
    const savedCorrectPractice = await post(student, "/api/student/ai-tutor/practice", {
      courseId, questionId: practiceQuestion.questionId, selectedOption: 1,
      rememberResult: true,
    });
    expect(await savedCorrectPractice.json()).toMatchObject({
      correct: true, resultRecorded: true,
    });
    const recoveredPractice = await (await student.get(
      "/api/student/ai-tutor/practice?courseId=" + courseId,
    )).json();
    expect(recoveredPractice.guidedHint).toBeNull();
    const recoveredProfile = await (await student.get("/api/student/ai-tutor/profile")).json();
    expect(recoveredProfile).toMatchObject({ topics: [{
      topicId: "math.linear-equation.v1", practiceAttemptCount: 3, practiceCorrectCount: 2,
      practiceNeedsGuidance: false,
    }] });
    const cleared = await student.delete("/api/student/ai-tutor/profile", {
      headers: { Origin: "http://localhost:3000" },
    });
    expect(cleared.status()).toBe(200);
    expect(await cleared.json()).toMatchObject({ deleted: 1 });
    const stalePractice = await post(student, "/api/student/ai-tutor/practice", {
      courseId, questionId: practiceQuestion.questionId, selectedOption: 1,
    });
    expect(stalePractice.status()).toBe(404);
    expect(await (await student.get("/api/student/ai-tutor/profile")).json())
      .toMatchObject({ topics: [] });
    const noConsent = await post(student, "/api/student/ai-tutor", {
      courseId, message: "جمع کسرها را توضیح بده.",
    });
    expect(await noConsent.json()).toMatchObject({ topicRecorded: false });
    expect(await (await student.get("/api/student/ai-tutor/profile")).json())
      .toMatchObject({ topics: [] });
    const crossOriginDelete = await student.delete("/api/student/ai-tutor/profile", {
      headers: { Origin: "https://attacker.example" },
    });
    expect(crossOriginDelete.status()).toBe(403);

    const unsupported = await post(student, "/api/student/ai-tutor", {
      courseId, message: "نظریه نسبیت را توضیح بده.",
    });
    expect(unsupported.status()).toBe(422);
    expect(await unsupported.json()).toMatchObject({
      code: "STARTER_CONTENT_NOT_FOUND",
    });
    expect(unsupported.headers()["cache-control"]).toContain("no-store");
    await anonymous.dispose();
    await otherStudent.dispose();
    await institute.dispose();
    await student.dispose();
  });

  test("student home follows the Figma dashboard hierarchy and surfaces published exams", async () => {
    const student = await client("student");
    const home = await student.get("/student");
    expect(home.status()).toBe(200);
    const html = await home.text();
    expect(html).toContain("سلام،");
    expect(html).toContain("معلم هوشمند");
    expect(html).toContain("دوره‌های من");
    expect(html).toContain("تمرین‌ها و آزمون‌ها");
    expect(html).toContain("آزمون هماهنگ دنا");
    expect(html).toContain("آزمون مؤسسه");
    expect(html).toContain("مسیر رشد من");
    expect(html).toContain("باشگاه نخبگان");
    expect(html).toContain("/student/assessments");
    await student.dispose();
  });

  test("student home remains usable at a narrow mobile viewport", async ({ page }) => {
    const cookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
    );
    const pair = cookie.split(";")[0];
    const separator = pair.indexOf("=");
    await page.context().addCookies([{
      name: pair.slice(0, separator), value: pair.slice(separator + 1),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    await page.setViewportSize({ width: 1440, height: 1517 });
    await page.goto("http://localhost:3000/student");
    await expectAuthenticatedRtlLayout(page, "student", "both");
    await expect(page.getByRole("heading", { name: "معلم هوشمند" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "دوره‌های من" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "تمرین‌ها و آزمون‌ها" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "مسیر رشد من" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "باشگاه نخبگان" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "نمای کلی یادگیری" })).toBeVisible();
    const sidebar = page.locator("aside").filter({ has: page.getByRole("navigation", { name: "منوی دانش‌آموز" }) });
    const desktopLogo = sidebar.getByRole("img", { name: "دنا", exact: true });
    const sidebarBox = await sidebar.boundingBox();
    const desktopLogoBox = await desktopLogo.boundingBox();
    expect(sidebarBox).not.toBeNull();
    expect(desktopLogoBox).not.toBeNull();
    expect(Math.abs(desktopLogoBox!.x + desktopLogoBox!.width / 2 - sidebarBox!.x - sidebarBox!.width / 2)).toBeLessThanOrEqual(1);
    await page.screenshot({
      path: test.info().outputPath("student-home-desktop.png"),
      fullPage: false, animations: "disabled",
    });
    await page.setViewportSize({ width: 390, height: 844 });
    const header = page.locator("header");
    const mobileLogo = header.getByRole("img", { name: "دنا", exact: true });
    await expect(mobileLogo).toHaveCSS("width", "88px");
    const mobileNav = page.getByRole("navigation", { name: "منوی پایین دانش‌آموز" });
    await expect(mobileNav).toBeVisible();
    const navLinks = mobileNav.getByRole("link");
    await expect(navLinks).toHaveCount(5);
    await expect(navLinks.first()).toHaveAttribute("aria-current", "page");
    const navBoxes = await navLinks.evaluateAll((links) => links.map((el) => {
      const box = el.getBoundingClientRect();
      return { x: box.x, width: box.width, height: box.height };
    }));
    for (const [index, box] of navBoxes.entries()) {
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(Math.abs(box.x + box.width / 2 - (390 - 12 - (index + 0.5) * 366 / 5))).toBeLessThanOrEqual(1);
    }
    await expect(navLinks.first().locator("svg")).toHaveCSS("width", "24px");
    const main = page.locator("main");
    const featured = main.locator('section[aria-labelledby="student-continue-course"]');
    const next = main.locator('section[aria-labelledby="student-next-step"]');
    const courseRow = main.locator('section[aria-labelledby="student-courses"] li').first();
    await expect(featured).toBeVisible();
    await expect(courseRow).toBeVisible();
    await expect(courseRow).toHaveCSS("flex-direction", "row");
    for (const section of [featured, next]) {
      const action = section.getByRole("link").first();
      await expect(action).toBeVisible();
      const fillsActionRow = await action.evaluate((el) =>
        Math.abs(el.getBoundingClientRect().width - el.parentElement!.getBoundingClientRect().width) <= 1);
      expect(fillsActionRow).toBe(true);
    }
    const tutor = main.locator('section[aria-labelledby="student-ai-tutor"]');
    const tutorAction = tutor.getByRole("link");
    const tutorBody = tutor.locator("p").first();
    await expect(tutorBody).toHaveCSS("line-height", "22px");
    const tutorActionBox = await tutorAction.boundingBox();
    const tutorActionRowBox = await tutorAction.locator("..").boundingBox();
    expect(tutorActionBox).not.toBeNull();
    expect(tutorActionRowBox).not.toBeNull();
    expect(tutorActionBox!.width).toBeGreaterThanOrEqual(192);
    expect(Math.abs(tutorActionBox!.x + tutorActionBox!.width - tutorActionRowBox!.x - tutorActionRowBox!.width)).toBeLessThanOrEqual(1);
    const greeting = main.locator('section[aria-labelledby="student-home-greeting"]');
    const greetingBox = await greeting.boundingBox();
    const tutorBox = await tutor.boundingBox();
    expect(greetingBox).not.toBeNull();
    expect(tutorBox).not.toBeNull();
    expect(Math.abs(tutorBox!.y - greetingBox!.y - greetingBox!.height - 16)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(2);
    await page.screenshot({
      path: test.info().outputPath("student-home-mobile-390.png"),
      fullPage: false, animations: "disabled",
    });
    await page.screenshot({
      path: test.info().outputPath("student-home-mobile-390-full.png"),
      fullPage: true, animations: "disabled",
    });
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth))
      .toBeLessThanOrEqual(2);
    await page.screenshot({
      path: test.info().outputPath("student-home-mobile.png"),
      fullPage: true, animations: "disabled",
    });
  });

  test("elite club preserves unavailable membership and responsive support layout", async ({ page }) => {
    const cookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
    );
    const pair = cookie.split(";")[0];
    const separator = pair.indexOf("=");
    await page.context().addCookies([{
      name: pair.slice(0, separator), value: pair.slice(separator + 1),
      url: "http://localhost:3000",
    }]);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("http://localhost:3000/student/elite-club");
    const main = page.locator("main");
    const membership = main.locator('section[aria-labelledby="elite-membership-heading"]');
    const support = main.locator('section[aria-labelledby="elite-support-heading"]');
    const about = main.locator('section[aria-labelledby="elite-about-heading"]');
    const cards = support.locator("section");
    await expect(membership.getByText("وضعیت نامشخص", { exact: true })).toBeVisible();
    await expect(membership.getByText("دسترسی عملیاتی باشگاه هنوز فعال نشده است")).toBeVisible();
    await expect(main.getByText("عضو باشگاه", { exact: true })).toHaveCount(0);
    await expect(cards).toHaveCount(4);
    await expect(support.getByText("هنوز فعال نشده", { exact: true })).toHaveCount(4);
    await expect(support.getByText("فعال", { exact: true })).toHaveCount(0);
    for (const [index, slug] of ["educational-support", "teaching-support", "welfare-support", "business-support"].entries()) {
      await expect(cards.nth(index).getByRole("link")).toHaveAttribute("href", "/student/elite-club/" + slug);
    }
    const desktopMembership = await membership.boundingBox();
    const desktopAbout = await about.boundingBox();
    expect(desktopMembership).not.toBeNull();
    expect(desktopAbout).not.toBeNull();
    expect(Math.abs(desktopMembership!.y - desktopAbout!.y)).toBeLessThanOrEqual(1);
    expect(desktopMembership!.x).toBeGreaterThan(desktopAbout!.x);
    const desktopGrid = await cards.nth(1).boundingBox();
    const first = await cards.first().boundingBox();
    expect(desktopGrid).not.toBeNull();
    expect(first).not.toBeNull();
    expect(Math.abs(first!.y - desktopGrid!.y)).toBeLessThanOrEqual(1);
    expect(first!.x).toBeGreaterThan(desktopGrid!.x);
    await page.screenshot({ path: test.info().outputPath("student-elite-desktop.png"), animations: "disabled" });
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileMembership = await membership.boundingBox();
    const mobileSupport = await support.boundingBox();
    const mobileAbout = await about.boundingBox();
    expect(mobileMembership).not.toBeNull();
    expect(mobileSupport).not.toBeNull();
    expect(mobileAbout).not.toBeNull();
    expect(Math.abs(mobileSupport!.y - mobileMembership!.y - mobileMembership!.height - 16)).toBeLessThanOrEqual(1);
    expect(Math.abs(mobileAbout!.y - mobileSupport!.y - mobileSupport!.height - 16)).toBeLessThanOrEqual(1);
    const firstMobile = await cards.first().boundingBox();
    const secondMobile = await cards.nth(1).boundingBox();
    expect(firstMobile).not.toBeNull();
    expect(secondMobile).not.toBeNull();
    expect(Math.abs(firstMobile!.x - secondMobile!.x)).toBeLessThanOrEqual(1);
    expect(secondMobile!.y).toBeGreaterThanOrEqual(firstMobile!.y + firstMobile!.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    await page.screenshot({ path: test.info().outputPath("student-elite-mobile-390.png"), animations: "disabled" });
    await page.screenshot({ path: test.info().outputPath("student-elite-mobile-390-full.png"), fullPage: true, animations: "disabled" });
  });

  test("student can resume saved answers across OTP reauthentication and submit once", async ({ page }) => {
    test.setTimeout(60_000);
    const cookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
    );
    const pair = cookie.split(";")[0];
    const separator = pair.indexOf("=");
    await page.context().addCookies([{
      name: pair.slice(0, separator), value: pair.slice(separator + 1),
      url: "http://localhost:3000",
    }]);

    await page.goto(`http://localhost:3000/student/assessments?courseId=${courseId}`);
    await expect(page.getByRole("heading", { name: "آزمون مؤسسه" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "آزمون رابط کاربری" })).toHaveCount(0);
    await page.locator("#assessment-course-filter").selectOption("");
    await page.getByRole("button", { name: "اعمال فیلتر" }).click();
    const card = page.locator("article").filter({ hasText: "آزمون رابط کاربری" });
    await expect(card).toBeVisible();
    await card.getByRole("link", { name: "مشاهده جزئیات و شروع آزمون" }).click();
    await expect(page).toHaveURL(new RegExp(`/student/exams/${uiExamId}$`));
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    await expect(page.getByRole("heading", { name: "راهنمای آزمون" })).toBeVisible();
    await expect(page.getByRole("button", { name: "شروع آزمون", exact: true })).toBeVisible();
    await page.screenshot({
      path: test.info().outputPath("student-assessments-detail-mobile-390.png"),
      fullPage: false, animations: "disabled",
    });
    const attemptsForExam = () => db.select({
      id: assessmentExamAttempts.id, status: assessmentExamAttempts.status,
      deadlineAt: assessmentExamAttempts.deadlineAt, correctCount: assessmentExamAttempts.correctCount,
    }).from(assessmentExamAttempts)
      .where(and(eq(assessmentExamAttempts.examId, uiExamId), eq(assessmentExamAttempts.studentUserId, users.student)));
    expect(await attemptsForExam()).toHaveLength(0);
    await page.getByRole("button", { name: "شروع آزمون", exact: true }).click();
    const confirmation = page.getByRole("dialog", { name: "آماده‌ای آزمون را شروع کنی؟" });
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole("button", { name: "بازگشت" }).click();
    await expect(confirmation).not.toBeVisible();
    expect(await attemptsForExam()).toHaveLength(0);
    await page.getByRole("button", { name: "شروع آزمون", exact: true }).click();
    const started = page.waitForResponse((response) =>
      response.url().endsWith(`/api/student/exams/${uiExamId}/attempts`) && response.request().method() === "POST");
    await confirmation.getByRole("button", { name: "شروع آزمون", exact: true }).click();
    expect((await started).status()).toBe(201);
    await expect(page).toHaveURL(new RegExp(`/student/exams/${uiExamId}/attempt/`));
    await page.setViewportSize({ width: 390, height: 844 });
    const attempts = await attemptsForExam();
    expect(attempts).toHaveLength(1);
    const finalizePath = `/api/student/exams/${uiExamId}/attempts/${attempts[0].id}`;
    let finalizations = 0;
    page.on("request", (request) => {
      if (request.method() === "POST" && new URL(request.url()).pathname === finalizePath) finalizations++;
    });
    await expect(page.getByTestId("mobile-exam-countdown")).toHaveText(/[۰-۹]+:[۰-۹]{2}/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 1 چیست؟");
    await page.screenshot({
      path: test.info().outputPath("student-assessments-attempt-mobile-390.png"),
      fullPage: false, animations: "disabled",
    });

    const firstAnswer = page.getByRole("radio").first();
    const [savedAnswer] = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === "PATCH" &&
        response.url().includes(`/api/student/exams/${uiExamId}/attempts/`) && response.url().endsWith("/answers")),
      firstAnswer.locator("..").click(),
    ]);
    expect(savedAnswer.status(), "the browser must persist the first answer before opening the map").toBe(200);
    await expect.poll(async () => db.select({ selected: assessmentExamAttemptAnswers.selectedOption })
      .from(assessmentExamAttemptAnswers).where(and(
        eq(assessmentExamAttemptAnswers.attemptId, attempts[0].id),
        eq(assessmentExamAttemptAnswers.studentUserId, users.student),
        eq(assessmentExamAttemptAnswers.selectedOption, 0),
      )), { message: "first answer is persisted before opening the question map" }).toHaveLength(1);
    await expect(firstAnswer).toBeChecked();

    // Leave the document entirely; a browser refresh must not depend on
    // retained React or router state to retrieve this unfinished attempt.
    const attemptUrl = page.url();
    await page.goto(`http://localhost:3000/student/exams/${uiExamId}`);
    const resume = page.getByRole("link", { name: "ادامه آزمون", exact: true });
    await expect(resume).toHaveAttribute("href", new URL(attemptUrl).pathname);
    await expect(page.getByRole("button", { name: "شروع آزمون", exact: true })).toHaveCount(0);
    await resume.click();
    await expect(page).toHaveURL(attemptUrl);
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 2 چیست؟");
    await expect(page.getByRole("radio").first()).not.toBeChecked();
    await page.getByRole("button", { name: "سوال قبلی" }).click();
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 1 چیست؟");
    await expect(firstAnswer).toBeChecked();
    expect(await attemptsForExam()).toEqual(attempts);
    expect(finalizations).toBe(0);

    await page.getByRole("button", { name: "سوال بعدی" }).click();
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 2 چیست؟");
    const mapDiagnostics = async () => page.evaluate(() => {
      const dialog = document.querySelector<HTMLDialogElement>("#mobile-question-map");
      return {
        attemptRoute: /\/student\/exams\/.+\/attempt\//.test(location.pathname),
        dialogFound: Boolean(dialog),
        dialogOpen: dialog?.open,
        dialogConnected: dialog?.isConnected,
        mapItems: Array.from(dialog?.querySelectorAll('[data-testid^="mobile-question-map-item-"]') ?? [])
          .map((item) => [item.getAttribute("data-testid"), item.getAttribute("aria-current")]),
        currentQuestionPresent: Boolean(document.querySelector('[data-testid="mobile-exam-question-prompt"]')),
        radioCount: document.querySelectorAll('input[type="radio"]').length,
      };
    });
    try {
      const questionMapTrigger = page.getByTestId("mobile-question-map-trigger");
      const questionMap = page.getByRole("dialog", { name: "نقشهٔ پرسش‌ها" });
      await questionMapTrigger.click();
      await expect(questionMap).toBeVisible();
      await expect(questionMapTrigger).toHaveAttribute("aria-expanded", "true");
      await expect(questionMap.getByTestId("mobile-question-map-item-2")).toHaveAttribute("aria-current", "step");
      await expect(questionMap.getByTestId("mobile-question-map-item-1")).toHaveAccessibleName(/پاسخ‌داده‌شده/);
      await page.screenshot({
        path: test.info().outputPath("student-assessments-question-map-mobile-390.png"),
        fullPage: false, animations: "disabled",
      });
      await page.keyboard.press("Escape");
      await expect(questionMap).not.toBeVisible();
      await expect(questionMapTrigger).toHaveAttribute("aria-expanded", "false");
      await expect(questionMapTrigger).toBeFocused();
      await page.setViewportSize({ width: 390, height: 320 });
      await questionMapTrigger.click();
      await expect(questionMap).toBeVisible();
      await expect(questionMap).toHaveCSS("overflow-y", "auto");
      const bounds = await questionMap.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.height).toBeLessThanOrEqual(273);
      await questionMap.getByTestId("mobile-question-map-item-1").click();
      await expect(questionMap).not.toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
    } catch (error) {
      // Only safe DOM shape flags from synthetic CI fixtures; never print identifiers or exam content.
      console.log("mobile-exam-map-state", JSON.stringify(await mapDiagnostics().catch(() => null)));
      throw error;
    }
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 1 چیست؟");
    await page.getByRole("button", { name: "سوال بعدی" }).click();
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 2 چیست؟");
    const secondQuestionAnswer = page.getByRole("radio").nth(1);
    const [savedSecondAnswer] = await Promise.all([
      page.waitForResponse((response) =>
        response.request().method() === "PATCH" &&
        new URL(response.url()).pathname === finalizePath + "/answers"),
      secondQuestionAnswer.locator("..").click(),
    ]);
    expect(savedSecondAnswer.status()).toBe(200);
    await expect(secondQuestionAnswer).toBeChecked();
    expect(finalizations, "question navigation must not submit the exam").toBe(0);
    expect((await attemptsForExam())[0].status).toBe("in_progress");

    // Losing the browser session must not strand the student in /account.
    // Use the real OTP UI and the localhost-only SMS double, not a copied cookie.
    await page.context().clearCookies();
    expect((await page.request.get("http://localhost:3000/api/access/me")).status()).toBe(401);
    const requested = new URL(attemptUrl).pathname;
    const signIn = "/login?next=" + encodeURIComponent(requested);
    const anonymousAttempt = await page.request.get(attemptUrl, { maxRedirects: 0 });
    expect(anonymousAttempt.status()).toBe(307);
    expect(new URL(anonymousAttempt.headers().location, attemptUrl).pathname +
      new URL(anonymousAttempt.headers().location, attemptUrl).search).toBe(signIn);
    const unauthorizedSubmission = page.waitForResponse((response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname === finalizePath);
    await page.getByRole("button", { name: "ثبت نهایی پاسخ‌ها", exact: true }).click();
    expect((await unauthorizedSubmission).status()).toBe(401);
    await expect(page.getByRole("heading", { name: "نتیجهٔ شما" })).toHaveCount(0);
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveCount(0);
    const signInLink = page.getByRole("link", { name: "ورود دوباره و بازگشت به آزمون" });
    await expect(signInLink).toHaveAttribute("href", signIn);
    expect(await attemptsForExam()).toEqual(attempts);
    await signInLink.click();
    await expect(page).toHaveURL("http://localhost:3000" + signIn);
    const smsToken = process.env.DENA_SMS_GATEWAY_TOKEN;
    if (process.env.DENA_DB_INTEGRATION !== "1" || !smsToken) throw new Error("OTP mock is required");
    await page.getByLabel("شماره موبایل").fill("0" + resumeStudentPhone.slice(3));
    await page.getByRole("button", { name: "دریافت کد تأیید" }).click();
    await expect(page.getByLabel("کد تأیید")).toBeVisible();
    const message = await fetch(
      `http://127.0.0.1:4317/__test__/code?phone=${encodeURIComponent(resumeStudentPhone)}`,
      { headers: { Authorization: `Bearer ${smsToken}` } },
    );
    expect(message.status).toBe(200);
    const { code } = await message.json() as { code: string };
    await page.getByLabel("کد تأیید").fill(code);
    await page.getByRole("button", { name: "تأیید و ورود" }).click();
    await expect(page).toHaveURL(attemptUrl);
    await expect(page.getByTestId("mobile-exam-question-prompt")).toHaveText("پرسش آزمون رابط کاربری 2 چیست؟");
    await page.getByRole("button", { name: "سوال قبلی" }).click();
    await expect(firstAnswer).toBeChecked();
    const reauthenticated = await page.request.get("http://localhost:3000/api/access/me");
    expect(reauthenticated.status()).toBe(200);
    expect(await reauthenticated.json()).toMatchObject({ userId: users.student, memberships: [{ role: "student" }] });
    expect(await attemptsForExam()).toEqual(attempts);
    expect(finalizations, "there is no automatic replay of the failed submission").toBe(1);
    await page.getByRole("button", { name: "سوال بعدی" }).click();
    await expect(secondQuestionAnswer).toBeChecked();

    const successfulSubmission = page.waitForResponse((response) =>
      response.request().method() === "POST" && new URL(response.url()).pathname === finalizePath);
    await page.getByRole("button", { name: "ثبت نهایی پاسخ‌ها", exact: true }).click();
    expect((await successfulSubmission).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "نتیجهٔ شما" })).toBeVisible();
    await expect(page.getByText("۱ از ۲ امتیاز")).toBeVisible();
    expect(finalizations, "only the denied and accepted explicit submission requests are sent").toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    const resultUrl = page.url();
    const [storedResult] = await attemptsForExam();
    expect(storedResult).toEqual({ ...attempts[0], status: "submitted", correctCount: 1 });
    await page.reload();
    await expect(page).toHaveURL(resultUrl);
    await expect(page.getByText("۱ از ۲ امتیاز")).toBeVisible();
    expect(await attemptsForExam()).toEqual([storedResult]);
    expect(finalizations, "reloading the stored result must not send another submission").toBe(2);
    await expect(page.getByRole("link", { name: "بازگشت به جزئیات آزمون" })).toHaveAttribute("href", "/student/exams/" + uiExamId);
    await expect(page.getByRole("link", { name: "رفتن به مسیر رشد" })).toHaveAttribute("href", "/student/growth");
    await page.getByRole("link", { name: "بازگشت به جزئیات آزمون" }).click();
    await expect(page).toHaveURL(new RegExp("/student/exams/" + uiExamId + "$"));
    await expect(page.getByText("نتیجهٔ آخرین تلاش", { exact: false })).toBeVisible();
    await expect(page.getByRole("button", { name: "شروع آزمون", exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "دیدن نتیجه" }).click();
    await expect(page).toHaveURL(resultUrl);
    await page.goto("http://localhost:3000/student/assessments?status=done");
    await page.locator("article").filter({ hasText: "آزمون رابط کاربری" }).getByRole("link", { name: "مشاهده نتیجهٔ آخرین تلاش" }).click();
    await expect(page).toHaveURL(resultUrl);
    await expect(page.getByRole("heading", { name: "نتیجهٔ شما" })).toBeVisible();
    await page.goto("http://localhost:3000/student/growth");
    await page.getByRole("region", { name: "نتایج آزمون‌های برنامه‌ریزی‌شده" }).getByRole("link", { name: "مشاهده نتیجهٔ آزمون" }).click();
    await expect(page).toHaveURL(resultUrl);
    const other = await client("other");
    expect((await other.get(`/student/assessments?courseId=${courseId}`)).status()).toBe(404);
    expect((await other.get(`/student/exams/${instituteExamId}`)).status()).toBe(404);
    expect((await other.get(new URL(resultUrl).pathname)).status()).toBe(404);
    await other.dispose();
  });

  test("student completes a learning assessment and lesson review through the browser", async ({ page }) => {
    const cookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.browserStudent, process.env.BETTER_AUTH_SECRET!,
    );
    const pair = cookie.split(";")[0];
    const separator = pair.indexOf("=");
    await page.context().addCookies([{
      name: pair.slice(0, separator), value: pair.slice(separator + 1),
      url: "http://localhost:3000",
    }]);

    await page.goto("http://localhost:3000/student/assessments");
    const card = page.locator("article").filter({ hasText: "ارزیابی فصل" });
    await expect(card).toBeVisible();
    const startButton = card.getByRole("button", { name: "شروع / تلاش تازه" });
    await expect(startButton).toBeEnabled();
    const attemptStart = page.waitForResponse((response) =>
      response.url().includes(`${basePath}/attempts`) && response.request().method() === "POST",
    );
    const attemptDetails = page.waitForResponse((response) =>
      response.url().includes(`${basePath}/attempts/`) && response.request().method() === "GET",
    );
    await startButton.click();
    const attemptStartResponse = await attemptStart;
    expect(attemptStartResponse.status()).toBe(201);
    expect((await attemptDetails).status()).toBe(200);
    await expect(card.getByText(/کدام گزینه پاسخ درست پرسش [1-3] است؟/).first())
      .toBeVisible({ timeout: 15_000 });
    await expect(card.getByText("پاسخ هر پرسش نمایش داده نمی‌شود.")).toHaveCount(0);

    await card.getByRole("radio").nth(1).check();
    await card.getByRole("radio").nth(5).check();
    await card.getByRole("button", { name: "ثبت نهایی پاسخ‌ها" }).click();
    await expect(card.getByText(/نتیجه نیازمند مرور درس است/)).toBeVisible();
    await expect(card.getByRole("link", { name: "رفتن به ویدئوی درس" })).toHaveCount(2);

    await card.getByRole("button", { name: "بازبینی کردم" }).first().click();
    await expect(card.getByRole("button", { name: "بازبینی کردم" })).toHaveCount(1);
    await card.getByRole("button", { name: "بازبینی کردم" }).click();
    await expect(card.getByText("همه بازبینی‌ها ثبت شدند؛ اکنون می‌توانید تلاش تازه را شروع کنید.")).toBeVisible();
    const retryStart = page.waitForResponse((response) =>
      response.url().includes(`${basePath}/attempts`) && response.request().method() === "POST",
    );
    const retryDetails = page.waitForResponse((response) =>
      response.url().includes(`${basePath}/attempts/`) && response.request().method() === "GET",
    );
    await card.getByRole("button", { name: "شروع / تلاش تازه" }).click();
    const retryStartResponse = await retryStart;
    expect(retryStartResponse.status()).toBe(201);
    expect((await retryDetails).status()).toBe(200);
    await expect(card.getByText(/کدام گزینه پاسخ درست پرسش [1-3] است؟/).first())
      .toBeVisible({ timeout: 15_000 });

    await card.getByRole("radio").nth(0).check();
    await card.getByRole("radio").nth(4).check();
    await card.getByRole("button", { name: "ثبت نهایی پاسخ‌ها" }).click();
    await expect(card.getByText(/ارزیابی تکمیل شد/)).toBeVisible();
    await expect(card.getByText(/2 از 2 پاسخ درست/)).toBeVisible();

    await page.reload();
    const completedCard = page.locator("article").filter({ hasText: "ارزیابی فصل" });
    await expect(completedCard.getByText("این ارزیابی را با موفقیت تکمیل کرده‌اید.")).toBeVisible();
    await expect(completedCard.getByRole("radio")).toHaveCount(0);
    await expect(completedCard.getByText("کلید پاسخ نمایش داده نمی‌شود.")).toBeVisible();
  });

  test("expired answer is not counted and failed automatic finalization allows a single manual retry", async ({ page }) => {
    const cookie = (await serializeSignedCookie(
      "better-auth.session_token", tokens.browserStudent, process.env.BETTER_AUTH_SECRET!,
    )).split(";")[0];
    const separator = cookie.indexOf("=");
    await page.context().addCookies([{
      name: cookie.slice(0, separator), value: cookie.slice(separator + 1),
      url: "http://localhost:3000",
    }]);
    const api = await client("browserStudent");
    const startPath = `/api/student/exams/${denaExamId}/attempts`;
    const first = await post(api, startPath, {});
    expect(first.status()).toBe(201);
    const { attemptId: firstId } = await first.json() as { attemptId: string };
    await page.goto(`http://localhost:3000/student/exams/${denaExamId}/attempt/${firstId}`);
    const firstAnswer = page.getByRole("radio").first();
    await expect(firstAnswer).toBeEnabled();
    await db.update(assessmentExamAttempts).set({
      startedAt: new Date(Date.now() - 120_000), deadlineAt: new Date(Date.now() - 60_000),
    }).where(eq(assessmentExamAttempts.id, firstId));

    const receiptPromise = page.waitForResponse((response) =>
      response.url().endsWith(`${startPath}/${firstId}/answers`) && response.request().method() === "PATCH");
    await firstAnswer.click();
    const receipt = await receiptPromise;
    expect(receipt.status()).toBe(200);
    expect(await receipt.json()).toMatchObject({ saved: 0, expired: true });
    await expect(page.getByRole("heading", { name: "نتیجهٔ شما" })).toBeVisible();
    await expect(page.getByText("۰ از ۲ امتیاز")).toBeVisible();

    const second = await post(api, startPath, {});
    expect(second.status()).toBe(201);
    const { attemptId: secondId } = await second.json() as { attemptId: string };
    const submission = `**${startPath}/${secondId}`;
    let automaticCalls = 0;
    await page.route(submission, async (route) => {
      if (route.request().method() !== "POST") { await route.continue(); return; }
      automaticCalls++;
      await route.fulfill({ status: 503, json: { error: "test_only_network_unavailable" } });
    });
    await page.clock.install();
    await page.goto(`http://localhost:3000/student/exams/${denaExamId}/attempt/${secondId}`);
    await expect(page.getByRole("radio").first()).toBeEnabled();
    await expect(page.locator("span:visible").filter({ hasText: /^زمان باقی‌مانده: [۰-۹]+:[۰-۹]{2}$/ })).toBeVisible();
    await page.clock.fastForward(31 * 60 * 1000);
    await expect(page.locator('[role="status"]:visible').filter({ hasText: "ثبت نهایی انجام نشد؛ دوباره تلاش کنید." })).toBeVisible();
    await page.clock.runFor(3000);
    expect(automaticCalls).toBe(1);

    await page.unroute(submission);
    await page.getByRole("button", { name: "ثبت نهایی پاسخ‌ها" }).click();
    await expect(page.getByRole("heading", { name: "نتیجهٔ شما" })).toBeVisible();
    expect((await (await api.get(`${startPath}/${secondId}`)).json()).status).toBe("submitted");
    await api.dispose();
  });

  test("exam attempts serialize starts, protect answer keys, and replay final results", async () => {
    const student = await client("student");
    const other = await client("other");
    const institute = await client("institute");
    const startPath = `/api/student/exams/${denaExamId}/attempts`;
    expect((await post(institute, startPath, {})).status()).toBe(404);

    const starts = await Promise.all([
      post(student, startPath, {}), post(student, startPath, {}),
    ]);
    expect(starts.every((response) => response.status() === 200 || response.status() === 201)).toBe(true);
    const startResults = await Promise.all(starts.map((response) => response.json()));
    expect(new Set(startResults.map((result) => result.attemptId)).size).toBe(1);
    const attemptId = startResults[0].attemptId as string;
    const attemptPath = `/api/student/exams/${denaExamId}/attempts/${attemptId}`;
    const attemptResponse = await student.get(attemptPath);
    expect(attemptResponse.status()).toBe(200);
    const attempt = await attemptResponse.json();
    expect(attempt.questions).toHaveLength(2);
    expect(JSON.stringify(attempt)).not.toContain("correctOption");
    expect(JSON.stringify(attempt)).not.toContain('"correct"');
    expect((await other.get(attemptPath)).status()).toBe(404);

    const saved = await student.patch(`${attemptPath}/answers`, {
      data: { answers: attempt.questions.map((question: { id: string }, index: number) => ({
        questionId: question.id, selectedOption: index === 0 ? 0 : 2,
      })) },
      headers: { Origin: "http://localhost:3000" },
    });
    expect(saved.status()).toBe(200);
    expect(await saved.json()).toEqual({ saved: 2 });

    const submitted = await post(student, attemptPath, {});
    expect(submitted.status()).toBe(200);
    const result = await submitted.json();
    expect(result).not.toHaveProperty("passingThreshold");
    expect(result).toMatchObject({
      id: attemptId, status: "submitted", correctCount: 1,
      totalPoints: 2, earnedPoints: 1,
    });
    const replay = await post(student, attemptPath, {});
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({
      id: attemptId, status: result.status, correctCount: result.correctCount,
      totalPoints: result.totalPoints, earnedPoints: result.earnedPoints,
    });
    const secondStart = await post(student, startPath, {});
    expect(secondStart.status()).toBe(201);
    const secondAttemptId = (await secondStart.json()).attemptId as string;
    const expiredAt = new Date(Date.now() - 60_000);
    await db.update(assessmentExamAttempts).set({
      startedAt: new Date(expiredAt.getTime() - 60_000), deadlineAt: expiredAt,
    })
      .where(eq(assessmentExamAttempts.id, secondAttemptId));
    const thirdStart = await post(student, startPath, {});
    expect(thirdStart.status()).toBe(201);
    const thirdAttemptId = (await thirdStart.json()).attemptId as string;
    expect(thirdAttemptId).not.toBe(secondAttemptId);
    const expiredAttempt = await student.get(
      `/api/student/exams/${denaExamId}/attempts/${secondAttemptId}`,
    );
    expect(expiredAttempt.status()).toBe(200);
    expect(await expiredAttempt.json()).toMatchObject({ id: secondAttemptId, status: "expired" });
    const replayStart = await post(student, startPath, {});
    expect(replayStart.status()).toBe(200);
    expect(await replayStart.json()).toMatchObject({ attemptId: thirdAttemptId, resumed: true });
    const thirdAttempt = await student.get(
      `/api/student/exams/${denaExamId}/attempts/${thirdAttemptId}`,
    );
    const thirdQuestions = (await thirdAttempt.json()).questions as Array<{ id: string }>;
    const thirdSave = await student.patch(
      `/api/student/exams/${denaExamId}/attempts/${thirdAttemptId}/answers`, {
        data: { answers: thirdQuestions.map((question) => ({
          questionId: question.id, selectedOption: 0,
        })) },
        headers: { Origin: "http://localhost:3000" },
      },
    );
    expect(thirdSave.status()).toBe(200);
    expect((await post(student,
      `/api/student/exams/${denaExamId}/attempts/${thirdAttemptId}`, {})).status()).toBe(200);
    const exhaustedStart = await post(student, startPath, {});
    expect(exhaustedStart.status()).toBe(409);
    expect(await exhaustedStart.json()).toMatchObject({ error: "attempt_limit" });
    const officialGrowth = await student.get("/student/growth");
    expect(officialGrowth.status()).toBe(200);
    const officialGrowthHtml = await officialGrowth.text();
    expect(officialGrowthHtml).toContain("روند امتیاز همین آزمون");
    expect(officialGrowthHtml.replaceAll("<!-- -->", "")).toContain("افزایش · ۵۰ واحد درصد");
    expect(await (await other.get("/student/growth")).text()).not.toContain("افزایش · ۵۰ واحد درصد");
    const catalog = await student.get("/api/student/exams");
    expect(catalog.status()).toBe(200);
    expect(await catalog.text()).not.toContain("ownScoreHistory");
    await student.dispose();
    await other.dispose();
    await institute.dispose();
  });

  test("institute exam attempt access is revoked with course enrollment", async () => {
    const other = await client("other");
    await db.insert(studentEnrollments).values({
      studentUserId: users.other, courseId, status: "active",
    });
    const startPath = `/api/student/exams/${instituteExamId}/attempts`;
    const started = await post(other, startPath, {});
    expect(started.status()).toBe(201);
    const attemptId = (await started.json()).attemptId as string;
    const attemptPath = `${startPath}/${attemptId}`;
    const details = await other.get(attemptPath);
    expect(details.status()).toBe(200);
    const question = (await details.json()).questions[0] as { id: string };
    const institute = await client("institute");
    const rejectedEdit = await institute.put("/api/institute/exams/" + instituteExamId, {
      data: { courseId, title: "تغییر غیرمجاز آزمون", instructions: "تغییر",
        startsAt: new Date(Date.now() + 3_600_000).toISOString(), endsAt: new Date(Date.now() + 7_200_000).toISOString(),
        durationMinutes: 30, attemptLimit: 1, questionIds: [instituteExamQuestionId] },
      headers: { Origin: "http://localhost:3000" },
    });
    expect(rejectedEdit.status()).toBe(409);
    expect((await db.select({ id: assessmentExamQuestions.id }).from(assessmentExamQuestions).where(eq(assessmentExamQuestions.examId, instituteExamId)))[0].id).toBe(question.id);
    await institute.dispose();

    expect((await post(other, `/api/student/courses/${courseId}/cancel`, {})).status())
      .toBe(200);
    expect((await other.get(attemptPath)).status()).toBe(404);
    expect((await other.get(`/student/exams/${instituteExamId}`)).status()).toBe(404);
    const save = await other.patch(`${attemptPath}/answers`, {
      data: { answers: [{ questionId: question.id, selectedOption: 0 }] },
      headers: { Origin: "http://localhost:3000" },
    });
    expect(save.status()).toBe(409);
    expect(await save.json()).toMatchObject({ error: "not_enrolled" });
    const submit = await post(other, attemptPath, {});
    expect(submit.status()).toBe(409);
    expect(await submit.json()).toMatchObject({ error: "not_enrolled" });

    // The existing independent-exam report policy is unchanged. Check
    // consistent scoped reading and literal search for both report surfaces.
    const report = await getExamReport(users.institute, "institute", instituteExamId);
    expect(report?.attempts.some(row => row.id === attemptId)).toBe(true);
    const literalReport = await getExamReport(users.institute, "institute", instituteExamId, { search: "%" });
    expect(literalReport?.attempts).toEqual([]);
    expect(literalReport?.summary).toEqual(report?.summary);
    expect(await getExamReport(users.student, "institute", instituteExamId)).toBeNull();
    expect(await getExamReport(users.institute, "institute", denaExamId)).toBeNull();
    expect(await getExamReport(users.admin, "admin", instituteExamId)).toBeNull();
    expect(await getExamReport(users.admin, "admin", denaExamId)).not.toBeNull();
    expect(await getExamReport(users.institute, "institute", instituteExamId, {}, { pageSize: NaN })).toBeNull();
    const reportClient = await client("institute");
    const reportPath = "/institute/exams/" + instituteExamId;
    const csvPath = "/api" + reportPath + "/report.csv";
    try {
      expect((await reportClient.get(reportPath)).status()).toBe(200);
      const csv = await reportClient.get(csvPath);
      expect(csv.status()).toBe(200);
      expect(csv.headers()["cache-control"]).toContain("no-store");
      const literalCsv = await reportClient.get(csvPath + "?search=%25");
      expect(literalCsv.status()).toBe(200);
      expect((await literalCsv.text()).trim().split(/\r?\n/)).toHaveLength(1);
      await db.update(memberships).set({ status: "suspended" }).where(and(
        eq(memberships.userId, users.institute), eq(memberships.role, "institute"),
        eq(memberships.instituteId, instituteId),
      ));
      expect(await getExamReport(users.institute, "institute", instituteExamId)).toBeNull();
      expect([401, 404]).toContain((await reportClient.get(csvPath)).status());
    } finally {
      await db.update(memberships).set({ status: "active" }).where(and(
        eq(memberships.userId, users.institute), eq(memberships.role, "institute"),
        eq(memberships.instituteId, instituteId),
      ));
      await reportClient.dispose();
    }
    await db.delete(studentEnrollments).where(and(
      eq(studentEnrollments.studentUserId, users.other),
      eq(studentEnrollments.courseId, courseId),
    ));
    await other.dispose();
  });

  test("provider authors a learning assessment and institute approves it through the browser", async ({ page }) => {
    test.setTimeout(90_000);
    const uiCourseId = randomUUID();
    const uiAssetId = randomUUID();
    const title = "ارزیابی مرورگر ارائه‌دهنده";
    await db.insert(courses).values({
      id: uiCourseId, providerId, responsibleInstituteId: instituteId,
      title: "دورهٔ مرورگر ارائه‌دهنده", createdByProviderUserId: users.provider,
      clientRequestId: randomUUID(),
    });
    await db.insert(supervisionGrants).values({
      courseId: uiCourseId, ownerType: "verified_provider", providerId,
      independentEducatorProfileId: null, instituteId, status: "approved",
      requestedByProviderUserId: users.provider,
      approvedByInstituteUserId: users.institute, approvedAt: new Date(),
    });
    await db.insert(privateMediaAssets).values({
      id: uiAssetId, courseId: uiCourseId, title: "درس آمادهٔ ارائه‌دهنده",
      objectKey: `${uiCourseId}/${uiAssetId}.mp4`,
    });

    try {
      const providerCookie = await serializeSignedCookie(
        "better-auth.session_token", tokens.provider, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: providerCookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/provider/courses/${uiCourseId}/assessments`);
      await expect(page.getByRole("heading", { name: "ساخت ارزیابی تازه" })).toBeVisible();
      await page.getByLabel("عنوان ارزیابی").fill(title);
      await page.getByLabel("دستورالعمل").fill("پرسش را با توجه به محتوای دوره پاسخ دهید.");
      await page.getByLabel("تعداد پرسش در هر تلاش").fill("2");
      await page.getByLabel("حداقل پاسخ درست برای تکمیل").fill("2");
      await page.getByLabel("متن پرسش").fill("کدام گزینه محتوای این دوره را بیان می‌کند؟");
      await page.getByLabel("گزینهٔ ۱").fill("پاسخ درست دوره");
      await page.getByLabel("گزینهٔ ۲").fill("گزینهٔ جایگزین دوم");
      await page.getByLabel("گزینهٔ ۳").fill("گزینهٔ جایگزین سوم");
      await page.getByLabel("گزینهٔ ۴").fill("گزینهٔ جایگزین چهارم");
      await page.getByLabel("گزینهٔ 1 پاسخ درست است").check();
      await page.getByLabel("ویدئوی درس برای بازبینی در صورت پاسخ نادرست").selectOption(uiAssetId);
      await page.getByRole("button", { name: "افزودن سؤال" }).click();
      await page.getByRole("button", { name: "افزودن سؤال" }).click();
      const secondQuestion = page.locator("form fieldset").nth(1);
      await secondQuestion.getByLabel("متن پرسش").fill("کدام گزینه مفهوم درس دوم را نشان می‌دهد؟");
      await secondQuestion.getByLabel("گزینهٔ ۱").fill("پاسخ درست پرسش دوم");
      await secondQuestion.getByLabel("گزینهٔ ۲").fill("گزینهٔ دوم پرسش دوم");
      await secondQuestion.getByLabel("گزینهٔ ۳").fill("گزینهٔ سوم پرسش دوم");
      await secondQuestion.getByLabel("گزینهٔ ۴").fill("گزینهٔ چهارم پرسش دوم");
      await secondQuestion.getByLabel("گزینهٔ 1 پاسخ درست است").check();
      await secondQuestion.getByLabel("ویدئوی درس برای بازبینی در صورت پاسخ نادرست").selectOption(uiAssetId);
      const thirdQuestion = page.locator("form fieldset").nth(2);
      await thirdQuestion.getByLabel("متن پرسش").fill("کدام گزینه نتیجهٔ درس سوم را بیان می‌کند؟");
      await thirdQuestion.getByLabel("گزینهٔ ۱").fill("پاسخ درست پرسش سوم");
      await thirdQuestion.getByLabel("گزینهٔ ۲").fill("گزینهٔ دوم پرسش سوم");
      await thirdQuestion.getByLabel("گزینهٔ ۳").fill("گزینهٔ سوم پرسش سوم");
      await thirdQuestion.getByLabel("گزینهٔ ۴").fill("گزینهٔ چهارم پرسش سوم");
      await thirdQuestion.getByLabel("گزینهٔ 1 پاسخ درست است").check();
      await thirdQuestion.getByLabel("ویدئوی درس برای بازبینی در صورت پاسخ نادرست").selectOption(uiAssetId);
      const createResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/provider/courses/${uiCourseId}/assessments`) &&
        response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "ثبت و ارسال برای بازبینی مؤسسه" }).click();
      expect((await createResponse).status()).toBe(201);
      const [assessment] = await db.select({ id: courseLearningAssessments.id })
        .from(courseLearningAssessments).where(and(
          eq(courseLearningAssessments.courseId, uiCourseId),
          eq(courseLearningAssessments.title, title),
        ));
      expect(assessment).toBeDefined();
      const assessmentId = assessment!.id;
      await expect(page.getByText(title)).toBeVisible();
      await expect(page.getByText("در انتظار بازبینی مؤسسه")).toBeVisible();

      await page.context().clearCookies();
      const instituteCookie = await serializeSignedCookie(
        "better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: instituteCookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/institute/courses/${uiCourseId}/assessments`);
      const reviewCard = page.locator(`#assessment-${assessmentId}`);
      await expect(reviewCard.getByRole("heading", { name: title })).toBeVisible();
      await expect(reviewCard.getByText("پاسخ درست دوره — پاسخ درست اعلام‌شده")).toBeVisible();
      await reviewCard.getByLabel("دلیل تصمیم مستقل مؤسسه (حداقل ۱۵ نویسه)")
        .fill("محتوا و کلید پاسخ با درس پیوندخورده بررسی شد.");
      const decisionResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/institute/courses/${uiCourseId}/assessments/${assessmentId}`) &&
        response.request().method() === "POST",
      );
      await reviewCard.getByRole("button", { name: "تأیید ارزیابی" }).click();
      expect((await decisionResponse).status()).toBe(200);
      await expect(reviewCard.getByText("تأییدشده")).toBeVisible();

      // Verify the author can read a final rejection and its reason, and gets
      // clear guidance that a correction must be submitted as a new immutable assessment.
      await page.context().clearCookies();
      const providerCookieAgain = await serializeSignedCookie(
        "better-auth.session_token", tokens.provider, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: providerCookieAgain.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/provider/courses/${uiCourseId}/assessments`);
      const rejectedTitle = "ارزیابی برای مرور اصلاحی";
      const rejectionReason = "پیوند پرسش با محتوای درس نیازمند اصلاح است.";
      await page.getByLabel("عنوان ارزیابی").fill(rejectedTitle);
      await page.getByLabel("دستورالعمل").fill("این نسخه برای بررسی جداگانه ثبت می‌شود.");
      await page.getByLabel("تعداد پرسش در هر تلاش").fill("1");
      await page.getByLabel("حداقل پاسخ درست برای تکمیل").fill("1");
      const rejectedQuestion = page.locator("form fieldset").first();
      await rejectedQuestion.getByLabel("متن پرسش").fill("پرسش نسخهٔ اصلاحی برای ارزیابی چیست؟");
      await rejectedQuestion.getByLabel("گزینهٔ ۱").fill("پاسخ اول");
      await rejectedQuestion.getByLabel("گزینهٔ ۲").fill("پاسخ دوم");
      await rejectedQuestion.getByLabel("گزینهٔ ۳").fill("پاسخ سوم");
      await rejectedQuestion.getByLabel("گزینهٔ ۴").fill("پاسخ چهارم");
      await rejectedQuestion.getByLabel("ویدئوی درس برای بازبینی در صورت پاسخ نادرست").selectOption(uiAssetId);
      const rejectedCreate = page.waitForResponse((response) =>
        response.url().endsWith(`/api/provider/courses/${uiCourseId}/assessments`) &&
        response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "ثبت و ارسال برای بازبینی مؤسسه" }).click();
      expect((await rejectedCreate).status()).toBe(201);
      const [rejectedAssessment] = await db.select({ id: courseLearningAssessments.id })
        .from(courseLearningAssessments).where(and(
          eq(courseLearningAssessments.courseId, uiCourseId),
          eq(courseLearningAssessments.title, rejectedTitle),
        ));
      expect(rejectedAssessment).toBeDefined();

      await page.context().clearCookies();
      const instituteCookieAgain = await serializeSignedCookie(
        "better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: instituteCookieAgain.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/institute/courses/${uiCourseId}/assessments`);
      const rejectedReviewCard = page.locator(`#assessment-${rejectedAssessment!.id}`);
      await rejectedReviewCard.getByLabel("دلیل تصمیم مستقل مؤسسه (حداقل ۱۵ نویسه)")
        .fill(rejectionReason);
      const rejectionResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/institute/courses/${uiCourseId}/assessments/${rejectedAssessment!.id}`) &&
        response.request().method() === "POST",
      );
      await rejectedReviewCard.getByRole("button", { name: "رد ارزیابی" }).click();
      expect((await rejectionResponse).status()).toBe(200);
      await expect(rejectedReviewCard.getByText("ردشده")).toBeVisible();

      await page.context().clearCookies();
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: providerCookieAgain.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/provider/courses/${uiCourseId}/assessments`);
      const rejectedProviderCard = page.locator("section").filter({ hasText: rejectedTitle }).last();
      await expect(rejectedProviderCard.getByText("ردشده")).toBeVisible();
      await expect(rejectedProviderCard.getByText(`دلیل بازبینی: ${rejectionReason}`)).toBeVisible();
      await expect(rejectedProviderCard.getByRole("note")).toContainText(
        "برای ارسال محتوای اصلاح‌شده، یک ارزیابی تازه بسازید.",
      );

      const revisionTitle = "ارزیابی اصلاح‌شده برای همان دوره";
      await page.getByLabel("عنوان ارزیابی").fill(revisionTitle);
      await page.getByLabel("دستورالعمل").fill("این نسخه پس از دریافت بازخورد مؤسسه بازنویسی شده است.");
      await page.getByLabel("تعداد پرسش در هر تلاش").fill("1");
      await page.getByLabel("حداقل پاسخ درست برای تکمیل").fill("1");
      const revisionQuestion = page.locator("form fieldset").first();
      await revisionQuestion.getByLabel("متن پرسش").fill("پرسش بازنویسی‌شده بر اساس درس چیست؟");
      await revisionQuestion.getByLabel("گزینهٔ ۱").fill("پاسخ بازبینی‌شده");
      await revisionQuestion.getByLabel("گزینهٔ ۲").fill("گزینهٔ جایگزین دوم");
      await revisionQuestion.getByLabel("گزینهٔ ۳").fill("گزینهٔ جایگزین سوم");
      await revisionQuestion.getByLabel("گزینهٔ ۴").fill("گزینهٔ جایگزین چهارم");
      await revisionQuestion.getByLabel("گزینهٔ 1 پاسخ درست است").check();
      await revisionQuestion.getByLabel("ویدئوی درس برای بازبینی در صورت پاسخ نادرست").selectOption(uiAssetId);
      const revisionCreateResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/provider/courses/${uiCourseId}/assessments`) &&
        response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "ثبت و ارسال برای بازبینی مؤسسه" }).click();
      expect((await revisionCreateResponse).status()).toBe(201);
      const [revisionAssessment] = await db.select({ id: courseLearningAssessments.id })
        .from(courseLearningAssessments).where(and(
          eq(courseLearningAssessments.courseId, uiCourseId),
          eq(courseLearningAssessments.title, revisionTitle),
        ));
      expect(revisionAssessment).toBeDefined();

      await page.context().clearCookies();
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: instituteCookieAgain.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/institute/courses/${uiCourseId}/assessments`);
      const revisionReviewCard = page.locator(`#assessment-${revisionAssessment!.id}`);
      await revisionReviewCard.getByLabel("دلیل تصمیم مستقل مؤسسه (حداقل ۱۵ نویسه)")
        .fill("پرسش اصلاح‌شده با ویدئوی درس سازگار است.");
      const revisionApproval = page.waitForResponse((response) =>
        response.url().endsWith(`/api/institute/courses/${uiCourseId}/assessments/${revisionAssessment!.id}`) &&
        response.request().method() === "POST",
      );
      await revisionReviewCard.getByRole("button", { name: "تأیید ارزیابی" }).click();
      expect((await revisionApproval).status()).toBe(200);
      await expect(revisionReviewCard.getByText("تأییدشده")).toBeVisible();

      const providerApi = await client("provider");
      const studentApi = await client("other");
      try {
        const publication = await post(providerApi,
          `/api/provider/courses/${uiCourseId}/publication`, { action: "publish" });
        expect(publication.status()).toBe(200);
        expect(await publication.json()).toMatchObject({
          courseId: uiCourseId, publicationStatus: "published", replayed: false,
        });
        const enrollment = await post(studentApi, `/api/student/courses/${uiCourseId}/enroll`, {});
        expect(enrollment.status()).toBe(201);
        expect(await enrollment.json()).toMatchObject({ courseId: uiCourseId, enrolled: true });
      } finally {
        await providerApi.dispose();
        await studentApi.dispose();
      }

      await page.context().clearCookies();
      const studentCookie = await serializeSignedCookie(
        "better-auth.session_token", tokens.other, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: studentCookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto("http://localhost:3000/student/assessments");
      const studentCard = page.locator("article").filter({ hasText: title });
      await expect(studentCard.getByText(title)).toBeVisible();
      await expect(studentCard.getByRole("button", { name: "شروع / تلاش تازه" })).toBeVisible();
      await expect(studentCard).not.toContainText("پاسخ درست دوره");

      const authoredQuestions = await db.select({
        id: courseLearningAssessmentQuestions.id,
        prompt: courseLearningAssessmentQuestions.prompt,
        correctOption: courseLearningAssessmentQuestions.correctOption,
      }).from(courseLearningAssessmentQuestions).where(
        eq(courseLearningAssessmentQuestions.assessmentId, assessmentId),
      );
      expect(authoredQuestions).toHaveLength(3);
      const startedResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts`) &&
        response.request().method() === "POST",
      );
      const detailsResponse = page.waitForResponse((response) =>
        response.url().includes(`/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts/`) &&
        response.request().method() === "GET",
      );
      await studentCard.getByRole("button", { name: "شروع / تلاش تازه" }).click();
      const started = await startedResponse;
      expect(started.status()).toBe(201);
      const { attemptId } = await started.json() as { attemptId: string };
      const attemptDetails = await detailsResponse;
      expect(attemptDetails.status()).toBe(200);
      const attemptBody = await attemptDetails.json();
      expect(attemptBody.attempt.questions).toHaveLength(2);
      const selectedIds = attemptBody.attempt.questions.map((question: { questionId: string }) =>
        question.questionId,
      );
      expect(new Set(selectedIds).size).toBe(2);
      const authoredById = new Map(authoredQuestions.map((question) => [question.id, question]));
      for (const [index, question] of (attemptBody.attempt.questions as Array<{
        questionId: string; prompt: string;
      }>).entries()) {
        const authored = authoredById.get(question.questionId);
        expect(authored).toBeDefined();
        expect(question.prompt).toBe(authored!.prompt);
        const selectedOption = index === 0
          ? (authored!.correctOption + 1) % 4
          : authored!.correctOption;
        const questionField = studentCard.locator("fieldset").filter({ hasText: question.prompt });
        await questionField.getByRole("radio").nth(selectedOption).check();
      }
      expect(JSON.stringify(attemptBody)).not.toContain("correctOption");
      const submissionResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts/${attemptId}`) &&
        response.request().method() === "POST",
      );
      await studentCard.getByRole("button", { name: "ثبت نهایی پاسخ‌ها" }).click();
      expect((await submissionResponse).status()).toBe(201);
      await expect(studentCard.getByText("نتیجه نیازمند مرور درس است.")).toBeVisible();
      await expect(studentCard.getByText("1 از 2 پاسخ درست.")).toBeVisible();
      const reviewPanel = studentCard.getByRole("region", { name: "بازبینی درس‌های مرتبط" });
      await expect(reviewPanel).toBeVisible();
      const reviewButton = reviewPanel.getByRole("button", { name: "بازبینی کردم" });
      await reviewButton.click();
      await expect(reviewPanel.getByText("بازبینی ثبت شد")).toBeVisible();
      await expect(reviewPanel.getByText(
        "همه بازبینی‌ها ثبت شدند؛ اکنون می‌توانید تلاش تازه را شروع کنید.",
      )).toBeVisible();

      const retryStartResponse = page.waitForResponse((response) =>
        response.url().endsWith(`/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts`) &&
        response.request().method() === "POST",
      );
      const retryDetailsResponse = page.waitForResponse((response) =>
        response.url().includes(`/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts/`) &&
        response.request().method() === "GET",
      );
      await studentCard.getByRole("button", { name: "شروع / تلاش تازه" }).click();
      const retryStart = await retryStartResponse;
      expect(retryStart.status()).toBe(201);
      const retry = await retryStart.json() as { attemptId: string; attemptNumber: number };
      expect(retry.attemptNumber).toBe(2);
      const retryDetails = await retryDetailsResponse;
      expect(retryDetails.status()).toBe(200);
      const retryBody = await retryDetails.json();
      expect(retryBody.attempt.questions).toHaveLength(2);
      for (const question of retryBody.attempt.questions as Array<{
        questionId: string; prompt: string;
      }>) {
        const authored = authoredById.get(question.questionId);
        expect(authored).toBeDefined();
        const questionField = studentCard.locator("fieldset").filter({ hasText: question.prompt });
        await questionField.getByRole("radio").nth(authored!.correctOption).check();
      }
      expect(JSON.stringify(retryBody)).not.toContain("correctOption");
      await expect(studentCard.getByRole("region", { name: "بازبینی درس‌های مرتبط" }))
        .toHaveCount(0);
      const retrySubmission = page.waitForResponse((response) =>
        response.url().endsWith(`/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts/${retry.attemptId}`) &&
        response.request().method() === "POST",
      );
      await studentCard.getByRole("button", { name: "ثبت نهایی پاسخ‌ها" }).click();
      expect((await retrySubmission).status()).toBe(201);
      await expect(studentCard.getByText("ارزیابی تکمیل شد.")).toBeVisible();
      await expect(studentCard.getByText("2 از 2 پاسخ درست.")).toBeVisible();
      await expect(studentCard).not.toContainText("پاسخ درست دوره");
      await page.reload();
      const persistedCard = page.locator("article").filter({ hasText: title });
      await expect(persistedCard.getByText(
        "این ارزیابی را با موفقیت تکمیل کرده‌اید. کلید پاسخ نمایش داده نمی‌شود.",
      )).toBeVisible();
      await expect(persistedCard.getByRole("radio")).toHaveCount(0);
      await expect(persistedCard.getByRole("link", { name: "بازگشت به دوره" })).toHaveAttribute("href", `/student/courses/${uiCourseId}`);
      await persistedCard.getByRole("link", { name: "مشاهده مسیر رشد" }).click();
      await expect(page).toHaveURL(/\/student\/growth$/);
      const courseProgress = page.getByRole("region", { name: "پیشرفت دوره‌های من" });
      await expect(courseProgress.getByRole("heading", { name: "دورهٔ مرورگر ارائه‌دهنده" })).toBeVisible();
      await expect(courseProgress.getByRole("progressbar", { name: /دورهٔ مرورگر ارائه‌دهنده/ })).toHaveAttribute("aria-valuenow", "0");
      await expect(courseProgress).toContainText("زمان تماشا، یادگیری یا نمرهٔ رسمی را اثبات نمی‌کند");
      const growthSeries = page.locator('section[aria-label="روندهای ارزیابی"]')
        .filter({ hasText: title });
      await expect(growthSeries.getByRole("heading", { name: title })).toBeVisible();
      await expect(growthSeries.getByText("۲ از ۲ پاسخ درست · ۱۰۰٪")).toBeVisible();
      await expect(growthSeries.getByText("ارزیابی تکمیل شد")).toBeVisible();
      await expect(page.locator("body")).not.toContainText("پاسخ درست دوره");
      await page.reload();
      await expect(page.locator('section[aria-label="روندهای ارزیابی"]')
        .filter({ hasText: title }).getByText("۲ از ۲ پاسخ درست · ۱۰۰٪")).toBeVisible();

      const nonEnrolledStudent = await client("browserStudent");
      try {
        const inaccessibleList = await nonEnrolledStudent.get(
          `/api/student/courses/${uiCourseId}/assessments`,
        );
        expect(inaccessibleList.status()).toBe(404);
        const inaccessibleStart = await post(nonEnrolledStudent,
          `/api/student/courses/${uiCourseId}/assessments/${assessmentId}/attempts`, {});
        expect(inaccessibleStart.status()).toBe(404);
      } finally {
        await nonEnrolledStudent.dispose();
      }

      await page.context().clearCookies();
      const nonEnrolledCookie = await serializeSignedCookie(
        "better-auth.session_token", tokens.browserStudent, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: nonEnrolledCookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto("http://localhost:3000/student/assessments");
      await expect(page.locator("article").filter({ hasText: title })).toHaveCount(0);
    } finally {
      const stored = await db.select({ id: courseLearningAssessments.id })
        .from(courseLearningAssessments).where(eq(courseLearningAssessments.courseId, uiCourseId));
      const ids = stored.map((row) => row.id);
      if (ids.length > 0) {
        const attempts = await db.select({ id: studentLearningAssessmentAttempts.id })
          .from(studentLearningAssessmentAttempts)
          .where(inArray(studentLearningAssessmentAttempts.assessmentId, ids));
        const attemptIds = attempts.map((row) => row.id);
        if (attemptIds.length > 0) {
          await db.delete(studentLearningAssessmentLessonReviews)
            .where(inArray(studentLearningAssessmentLessonReviews.attemptId, attemptIds));
          await db.delete(studentLearningAssessmentAttemptQuestions)
            .where(inArray(studentLearningAssessmentAttemptQuestions.attemptId, attemptIds));
          await db.delete(studentLearningAssessmentAttempts)
            .where(inArray(studentLearningAssessmentAttempts.id, attemptIds));
        }
        await db.delete(auditLogs).where(inArray(auditLogs.entityId, ids));
        await db.delete(courseLearningAssessmentQuestions)
          .where(inArray(courseLearningAssessmentQuestions.assessmentId, ids));
        await db.delete(courseLearningAssessments)
          .where(inArray(courseLearningAssessments.id, ids));
      }
      await db.delete(privateMediaAssets).where(eq(privateMediaAssets.id, uiAssetId));
      await db.delete(studentEnrollments).where(and(
        eq(studentEnrollments.studentUserId, users.other),
        eq(studentEnrollments.courseId, uiCourseId),
      ));
      await db.delete(auditLogs).where(and(
        eq(auditLogs.entityType, "COURSE"), eq(auditLogs.entityId, uiCourseId),
      ));
      await db.delete(supervisionGrants).where(eq(supervisionGrants.courseId, uiCourseId));
      await db.delete(courses).where(eq(courses.id, uiCourseId));
    }
  });

  test("independent educator assessment lifecycle serializes enrollment with affiliation revocation", async ({ page }) => {
    test.setTimeout(90_000);
    const independentCourseId = randomUUID();
    const profileId = randomUUID();
    const affiliationId = randomUUID();
    const assetId = randomUUID();
    let assessmentId: string | null = null;
    let browserAssessmentId: string | null = null;
    await db.insert(independentEducatorProfiles).values({
      id: profileId, userId: users.student, displayName: "همکار آزمون",
    });
    await db.insert(educatorInstituteAffiliations).values({
      id: affiliationId, educatorProfileId: profileId, instituteId,
      requestedByUserId: users.student, clientRequestId: randomUUID(),
      displayNameSnapshot: "همکار آزمون",
      statement: "همکاری آموزشی برای آزمون یک دورهٔ آزمایشی.",
      status: "approved", reviewedByUserId: users.institute,
      reviewedAt: new Date(), decisionReason: "همکاری برای آزمون پذیرفته شد.",
    });
    await db.insert(courses).values({
      id: independentCourseId, ownerType: "independent_educator",
      independentEducatorProfileId: profileId, providerId: null,
      responsibleInstituteId: instituteId, title: "دورهٔ همکار مستقل",
      createdByProviderUserId: users.student, clientRequestId: randomUUID(),
    });
    await db.insert(supervisionGrants).values({
      courseId: independentCourseId, ownerType: "independent_educator",
      independentEducatorProfileId: profileId, providerId: null, instituteId,
      status: "approved", requestedByProviderUserId: users.student,
      approvedByInstituteUserId: users.institute, approvedAt: new Date(),
    });
    await db.insert(privateMediaAssets).values({
      id: assetId, courseId: independentCourseId, title: "درس آماده",
      objectKey: `${independentCourseId}/${assetId}.mp4`,
    });
    // Exercise the mixed-role case: course owner is also an institute member,
    // and must still be unable to review their own practice question.
    await db.insert(memberships).values({
      userId: users.student, role: "institute", instituteId,
    });

    try {
      const educator = await client("student");
      const instituteClient = await client("institute");
      const selfReviewClient = await client("student");
      const other = await client("other");
      const path = `/api/independent-educator/courses/${independentCourseId}/assessments`;
      expect((await educator.get(path)).status()).toBe(200);
      expect((await other.get(path)).status()).toBe(404);
      expect((await post(other,
        `/api/independent-educator/courses/${independentCourseId}/publication`,
        { action: "publish" })).status()).toBe(404);
      const created = await post(educator, path, {
        title: "ارزیابی همکار مستقل", instructions: "به پرسش پاسخ دهید.",
        questionCount: 1, requiredCorrectCount: 1,
        questions: [{
          prompt: "کدام گزینه برای ارزیابی این درس درست است؟",
          options: ["پاسخ درست", "گزینهٔ دوم", "گزینهٔ سوم", "گزینهٔ چهارم"],
          correctOption: 0, lessonAssetId: assetId,
        }],
      });
      expect(created.status()).toBe(201);
      const createdBody = await created.json();
      assessmentId = createdBody.assessmentId;
      expect(createdBody).toMatchObject({ reviewStatus: "pending" });
      expect((await instituteClient.get(
        `/api/institute/courses/${independentCourseId}/assessments`,
      )).status()).toBe(200);
      const decision = await post(instituteClient,
        `/api/institute/courses/${independentCourseId}/assessments/${assessmentId}`, {
          action: "approve", reason: "متن، کلید و درس مرتبط بررسی شد.",
        });
      expect(decision.status()).toBe(200);
      expect(await decision.json()).toMatchObject({ reviewStatus: "approved" });

      const educatorCookie = await serializeSignedCookie(
        "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: educatorCookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      const educatorViewport = page.viewportSize();
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto(`http://localhost:3000/account/independent-educator/courses/${independentCourseId}/assessments`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
      if (educatorViewport) await page.setViewportSize(educatorViewport);
      await expect(page.getByRole("heading", { name: "ساخت ارزیابی تازه" })).toBeVisible();
      await page.getByLabel("عنوان ارزیابی").fill("ارزیابی مرورگر همکار مستقل");
      await page.getByLabel("دستورالعمل").fill("پرسش را با توجه به محتوای درس پاسخ دهید.");
      await page.getByLabel("تعداد پرسش در هر تلاش").fill("1");
      await page.getByLabel("حداقل پاسخ درست برای تکمیل").fill("1");
      await page.getByLabel("متن پرسش").fill("کدام گزینه محتوای درس را درست بیان می‌کند؟");
      await page.getByLabel("گزینهٔ ۱").fill("پاسخ معتبر درس");
      await page.getByLabel("گزینهٔ ۲").fill("پاسخ جایگزین دوم");
      await page.getByLabel("گزینهٔ ۳").fill("پاسخ جایگزین سوم");
      await page.getByLabel("گزینهٔ ۴").fill("پاسخ جایگزین چهارم");
      await page.getByLabel("گزینهٔ 1 پاسخ درست است").check();
      await page.getByLabel("ویدئوی درس برای بازبینی در صورت پاسخ نادرست").selectOption(assetId);
      const browserCreate = page.waitForResponse((response) =>
        response.url().endsWith(`/api/independent-educator/courses/${independentCourseId}/assessments`) &&
        response.request().method() === "POST",
      );
      await page.getByRole("button", { name: "ثبت و ارسال برای بازبینی مؤسسه" }).click();
      const browserCreateResponse = await browserCreate;
      expect(browserCreateResponse.status()).toBe(201);
      const [browserAssessment] = await db.select({ id: courseLearningAssessments.id })
        .from(courseLearningAssessments).where(and(
          eq(courseLearningAssessments.courseId, independentCourseId),
          eq(courseLearningAssessments.title, "ارزیابی مرورگر همکار مستقل"),
        ));
      expect(browserAssessment).toBeDefined();
      browserAssessmentId = browserAssessment!.id;
      await expect(page.getByText("ارزیابی مرورگر همکار مستقل")).toBeVisible();
      await expect(page.getByText("در انتظار بازبینی مؤسسه")).toBeVisible();

      await page.context().clearCookies();
      const browserInstituteCookie = await serializeSignedCookie(
        "better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: browserInstituteCookie.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto(`http://localhost:3000/institute/courses/${independentCourseId}/assessments`);
      const reviewCard = page.locator(`#assessment-${browserAssessmentId}`);
      await expect(reviewCard.getByRole("heading", { name: "ارزیابی مرورگر همکار مستقل" })).toBeVisible();
      await expect(reviewCard.getByText("پاسخ معتبر درس — پاسخ درست اعلام‌شده")).toBeVisible();
      await reviewCard.getByLabel("دلیل تصمیم مستقل مؤسسه (حداقل ۱۵ نویسه)")
        .fill("متن و کلید پاسخ با محتوای درس بررسی شد.");
      const browserDecision = page.waitForResponse((response) =>
        response.url().endsWith(`/api/institute/courses/${independentCourseId}/assessments/${browserAssessmentId}`) &&
        response.request().method() === "POST",
      );
      await reviewCard.getByRole("button", { name: "تأیید ارزیابی" }).click();
      expect((await browserDecision).status()).toBe(200);
      await expect(reviewCard.getByText("تأییدشده")).toBeVisible();

      const practicePath = `/api/independent-educator/courses/${independentCourseId}/practice`;
      const practiceCreated = await post(educator, practicePath, {
        learningConceptId: "math.percent.v1",
        prompt: "کدام گزینه درصد یک‌چهارم را نشان می‌دهد؟",
        options: ["۲۵ درصد", "۵۰ درصد", "۷۵ درصد", "۱۰۰ درصد"],
        correctOption: 0,
      });
      expect(practiceCreated.status()).toBe(201);
      expect((await educator.get(practicePath)).status()).toBe(200);
      const practiceReviewPath = `/api/institute/courses/${independentCourseId}/practice`;
      expect((await selfReviewClient.get(practiceReviewPath)).status()).toBe(404);
      expect((await post(selfReviewClient, practiceReviewPath, {
        action: "approve", reason: "نباید مالک خودش تصمیم بازبینی بگیرد.",
      })).status()).toBe(404);
      const pendingPractice = await instituteClient.get(practiceReviewPath);
      expect(pendingPractice.status()).toBe(200);
      expect((await pendingPractice.json()).question).toMatchObject({
        reviewStatus: "pending", correctOption: 0,
      });
      const practiceDecision = await post(instituteClient, practiceReviewPath, {
        action: "approve", reason: "پرسش و پاسخ درست برای این درس بررسی شد.",
      });
      expect(practiceDecision.status()).toBe(200);
      expect(await practiceDecision.json()).toMatchObject({ reviewStatus: "approved" });
      const practicePage = await educator.get(
        `/account/independent-educator/courses/${independentCourseId}/practice`,
      );
      expect(practicePage.status()).toBe(200);
      expect(await practicePage.text()).toContain("کدام گزینه درصد یک‌چهارم را نشان می‌دهد؟");
      const educatorAssessmentPage = await educator.get(
        `/account/independent-educator/courses/${independentCourseId}/assessments`,
      );
      expect(educatorAssessmentPage.status()).toBe(200);
      expect(await educatorAssessmentPage.text()).toContain("ارزیابی همکار مستقل");
      const publication = await post(educator,
        `/api/independent-educator/courses/${independentCourseId}/publication`,
        { action: "publish" });
      expect(publication.status()).toBe(200);
      expect(await publication.json()).toMatchObject({
        courseId: independentCourseId, publicationStatus: "published", replayed: false,
      });
      const catalog = await other.get(
        `/api/student/courses?q=${encodeURIComponent("دورهٔ همکار مستقل")}`,
      );
      expect(catalog.status()).toBe(200);
      expect((await catalog.json()).courses).toEqual(expect.arrayContaining([
        expect.objectContaining({
          courseId: independentCourseId, title: "دورهٔ همکار مستقل",
          ownerType: "independent_educator",
        }),
      ]));
      const enrollPath = `/api/student/courses/${independentCourseId}/enroll`;
      const [enrollment, affiliationRevocation] = await Promise.all([
        post(other, enrollPath, {}),
        post(instituteClient, `/api/institute/educators/${affiliationId}/decision`, {
          action: "revoke", reason: "پایان همکاری برای آزمون هم‌زمان ثبت شد.",
        }),
      ]);
      expect(enrollment.status()).toBe(201);
      expect(await enrollment.json()).toMatchObject({
        courseId: independentCourseId, enrolled: true, replayed: false, free: true,
      });
      expect(affiliationRevocation.status()).toBe(200);
      const [transferredCourse] = await db.select().from(courses)
        .where(eq(courses.id, independentCourseId));
      expect(transferredCourse?.ownerType).toBe("institute");
      const studentPractice = await other.get(`/api/student/courses/${independentCourseId}/practice`);
      expect(studentPractice.status()).toBe(200);
      const studentPracticeBody = (await studentPractice.json()).practice;
      expect(studentPracticeBody).toMatchObject({
        prompt: "کدام گزینه درصد یک‌چهارم را نشان می‌دهد؟",
      });
      expect(studentPracticeBody).not.toHaveProperty("correctOption");
      await educator.dispose();
      await instituteClient.dispose();
      await other.dispose();
      await selfReviewClient.dispose();
    } finally {
      const storedAssessments = await db.select({ id: courseLearningAssessments.id })
        .from(courseLearningAssessments)
        .where(eq(courseLearningAssessments.courseId, independentCourseId));
      const cleanupAssessmentIds = [...new Set([
        assessmentId, browserAssessmentId, ...storedAssessments.map((assessment) => assessment.id),
      ].filter((id): id is string => Boolean(id)))];
      if (cleanupAssessmentIds.length > 0) {
        await db.delete(auditLogs).where(inArray(auditLogs.entityId, cleanupAssessmentIds));
        await db.delete(courseLearningAssessmentQuestions)
          .where(inArray(courseLearningAssessmentQuestions.assessmentId, cleanupAssessmentIds));
        await db.delete(courseLearningAssessments)
          .where(inArray(courseLearningAssessments.id, cleanupAssessmentIds));
      }
      await db.delete(privateMediaAssets).where(eq(privateMediaAssets.id, assetId));
      await db.delete(auditLogs).where(and(
        eq(auditLogs.entityType, "PRACTICE"), eq(auditLogs.entityId, independentCourseId),
      ));
      await db.delete(coursePracticeQuestions)
        .where(eq(coursePracticeQuestions.courseId, independentCourseId));
      await db.delete(studentEnrollments)
        .where(and(eq(studentEnrollments.courseId, independentCourseId),
          eq(studentEnrollments.studentUserId, users.other)));
      await db.delete(courseOwnershipEvents)
        .where(eq(courseOwnershipEvents.courseId, independentCourseId));
      await db.delete(auditLogs).where(and(
        eq(auditLogs.entityType, "COURSE"),
        eq(auditLogs.entityId, independentCourseId),
      ));
      await db.delete(memberships).where(and(
        eq(memberships.userId, users.student), eq(memberships.role, "institute"),
        eq(memberships.instituteId, instituteId),
      ));
      await db.delete(supervisionGrants).where(eq(supervisionGrants.courseId, independentCourseId));
      await db.delete(courses).where(eq(courses.id, independentCourseId));
      await db.delete(educatorInstituteAffiliationEvents)
        .where(eq(educatorInstituteAffiliationEvents.affiliationId, affiliationId));
      await db.delete(auditLogs).where(and(
        eq(auditLogs.entityType, "EDUCATOR_AFFILIATION"),
        eq(auditLogs.entityId, affiliationId),
      ));
      await db.delete(educatorInstituteAffiliations).where(eq(educatorInstituteAffiliations.id, affiliationId));
      await db.delete(independentEducatorProfiles).where(eq(independentEducatorProfiles.id, profileId));
    }
  });

  test("hides answer keys, serializes starts, and requires lesson review before retry", async () => {
    const student = await client("student");
    const other = await client("other");
    const institute = await client("institute");
    const provider = await client("provider");
    const anonymous = await request.newContext({ baseURL: "http://localhost:3000" });
    expect((await anonymous.get(listPath)).status()).toBe(401);
    expect((await student.post(`${basePath}/attempts`, { data: {} })).status()).toBe(403);
    const listed = await student.get(listPath);
    expect(listed.status()).toBe(200);
    expect((await listed.json()).assessments).toHaveLength(1);

    const instituteHome = await institute.get("/institute");
    expect(instituteHome.status()).toBe(200);
    const instituteHomeHtml = await instituteHome.text();
    expect(instituteHomeHtml).toMatch(/تأییدشده:(?: <!-- -->)۱/);
    expect(instituteHomeHtml).toMatch(/ثبت‌نام فعال:(?: <!-- -->)۲/);
    expect(instituteHomeHtml).not.toContain(`${users.student}@assessment.example.test`);
    expect(instituteHomeHtml).not.toContain(`${users.browserStudent}@assessment.example.test`);
    expect(instituteHomeHtml).toContain("مشاهدهٔ ارزیابی‌های یادگیری");
    const instituteCourses = await institute.get("/institute/courses");
    expect(instituteCourses.status()).toBe(200);
    const instituteCoursesHtml = await instituteCourses.text();
    expect(instituteCoursesHtml).toContain("دوره ارزیابی یادگیری");
    expect(instituteCoursesHtml).toContain(
      `/institute/courses/${courseId}/assessments`,
    );
    expect((await student.get("/institute/courses")).status()).toBe(404);
    const instituteAssessmentQueue = await institute.get("/institute/assessments");
    expect(instituteAssessmentQueue.status()).toBe(200);
    const queueHtml = await instituteAssessmentQueue.text();
    expect(queueHtml).toContain("سؤال‌های تمرینی");
    expect(queueHtml).toContain("سؤال تمرینی در انتظار بررسی نیست.");
    expect(queueHtml).toContain("ارزیابی‌های یادگیری");
    expect(queueHtml).toContain("ارزیابی یادگیری در انتظار بررسی نیست.");
    expect(queueHtml).not.toContain("پرسش خصوصی ارزیابی در انتظار بازبینی چیست؟");
    expect(queueHtml).not.toContain("پرسش تمرینی در انتظار بازبینی برای آزمون؟");
    expect((await student.get("/institute/assessments")).status()).toBe(404);
    const instituteProfile = await institute.get("/institute/profile");
    expect(instituteProfile.status()).toBe(200);
    const instituteProfileHtml = await instituteProfile.text();
    expect(instituteProfileHtml).toContain("assessment institute");
    expect(instituteProfileHtml).not.toContain("test/assessment-institute");
    expect((await student.get("/institute/profile")).status()).toBe(404);
    const instituteLearning = await institute.get("/institute/learning");
    expect(instituteLearning.status()).toBe(200);
    const instituteLearningHtml = await instituteLearning.text();
    expect(instituteLearningHtml).toContain("آمادگی آموزشی دوره‌ها");
    expect(instituteLearningHtml).not.toContain("پرسش خصوصی ارزیابی در انتظار بازبینی چیست؟");
    expect((await student.get("/institute/learning")).status()).toBe(404);

    const providerHome = await provider.get("/provider");
    expect(providerHome.status()).toBe(200);
    const providerHomeHtml = await providerHome.text();
    expect(providerHomeHtml).toContain("ارزیابی‌های یادگیری");
    expect(providerHomeHtml).toContain("تأییدشده");
    expect(providerHomeHtml).toMatch(/ثبت‌نام فعال:(?: <!-- -->)۲/);
    expect(providerHomeHtml).toContain(`/provider/courses/${courseId}/assessments`);
    expect(providerHomeHtml).toContain('href="/provider/courses"');
    expect(providerHomeHtml).not.toContain(`${users.student}@assessment.example.test`);
    expect(providerHomeHtml).not.toContain(`${users.browserStudent}@assessment.example.test`);
    expect(providerHomeHtml).not.toContain("کدام گزینه پاسخ درست پرسش 1 است؟");
    const providerCourses = await provider.get("/provider/courses");
    expect(providerCourses.status()).toBe(200);
    expect(await providerCourses.text()).toContain("دوره ارزیابی یادگیری");
    const providerAssessments = await provider.get("/provider/assessments");
    expect(providerAssessments.status()).toBe(200);
    const providerAssessmentsHtml = await providerAssessments.text();
    expect(providerAssessmentsHtml).toContain("ارزیابی فصل");
    expect(providerAssessmentsHtml).toContain("تأییدشده");
    expect(providerAssessmentsHtml).not.toContain("کدام گزینه پاسخ درست پرسش 1 است؟");
    const providerProfile = await provider.get("/provider/profile");
    expect(providerProfile.status()).toBe(200);
    const providerProfileHtml = await providerProfile.text();
    expect(providerProfileHtml).toContain("assessment provider");
    expect(providerProfileHtml).not.toContain("test/assessment-provider");
    const providerLearning = await provider.get("/provider/learning");
    expect(providerLearning.status()).toBe(200);
    const providerLearningHtml = await providerLearning.text();
    expect(providerLearningHtml).toContain("آمادگی آموزشی دوره‌ها");
    expect(providerLearningHtml).not.toContain("پرسش خصوصی ارزیابی در انتظار بازبینی چیست؟");
    expect((await student.get("/provider/courses")).status()).toBe(404);
    expect((await student.get("/provider/assessments")).status()).toBe(404);
    expect((await student.get("/provider/profile")).status()).toBe(404);
    expect((await student.get("/provider/learning")).status()).toBe(404);
    const providerAccount = await provider.get("/account");
    const providerAccountHtml = await providerAccount.text();
    expect(providerAccountHtml).toContain('href="/provider/profile"');
    expect(providerAccountHtml).toContain('href="/provider/learning"');
    expect(providerAccountHtml).not.toContain('href="/institute"');

    const starts = await Promise.all([
      post(student, `${basePath}/attempts`, {}),
      post(student, `${basePath}/attempts`, {}),
    ]);
    expect(starts.every((response) => response.status() === 200 || response.status() === 201)).toBe(true);
    const startBodies = await Promise.all(starts.map((response) => response.json()));
    expect(new Set(startBodies.map((body) => body.attemptId)).size).toBe(1);
    const attemptId = startBodies[0].attemptId as string;

    const attemptResponse = await student.get(`${basePath}/attempts/${attemptId}`);
    expect(attemptResponse.status()).toBe(200);
    const attempt = (await attemptResponse.json()).attempt;
    expect(attempt.questions).toHaveLength(2);
    expect(JSON.stringify(attempt)).not.toContain("correctOption");
    expect(JSON.stringify(attempt)).not.toContain('"correct"');
    expect((await other.get(`${basePath}/attempts/${attemptId}`)).status()).toBe(404);

    const answers = Object.fromEntries(attempt.questions.map((item: { questionId: string }) =>
      [item.questionId, 1]));
    const submissions = await Promise.all([
      post(student, `${basePath}/attempts/${attemptId}`, { answers }),
      post(student, `${basePath}/attempts/${attemptId}`, { answers }),
    ]);
    expect(submissions.map((response) => response.status())).toEqual([201, 201]);
    const results = await Promise.all(submissions.map((response) => response.json()));
    expect(results.map((result) => result.replayed).sort()).toEqual([false, true]);
    expect(results[0]).toMatchObject({ outcome: "needs_review", correctCount: 0, questionCount: 2 });
    expect(results[1]).toMatchObject({
      attemptId, outcome: results[0].outcome, correctCount: results[0].correctCount,
      questionCount: results[0].questionCount, submittedAt: results[0].submittedAt,
    });
    const result = results[0];
    expect(result).toMatchObject({ outcome: "needs_review", correctCount: 0, questionCount: 2 });
    expect(JSON.stringify(result)).not.toContain("correctOption");

    const growth = await student.get("/student/growth");
    expect(growth.status()).toBe(200);
    const growthHtml = await growth.text();
    expect(growthHtml).toContain("ارزیابی فصل");
    expect(growthHtml).toContain("۰٪");
    expect(growthHtml).toContain("برای مقایسه هنوز دو تلاش قابل‌مقایسه ثبت نشده است.");
    expect(growthHtml).not.toContain("مقایسهٔ نتیجهٔ اول و آخر");
    const otherGrowth = await other.get("/student/growth");
    expect(otherGrowth.status()).toBe(200);
    expect(await otherGrowth.text()).not.toContain("ارزیابی فصل");

    // A real submitted attempt must not be projected into either institute
    // enrollment view, even as a bare ID, title or submission timestamp.
    const [enrollment] = await db.select({ id: studentEnrollments.id })
      .from(studentEnrollments).where(and(
        eq(studentEnrollments.courseId, courseId),
        eq(studentEnrollments.studentUserId, users.student),
      ));
    const [storedAttempt] = await db.select({ status: studentLearningAssessmentAttempts.status })
      .from(studentLearningAssessmentAttempts).where(eq(studentLearningAssessmentAttempts.id, attemptId));
    expect(storedAttempt.status).toBe("submitted");
    const profile = await getInstituteEnrollmentProfile(users.institute, [instituteId], enrollment.id);
    expect(profile?.growth).toBeTruthy();
    expect(profile?.growth?.activities.every((activity) => activity.kind === "video")).toBe(true);
    expect(JSON.stringify(profile)).not.toContain(attemptId);
    expect(JSON.stringify(profile)).not.toContain("ارزیابی فصل");
    for (const path of [
      "/institute/students/enrollments/" + enrollment.id,
      "/institute/learning?enrollmentId=" + enrollment.id,
    ]) {
      const response = await institute.get(path);
      expect(response.status()).toBe(200);
      const html = await response.text();
      expect(html).not.toContain(attemptId);
      expect(html).not.toContain("ارزیابی فصل");
      expect(html).not.toContain("ارسال ارزیابی یادگیری");
    }

    const submittedAttempt = (await (await student.get(
      `${basePath}/attempts/${attemptId}`)).json()).attempt;
    expect(submittedAttempt.missedLessonAssetIds).toHaveLength(2);
    const blocked = await post(student, `${basePath}/attempts`, {});
    expect(blocked.status()).toBe(200);
    const blockedBody = await blocked.json();
    expect(blockedBody.reviewRequired).toBe(true);
    for (const lessonAssetId of blockedBody.outstandingLessonAssetIds as string[]) {
      const response = await post(student,
        `${basePath}/attempts/${attemptId}/lesson-reviews`, { lessonAssetId });
      expect(response.status()).toBe(201);
    }
    const retried = await post(student, `${basePath}/attempts`, {});
    expect(retried.status()).toBe(201);
    const retry = await retried.json() as { attemptId: string; attemptNumber: number };
    expect(retry.attemptNumber).toBe(2);
    const second = (await (await student.get(`${basePath}/attempts/${retry.attemptId}`)).json()).attempt;
    const secondIds = second.questions.map((question: { questionId: string }) => question.questionId) as string[];
    const firstIds = attempt.questions.map((question: { questionId: string }) => question.questionId) as string[];
    const comparisonExpected = [...firstIds].sort().join(",") === [...secondIds].sort().join(",");
    expect((await post(student, `${basePath}/attempts/${retry.attemptId}`, {
      answers: Object.fromEntries(secondIds.map((id) => [id, 0])),
    })).status()).toBe(201);
    const updatedGrowth = await student.get("/student/growth");
    expect(updatedGrowth.status()).toBe(200);
    const updatedGrowthHtml = await updatedGrowth.text();
    expect(updatedGrowthHtml.replaceAll("<!-- -->", "")).toContain("تلاش ۲");
    if (comparisonExpected) {
      expect(updatedGrowthHtml).toContain("مقایسهٔ نتیجهٔ اول و آخر");
      expect(updatedGrowthHtml).toContain("افزایش · ۱۰۰ واحد درصد");
    } else {
      expect(updatedGrowthHtml).not.toContain("مقایسهٔ نتیجهٔ اول و آخر");
      expect(updatedGrowthHtml).toContain("تلاش اول و آخر با سؤال‌های یکسان ثبت نشده‌اند");
    }
    for (const id of [...firstIds, ...secondIds]) expect(updatedGrowthHtml).not.toContain(id);
    expect(await (await other.get("/student/growth")).text()).not.toContain("ارزیابی فصل");
    await anonymous.dispose();
    await other.dispose();
    await institute.dispose();
    await provider.dispose();
    await student.dispose();
  });

  test("learning assessment submission serializes with enrollment cancellation", async () => {
    const other = await client("other");
    await db.insert(studentEnrollments).values({
      studentUserId: users.other, courseId, status: "active",
    });
    const started = await post(other, `${basePath}/attempts`, {});
    expect(started.status()).toBe(201);
    const attemptId = (await started.json()).attemptId as string;
    const attemptResponse = await other.get(`${basePath}/attempts/${attemptId}`);
    expect(attemptResponse.status()).toBe(200);
    const questions = (await attemptResponse.json()).attempt.questions as Array<{
      questionId: string;
    }>;
    const answers = Object.fromEntries(questions.map((question) => [question.questionId, 0]));

    const [submitted, cancelled] = await Promise.all([
      post(other, `${basePath}/attempts/${attemptId}`, { answers }),
      post(other, `/api/student/courses/${courseId}/cancel`, {}),
    ]);
    expect([201, 404]).toContain(submitted.status());
    expect(cancelled.status()).toBe(200);
    const [afterRace] = await db.select({
      status: studentLearningAssessmentAttempts.status,
      outcome: studentLearningAssessmentAttempts.outcome,
    }).from(studentLearningAssessmentAttempts).where(and(
      eq(studentLearningAssessmentAttempts.id, attemptId),
      eq(studentLearningAssessmentAttempts.studentUserId, users.other),
    ));
    expect(submitted.status() === 201).toBe(afterRace?.status === "submitted");
    expect((await post(other, `${basePath}/attempts/${attemptId}`, { answers }))
      .status()).toBe(404);
    const [afterRetry] = await db.select({
      status: studentLearningAssessmentAttempts.status,
      outcome: studentLearningAssessmentAttempts.outcome,
    }).from(studentLearningAssessmentAttempts).where(and(
      eq(studentLearningAssessmentAttempts.id, attemptId),
      eq(studentLearningAssessmentAttempts.studentUserId, users.other),
    ));
    expect(afterRetry).toEqual(afterRace);
    expect((await other.get(listPath)).status()).toBe(404);
    expect((await other.get(`${basePath}/attempts/${attemptId}`)).status()).toBe(404);
    const growthAfterCancellation = await other.get("/student/growth");
    expect(growthAfterCancellation.status()).toBe(200);
    const cancelledGrowthHtml = await growthAfterCancellation.text();
    expect(cancelledGrowthHtml).not.toContain("ارزیابی فصل");
    expect(cancelledGrowthHtml).not.toContain(`/student/courses/${courseId}`);
    await other.dispose();
  });
  test("institute exam freezes its explicit threshold per attempt and shows only the student's outcome", async ({ page }) => {
    const cookie = (await serializeSignedCookie(
      "better-auth.session_token", tokens.browserStudent, process.env.BETTER_AUTH_SECRET!,
    )).split(";")[0];
    const separator = cookie.indexOf("=");
    await page.context().addCookies([{
      name: cookie.slice(0, separator), value: cookie.slice(separator + 1), url: "http://localhost:3000",
    }]);
    const learner = await client("browserStudent");
    const wrongLearner = await client("student");
    const root = `/api/student/exams/${instituteExamId}/attempts`;
    try {
      await page.goto(`http://localhost:3000/student/exams/${instituteExamId}`);
      await expect(page.getByText(/حدنصاب: ۱ پاسخ درست/)).toBeVisible();
      const started = await post(learner, root, {});
      expect(started.status()).toBe(201);
      const { attemptId } = await started.json() as { attemptId: string };
      const path = `${root}/${attemptId}`;
      const [snapshot] = await db.select({ threshold: assessmentExamAttempts.passingCorrectCount })
        .from(assessmentExamAttempts).where(eq(assessmentExamAttempts.id, attemptId));
      expect(snapshot.threshold).toBe(1);
      const active = await learner.get(path);
      expect(active.status()).toBe(200);
      const detail = await active.json() as { questions: Array<{ id: string }> };
      expect(detail).not.toHaveProperty("passingThreshold");
      expect(JSON.stringify(detail)).not.toContain("correctOption");
      expect((await wrongLearner.get(path)).status()).toBe(404);
      const saved = await learner.patch(`${path}/answers`, {
        headers: { Origin: "http://localhost:3000" },
        data: { answers: [{ questionId: detail.questions[0].id, selectedOption: 0 }] },
      });
      expect(saved.status()).toBe(200);
      const submitted = await post(learner, path, {});
      expect(submitted.status()).toBe(200);
      expect(await submitted.json()).toMatchObject({ passingThreshold: { minCorrectCount: 1, met: true } });
      await page.goto(`http://localhost:3000/student/exams/${instituteExamId}/attempt/${attemptId}`);
      await expect(page.getByText(/حدنصاب را کسب کردی/)).toBeVisible();
      await expect(db.update(assessmentExamAttempts).set({ passingCorrectCount: null })
        .where(eq(assessmentExamAttempts.id, attemptId))).rejects.toThrow();
      expect(await (await learner.get(path)).json()).toMatchObject({ passingThreshold: { minCorrectCount: 1, met: true } });

      const wrongStart = await post(wrongLearner, root, {});
      expect(wrongStart.status()).toBe(201);
      const { attemptId: wrongId } = await wrongStart.json() as { attemptId: string };
      const wrongPath = `${root}/${wrongId}`;
      const wrongDetails = await (await wrongLearner.get(wrongPath)).json() as { questions: Array<{ id: string }> };
      expect((await wrongLearner.patch(`${wrongPath}/answers`, {
        headers: { Origin: "http://localhost:3000" },
        data: { answers: [{ questionId: wrongDetails.questions[0].id, selectedOption: 1 }] },
      })).status()).toBe(200);
      const below = await post(wrongLearner, wrongPath, {});
      expect(below.status()).toBe(200);
      expect(await below.json()).toMatchObject({ passingThreshold: { minCorrectCount: 1, met: false } });
    } finally { await learner.dispose(); await wrongLearner.dispose(); }
  });

});

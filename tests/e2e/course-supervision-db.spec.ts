import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { getDb } from "../../src/db";
import { getInstituteCourseDetail } from "../../src/server/institute/course-detail";
import { getInstituteDashboardCourses } from "../../src/server/institute/dashboard";
import {
  auditLogs, courses, memberships, session, supervisionEvents, supervisionGrants,
  user, verifiedEntities,
} from "../../src/db/schema";

test.describe.configure({ mode: "serial" });

test.describe("course-scoped provider requests and independent institute decisions", () => {
  const db = getDb();
  const users = {
    admin: randomUUID(), provider: randomUUID(), institute: randomUUID(),
    otherProvider: randomUUID(), otherInstitute: randomUUID(), dual: randomUUID(),
  };
  const tokens = {
    provider: randomUUID(), institute: randomUUID(), otherProvider: randomUUID(),
    otherInstitute: randomUUID(), dual: randomUUID(), admin: randomUUID(),
  };
  const scopes = {
    provider: randomUUID(), institute: randomUUID(),
    otherProvider: randomUUID(), otherInstitute: randomUUID(),
  };
  const requestId = randomUUID();
  const requestIdB = randomUUID();
  const courseIds: string[] = [];
  const requestBody = {
    providerId: scopes.provider,
    responsibleInstituteId: scopes.institute,
    title: "دوره آزمایشی نظارت مستقل دنا",
    clientRequestId: requestId,
  };

  async function client(as?: keyof typeof tokens): Promise<APIRequestContext> {
    const cookie = as ? await serializeSignedCookie(
      "better-auth.session_token", tokens[as], process.env.BETTER_AUTH_SECRET!,
    ) : undefined;
    return request.newContext({
      baseURL: "http://localhost:3000",
      extraHTTPHeaders: cookie ? { Cookie: cookie.split(";")[0] } : {},
    });
  }
  const create = (ctx: APIRequestContext, body: object) =>
    ctx.post("/api/provider/courses", {
      data: body, headers: { Origin: "http://localhost:3000" },
    });
  const decide = (ctx: APIRequestContext, courseId: string, body: object) =>
    ctx.post(`/api/institute/supervision/${courseId}/decision`, {
      data: body, headers: { Origin: "http://localhost:3000" },
    });
  const authorized = (ctx: APIRequestContext, courseId: string) =>
    ctx.get(`/api/courses/${courseId}/authorization`);

  test.beforeAll(async () => {
    const expiresAt = new Date(Date.now() + 3_600_000);
    await db.insert(user).values(Object.entries(users).map(([name, id]) => ({
      id, name, email: `${id}@example.test`,
    })));
    await db.insert(verifiedEntities).values([
      { id: scopes.provider, role: "provider", name: "provider A",
        evidenceReference: "integration/provider-a", verifiedByUserId: users.admin },
      { id: scopes.institute, role: "institute", name: "institute A",
        evidenceReference: "integration/institute-a", verifiedByUserId: users.admin },
      { id: scopes.otherProvider, role: "provider", name: "provider B",
        evidenceReference: "integration/provider-b", verifiedByUserId: users.admin },
      { id: scopes.otherInstitute, role: "institute", name: "institute B",
        evidenceReference: "integration/institute-b", verifiedByUserId: users.admin },
    ]);
    await db.insert(memberships).values([
      { userId: users.admin, role: "admin" },
      { userId: users.provider, role: "provider", providerId: scopes.provider },
      { userId: users.institute, role: "institute", instituteId: scopes.institute },
      { userId: users.otherProvider, role: "provider", providerId: scopes.otherProvider },
      { userId: users.otherInstitute, role: "institute", instituteId: scopes.otherInstitute },
      { userId: users.dual, role: "provider", providerId: scopes.provider },
      { userId: users.dual, role: "institute", instituteId: scopes.institute },
    ]);
    await db.insert(session).values(
      Object.entries(tokens).map(([name, token]) => ({
        userId: users[name as keyof typeof users], token, expiresAt,
      })),
    );
  });

  test.afterAll(async () => {
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, Object.values(users)));
    if (courseIds.length) {
      await db.delete(supervisionEvents).where(
        inArray(supervisionEvents.courseId, courseIds));
      await db.delete(supervisionGrants).where(
        inArray(supervisionGrants.courseId, courseIds));
      await db.delete(courses).where(inArray(courses.id, courseIds));
    }
    await db.delete(memberships).where(
      inArray(memberships.userId, Object.values(users)));
    await db.delete(verifiedEntities).where(
      inArray(verifiedEntities.id, Object.values(scopes)));
    await db.delete(user).where(inArray(user.id, Object.values(users)));
  });

  test("only active, verified provider scopes can request an independent institute", async () => {
    const anonymous = await client();
    expect((await anonymous.get("/api/provider/courses")).status()).toBe(401);
    expect((await anonymous.get("/api/institute/supervision")).status()).toBe(401);
    const noSessionHome = await anonymous.get("/provider", { maxRedirects: 0 });
    expect(noSessionHome.status()).toBe(307);
    expect(noSessionHome.headers().location).toBe("/login");
    const noSessionDetail = await anonymous.get(
      `/provider/courses/${randomUUID()}`, { maxRedirects: 0 },
    );
    expect(noSessionDetail.status()).toBe(307);
    expect((await anonymous.get(
      `/api/provider/courses/${randomUUID()}/overview`,
    )).status()).toBe(401);
    const anonymousInstitute = await anonymous.get("/institute", { maxRedirects: 0 });
    expect(anonymousInstitute.status()).toBe(307);
    expect(anonymousInstitute.headers().location).toBe("/institute/demo");
    expect((await anonymous.get(
      `/api/institute/courses/${randomUUID()}/overview`,
    )).status()).toBe(401);
    expect((await anonymous.get(
      `/institute/courses/${randomUUID()}`, { maxRedirects: 0 },
    )).status()).toBe(307);
    await anonymous.dispose();

    const provider = await client("provider");
    expect((await provider.get("/api/institute/supervision")).status()).toBe(403);
    expect((await provider.get("/institute")).status()).toBe(404);
    expect((await provider.get(
      `/api/institute/courses/${randomUUID()}/overview`,
    )).status()).toBe(403);
    expect((await create(provider, {
      ...requestBody, providerId: scopes.otherProvider,
    })).status()).toBe(403);
    expect((await create(provider, {
      ...requestBody, responsibleInstituteId: randomUUID(),
    })).status()).toBe(404);
    expect((await create(provider, {
      ...requestBody, status: "approved",
    })).status()).toBe(400);
    expect((await provider.post("/api/provider/courses", {
      data: requestBody, headers: { Origin: "https://attacker.invalid" },
    })).status()).toBe(403);

    const admin = await client("admin");
    expect((await create(admin, requestBody)).status()).toBe(403);
    expect((await admin.get("/api/institute/supervision")).status()).toBe(403);
    expect((await admin.get("/provider")).status()).toBe(404);
    expect((await admin.get(
      `/api/provider/courses/${randomUUID()}/overview`,
    )).status()).toBe(403);
    expect((await admin.get("/institute")).status()).toBe(404);
    await admin.dispose();
    await provider.dispose();
  });

  test("provider creates two distinct pending courses; retry cannot duplicate or change terms", async () => {
    const provider = await client("provider");
    const first = await create(provider, requestBody);
    expect(first.status()).toBe(201);
    expect(first.headers()["cache-control"]).toContain("no-store");
    const a = await first.json();
    courseIds.push(a.courseId);
    expect(a).toMatchObject({ status: "requested", replayed: false });

    const replay = await create(provider, requestBody);
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toEqual({
      courseId: a.courseId, status: "requested", replayed: true,
    });
    expect((await create(provider, {
      ...requestBody, title: "تغییر نام دوره با کلید تکراری",
    })).status()).toBe(409);

    const second = await create(provider, {
      ...requestBody, clientRequestId: requestIdB,
      title: "دوره دوم برای اطمینان از تفکیک مجوز",
    });
    expect(second.status()).toBe(201);
    courseIds.push((await second.json()).courseId);

    const owned = await provider.get("/api/provider/courses");
    expect(owned.status()).toBe(200);
    expect((await owned.json()).courses.map((row: { courseId: string }) => row.courseId))
      .toEqual(expect.arrayContaining(courseIds));
    expect((await authorized(provider, courseIds[0])).status()).toBe(404);
    expect((await authorized(provider, courseIds[1])).status()).toBe(404);
    const ownHome = await provider.get("/provider");
    expect(ownHome.status()).toBe(200);
    const ownHtml = await ownHome.text();
    expect(ownHtml).toContain("دوره آزمایشی نظارت مستقل دنا");
    expect(ownHtml).toContain("دوره دوم برای اطمینان از تفکیک مجوز");
    expect(ownHtml).toContain("در انتظار بررسی مؤسسه");
    expect(ownHtml).toContain("ویدئوهای آماده:");
    expect(ownHtml).toContain("ثبت‌نام فعال:");
    expect(ownHtml).toContain("سؤال تمرینی:");
    expect(ownHtml).toContain("ثبت نشده");
    expect(ownHtml).not.toContain(`/provider/courses/${courseIds[0]}/media`);
    expect(ownHtml).toContain(`/provider/courses/${courseIds[0]}`);
    const providerLearning = await provider.get("/provider/learning");
    expect(providerLearning.status()).toBe(200);
    const providerLearningHtml = await providerLearning.text();
    expect(providerLearningHtml).toContain("آمادگی آموزشی دوره‌ها");
    expect(providerLearningHtml).toContain("وضعیت محتوا و بازبینی هر دوره");
    expect(providerLearningHtml).toContain("دوره آزمایشی نظارت مستقل دنا");
    expect(providerLearningHtml).not.toContain("studentPracticeAttempts");
    const pendingDetail = await provider.get(
      `/api/provider/courses/${courseIds[0]}/overview`,
    );
    expect(pendingDetail.status()).toBe(200);
    expect(pendingDetail.headers()["cache-control"]).toContain("private");
    expect((await pendingDetail.json()).course).toMatchObject({
      courseId: courseIds[0],
      title: "دوره آزمایشی نظارت مستقل دنا",
      responsibleInstituteName: "institute A",
      supervisionStatus: "requested",
      publicationStatus: "draft",
      readyVideos: 0,
      practiceReviewStatus: "not_created",
    });
    const pendingHtml = await (await provider.get(
      `/provider/courses/${courseIds[0]}`,
    )).text();
    expect(pendingHtml).toContain("مؤسسهٔ مسئول نظارت");
    expect(pendingHtml).toContain("institute A");
    expect(pendingHtml).toContain("هنوز تأیید نشده است");
    expect(pendingHtml).not.toContain(
      `/provider/courses/${courseIds[0]}/media`,
    );
    expect((await provider.get(
      `/api/provider/courses/not-a-uuid/overview`,
    )).status()).toBe(404);

    const otherProvider = await client("otherProvider");
    expect((await (await otherProvider.get("/api/provider/courses")).json()).courses)
      .toHaveLength(0);
    const otherHome = await otherProvider.get("/provider");
    expect(otherHome.status()).toBe(200);
    expect(await otherHome.text()).not.toContain(
      `/provider/courses/${courseIds[0]}/media`,
    );
    expect(await (await otherProvider.get("/provider")).text()).not.toContain(
      "دوره آزمایشی نظارت مستقل دنا",
    );
    expect((await authorized(otherProvider, courseIds[0])).status()).toBe(404);
    expect((await otherProvider.get(
      `/api/provider/courses/${courseIds[0]}/overview`,
    )).status()).toBe(404);
    expect((await otherProvider.get(
      `/provider/courses/${courseIds[0]}`,
    )).status()).toBe(404);
    await otherProvider.dispose();

    const institute = await client("institute");
    const queue = await institute.get("/api/institute/supervision");
    expect(queue.status()).toBe(200);
    const listed = (await queue.json()).courses;
    expect(listed).toHaveLength(2);
    expect(listed.every((row: { supervisionStatus: string }) =>
      row.supervisionStatus === "requested")).toBe(true);
    const instituteHome = await institute.get("/institute");
    expect(instituteHome.status()).toBe(200);
    const instituteHtml = await instituteHome.text();
    expect(instituteHtml).toContain("دوره آزمایشی نظارت مستقل دنا");
    expect(instituteHtml).toContain("دوره دوم برای اطمینان از تفکیک مجوز");
    expect(instituteHtml).toContain("در انتظار تصمیم مؤسسه");
    expect(instituteHtml).toContain("بررسی درخواست در صف مؤسسه");
    expect(instituteHtml).toContain("ویدئوهای آماده:");
    expect(instituteHtml).toContain("سؤال تمرینی:");
    expect(instituteHtml).toContain("ثبت نشده");
    expect(instituteHtml).toContain("سؤال‌های تمرینی در انتظار بازبینی");
    expect(instituteHtml).toContain(
      `/institute/courses/${courseIds[0]}`,
    );
    const filterUrl = "/institute/courses?" + new URLSearchParams({ query: "نظارت مستقل", status: "draft" });
    const filteredCourses = await institute.get(filterUrl);
    expect(filteredCourses.status()).toBe(200);
    const filteredHtml = await filteredCourses.text();
    expect(filteredHtml).toContain(`/institute/courses/${courseIds[0]}`);
    expect(filteredHtml).not.toContain(`/institute/courses/${courseIds[1]}`);
    const wrongStatus = await institute.get("/institute/courses?" + new URLSearchParams({ query: "نظارت مستقل", status: "published" }));
    expect(await wrongStatus.text()).not.toContain(`/institute/courses/${courseIds[0]}`);
    expect((await institute.get("/institute/courses?status=draft&status=published")).status()).toBe(404);
    expect((await institute.get("/institute/courses?cursor=invalid")).status()).toBe(404);
    const instituteLearning = await institute.get("/institute/learning");
    expect(instituteLearning.status()).toBe(200);
    const instituteLearningHtml = await instituteLearning.text();
    expect(instituteLearningHtml).toContain("آمادگی آموزشی دوره‌ها");
    expect(instituteLearningHtml).toContain("دوره آزمایشی نظارت مستقل دنا");
    expect(instituteLearningHtml).not.toContain("studentPracticeAttempts");
    const ownInstituteOverview = await institute.get(
      `/api/institute/courses/${courseIds[0]}/overview`,
    );
    expect(ownInstituteOverview.status()).toBe(200);
    expect(ownInstituteOverview.headers()["cache-control"])
      .toContain("private");
    expect((await ownInstituteOverview.json()).course).toMatchObject({
      courseId: courseIds[0],
      providerName: "provider A",
      supervisionStatus: "requested",
      publicationStatus: "draft",
      readyVideos: 0,
      practiceReviewStatus: "not_created",
    });
    const pendingInstitutePage = await (await institute.get(
      `/institute/courses/${courseIds[0]}`,
    )).text();
    expect(pendingInstitutePage).toContain("پروندهٔ نظارت و محتوای همین دوره");
    expect(pendingInstitutePage).toContain("provider A");
    expect(pendingInstitutePage).toContain("رفتن به صف بررسی نظارت");
    expect(pendingInstitutePage).not.toContain("ثبت‌نام‌های فعال همین دوره");
    expect(pendingInstitutePage).not.toContain(`/institute/students?courseId=${courseIds[0]}`);
    expect(pendingInstitutePage).not.toContain(`/institute/sessions?courseId=${courseIds[0]}`);
    expect(pendingInstitutePage).not.toContain(
      `/institute/courses/${courseIds[0]}/practice`,
    );
    expect((await institute.get(
      "/api/institute/courses/not-a-uuid/overview",
    )).status()).toBe(404);
    expect((await authorized(institute, courseIds[0])).status()).toBe(404);
    const accessPage = await institute.get("/institute/access");
    expect(accessPage.status()).toBe(200);
    const accessHtml = await accessPage.text();
    expect(accessHtml).toContain("فهرست اعضای مؤسسه");
    expect(accessHtml).toContain("institute A");
    expect(accessHtml).not.toContain("institute B");
    expect(accessHtml).not.toContain(users.institute + "@example.test");
    expect(accessHtml).not.toContain(users.dual + "@example.test");
    const dualMember = await institute.get("/institute/access?query=dual&status=active");
    expect(dualMember.status()).toBe(200);
    expect(await dualMember.text()).toContain(">dual<");
    expect((await institute.get("/institute/access?status=active&status=revoked")).status()).toBe(404);
    expect((await provider.get("/institute/access")).status()).toBe(404);
    const otherInstitute = await client("otherInstitute");
    const otherAccess = await otherInstitute.get("/institute/access");
    expect(otherAccess.status()).toBe(200);
    const otherAccessHtml = await otherAccess.text();
    expect(otherAccessHtml).toContain("institute B");
    expect(otherAccessHtml).not.toContain("institute A");
    expect(otherAccessHtml).not.toContain(">dual<");
    expect((await (await otherInstitute.get("/api/institute/supervision")).json())
      .courses).toHaveLength(0);
    const otherInstituteHome = await otherInstitute.get("/institute");
    expect(otherInstituteHome.status()).toBe(200);
    expect(await otherInstituteHome.text()).not.toContain(
      "دوره آزمایشی نظارت مستقل دنا",
    );
    const otherFiltered = await otherInstitute.get(filterUrl);
    expect(otherFiltered.status()).toBe(200);
    expect(await otherFiltered.text()).not.toContain(`/institute/courses/${courseIds[0]}`);
    const otherInstituteLearning = await otherInstitute.get("/institute/learning");
    expect(otherInstituteLearning.status()).toBe(200);
    expect(await otherInstituteLearning.text()).not.toContain("دوره آزمایشی نظارت مستقل دنا");
    expect((await otherInstitute.get(
      `/api/institute/courses/${courseIds[0]}/overview`,
    )).status()).toBe(404);
    expect((await otherInstitute.get(
      `/institute/courses/${courseIds[0]}`,
    )).status()).toBe(404);
    await institute.dispose();
    await otherInstitute.dispose();
    await provider.dispose();
  });

  test("only independent representative of responsible institute may approve same course", async () => {
    const [a, b] = courseIds;
    const institute = await client("institute");
    const stranger = await client("otherInstitute");
    const provider = await client("provider");
    const dual = await client("dual");

    const approve = {
      action: "approve",
      reason: "محتوا و برنامه نظارت همین دوره توسط مؤسسه بررسی و تأیید شده است.",
    };
    expect((await decide(stranger, a, approve)).status()).toBe(404);
    expect((await decide(provider, a, approve)).status()).toBe(403);
    expect((await decide(dual, a, approve)).status()).toBe(403);
    expect((await decide(institute, a, {
      ...approve, providerId: scopes.otherProvider,
    })).status()).toBe(400);
    expect((await decide(institute, a, {
      action: "approve", reason: "short",
    })).status()).toBe(400);
    expect((await institute.post(
      `/api/institute/supervision/${a}/decision`, {
        data: approve, headers: { Origin: "https://attacker.invalid" },
      },
    )).status()).toBe(403);
    const success = await decide(institute, a, approve);
    expect(success.status()).toBe(200);
    expect(await success.json()).toEqual({
      courseId: a, status: "approved", decision: "approved",
    });
    expect((await decide(institute, a, approve)).status()).toBe(409);
    const [grant] = await db.select().from(supervisionGrants)
      .where(eq(supervisionGrants.courseId, a));
    expect(grant.approvedByInstituteUserId).toBe(users.institute);
    expect(grant.approvedAt).toBeInstanceOf(Date);
    expect((await authorized(provider, a)).status()).toBe(200);
    expect((await authorized(institute, a)).status()).toBe(200);
    expect((await authorized(provider, b)).status()).toBe(404);
    expect((await authorized(stranger, a)).status()).toBe(404);
    expect((await authorized(dual, a)).status()).toBe(200); // dual has provider membership; NO decision rights
    const approvedHome = await provider.get("/provider");
    expect(approvedHome.status()).toBe(200);
    const approvedHtml = await approvedHome.text();
    expect(approvedHtml).toContain("تأیید نظارت همین دوره");
    expect(approvedHtml).toContain("ثبت‌نام فعال:");
    expect(approvedHtml).toContain(`/provider/courses/${a}/media`);
    expect(approvedHtml).not.toContain(`/provider/courses/${b}/media`);
    const approvedDetail = await (await provider.get(
      `/api/provider/courses/${a}/overview`,
    )).json();
    expect(approvedDetail.course).toMatchObject({
      supervisionStatus: "approved", readyVideos: 0,
      practiceReviewStatus: "not_created",
    });
    const approvedPage = await (await provider.get(
      `/provider/courses/${a}`,
    )).text();
    expect(approvedPage).toContain("مدیریت انتشار در فهرست درخواست‌ها");
    expect(approvedPage).toContain(`/provider/courses/${a}/practice`);
    const instituteHome = await institute.get("/institute");
    expect(instituteHome.status()).toBe(200);
    const instituteHtml = await instituteHome.text();
    expect(instituteHtml).toContain("نظارت همین دوره تأیید شده");
    expect(instituteHtml).toContain("در انتظار تصمیم مؤسسه");
    const approvedInstitutePage = await (await institute.get(
      `/institute/courses/${a}`,
    )).text();
    expect(approvedInstitutePage).toContain(
      `/institute/courses/${a}/practice`,
    );
    const approvedInstituteOverview = await (await institute.get(
      `/api/institute/courses/${a}/overview`,
    )).json();
    expect(approvedInstituteOverview.course).toMatchObject({
      supervisionStatus: "approved",
      readyVideos: 0,
      practiceReviewStatus: "not_created",
    });

    const events = await db.select().from(supervisionEvents)
      .where(eq(supervisionEvents.courseId, a));
    expect(events.map((row) => row.kind).sort()).toEqual(["approved", "requested"]);
    expect(events.find((row) => row.kind === "approved")?.actorUserId)
      .toBe(users.institute);
    const audit = await db.select().from(auditLogs)
      .where(eq(auditLogs.entityId, a));
    expect(audit.map((row) => row.action).sort()).toEqual([
      "course.supervision.approved", "course.supervision.requested",
    ]);

    // DB rejects forged grant scope even from a direct privileged DB writer.
    await expect(db.update(supervisionGrants)
      .set({ instituteId: scopes.otherInstitute })
      .where(eq(supervisionGrants.courseId, a))).rejects.toThrow();

    await dual.dispose();
    await provider.dispose();
    await stranger.dispose();
    await institute.dispose();
  });

  test("real provider request and institute decision screens use scoped live APIs", async ({ page }) => {
    const providerCookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.provider, process.env.BETTER_AUTH_SECRET!,
    );
    await page.context().addCookies([{
      name: "better-auth.session_token",
      value: providerCookie.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    const providerViewport = page.viewportSize();
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [path, heading] of [
      ["/provider/courses", "دوره‌های من"],
      ["/provider/collaborations", "همکاری با مؤسسه‌ها"],
      ["/provider/services", "خدمات و دامنهٔ مجاز"],
      ["/provider/revenue", "درآمد و تسویه"],
      ["/provider/notifications", "اعلان‌ها و رویدادها"],
      ["/provider/assessments", "ارزیابی‌های دوره‌های من"],
      ["/provider/learning", "آمادگی آموزشی دوره‌ها"],
      ["/provider/profile", "پروفایل ارائه‌دهنده"],
      ["/provider/supervision", "درخواست نظارت برای هر دوره"],
    ]) {
      await page.goto("http://localhost:3000" + path);
      await expect(page.getByRole("heading", { name: heading, exact: true, level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.goto("http://localhost:3000/provider");
    await page.getByText("بخش‌های پنل ارائه‌دهنده", { exact: false }).click();
    await expect(page.getByRole("navigation", { name: "منوی موبایل ارائه‌دهنده" }).getByRole("link", { name: "داشبورد", exact: true })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    if (providerViewport) await page.setViewportSize(providerViewport);
    await page.goto("http://localhost:3000/provider");
    await expect(page.getByText("پنل ارائه‌دهنده · دوره‌ها و وضعیت نظارت")).toBeVisible();
    await page.getByRole("link", {
      name: "جزئیات و وضعیت همین دوره",
    }).first().click();
    await expect(page).toHaveURL(/\/provider\/courses\/[0-9a-f-]+$/);
    await expect(page.getByText("مؤسسهٔ مسئول نظارت")).toBeVisible();
    await page.getByRole("link", {
      name: "بازگشت به خانهٔ ارائه‌دهنده",
    }).click();
    await expect(page).toHaveURL(/\/provider$/);
    await page.getByRole("link", {
      name: "مدیریت درخواست‌های نظارت دوره",
    }).click();
    await expect(page).toHaveURL(/\/provider\/supervision$/);
    await expect(page.getByRole("heading", {
      name: "درخواست نظارت برای هر دوره",
    })).toBeVisible();
    const uiTitle = "دوره مرور عملی درخواست و پاسخ مؤسسه";
    await page.getByLabel("عنوان دوره").fill(uiTitle);
    await page.getByLabel("مؤسسهٔ ناظر").selectOption(scopes.institute);
    const createResponse = page.waitForResponse((response) =>
      response.url().endsWith("/api/provider/courses") &&
      response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "ثبت درخواست نظارت" }).click();
    expect((await createResponse).status()).toBe(201);
    await expect(page.getByRole("status")).toContainText("در انتظار بررسی مؤسسه");

    const provider = await client("provider");
    const listing = await provider.get("/api/provider/courses");
    const course = ((await listing.json()).courses as Array<{
      courseId: string; title: string;
    }>).find((row) => row.title === uiTitle);
    expect(course).toBeDefined();
    const uiCourseId = course!.courseId;
    courseIds.push(uiCourseId);
    expect((await authorized(provider, uiCourseId)).status()).toBe(404);
    await provider.dispose();

    await page.context().clearCookies();
    const instituteCookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!,
    );
    await page.context().addCookies([{
      name: "better-auth.session_token",
      value: instituteCookie.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    await page.goto("http://localhost:3000/institute");
    await expect(page.getByRole("heading", {
      name: "داشبورد",
    })).toBeVisible();
    await expect(page.getByRole("heading", { name: uiTitle })).toBeVisible();
    await page.setViewportSize({ width: 375, height: 812 });
    const dashboardSearch = page.getByRole("search", { name: "جست‌وجوی دوره از داشبورد" });
    await dashboardSearch.getByRole("searchbox").fill(uiTitle);
    await dashboardSearch.getByRole("button", { name: "جست‌وجو" }).click();
    await expect(page).toHaveURL(/\/institute\/courses\?query=/);
    await expect(page.getByRole("heading", { name: uiTitle })).toBeVisible();
    await expect(page.locator("main a[href='/institute/courses/new']")).toHaveCount(0);
    for (const [path, title] of [
      ["/institute/courses", "دوره‌های تحت نظارت من"],
      ["/institute/sessions", "جلسات و محتوا"],
      ["/institute/students", "دانش‌آموزان"],
      ["/institute/instructors", "مدرس‌ها"],
      ["/institute/academic-supporters", "پشتیبانان تحصیلی"],
      ["/institute/question-bank", "بانک سؤال"],
      ["/institute/exams", "آزمون‌های مؤسسه"],
      ["/institute/services", "کاتالوگ خدمات مؤسسه"],
      ["/institute/service-orders", "درخواست‌های خدمات"],
      ["/institute/learning", "آمادگی آموزشی دوره‌ها"],
      ["/institute/access", "اعضا و دسترسی‌های مؤسسه"],
      ["/institute/exams/new", "ساخت آزمون"],
      ["/institute/question-bank/new", "افزودن سؤال جدید"],
      ["/institute/services/new", "تعریف خدمت جدید"],
      ["/institute/collaborations", "درخواست همکاری ارائه‌دهندگان"],
      ["/institute/provider-contracts", "قراردادهای سهم ارائه‌دهندگان"],
      ["/institute/educators", "همکاران مستقل مؤسسه"],
      ["/institute/profile", "پروفایل مؤسسه"],
      ["/institute/assessments", "تمرین‌ها و آزمون‌ها"],
      ["/institute/providers", "درخواست‌های دوره‌های ارائه‌دهندگان"],
    ]) {
      await page.goto("http://localhost:3000" + path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.goto("http://localhost:3000/institute/courses/" + uiCourseId);
    await expect(page.getByRole("heading", { level: 1, name: uiTitle })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "بازگشت و نظارت" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto("http://localhost:3000/institute");
    await page.getByRole("link", {
      name: "پروندهٔ وضعیت همین دوره",
    }).first().click();
    await expect(page).toHaveURL(/\/institute\/courses\/[0-9a-f-]+$/);
    await expect(page.getByText("مالک/ارائه‌دهندهٔ دوره")).toBeVisible();
    await page.getByRole("link", {
      name: "بازگشت به خانهٔ مؤسسه",
    }).click();
    await expect(page).toHaveURL(/\/institute$/);
    await page.getByRole("link", {
      name: "بررسی درخواست‌های نظارت",
    }).click();
    await expect(page).toHaveURL(/\/institute\/providers$/);
    await expect(page.getByRole("heading", {
      name: "درخواست‌های دوره‌های ارائه‌دهندگان",
    })).toBeVisible();
    const entry = page.locator("li").filter({ hasText: uiTitle });
    await expect(entry).toBeVisible();
    await entry.getByLabel("دلیل تصمیم").fill(
      "این دوره توسط نماینده مستقل مؤسسه بررسی و برای نظارت تأیید شد.",
    );
    const approveResponse = page.waitForResponse((response) =>
      response.url().endsWith(
        `/api/institute/supervision/${uiCourseId}/decision`,
      ) && response.request().method() === "POST",
    );
    await entry.getByRole("button", {
      name: "تأیید نظارت همین دوره",
    }).click();
    expect((await approveResponse).status()).toBe(200);
    await expect(entry).toContainText("تأیید شده");
    const scoped = await client("provider");
    expect((await authorized(scoped, uiCourseId)).status()).toBe(200);
    await scoped.dispose();
  });

  test("institute revokes an approval and rejects unapproved course independently", async () => {
    const [a, b] = courseIds;
    const institute = await client("institute");
    const provider = await client("provider");
    const revoke = {
      action: "revoke", reason: "شرایط نظارت مؤسسه برای این دوره دیگر برقرار نیست.",
    };
    const revoked = await decide(institute, a, revoke);
    expect(revoked.status()).toBe(200);
    expect(await revoked.json()).toEqual({
      courseId: a, status: "revoked", decision: "revoked",
    });
    expect((await authorized(provider, a)).status()).toBe(404);
    expect((await authorized(institute, a)).status()).toBe(404);
    const revokedHome = await provider.get("/provider");
    expect(revokedHome.status()).toBe(200);
    const revokedHtml = await revokedHome.text();
    expect(revokedHtml).toContain("رد یا لغو نظارت");
    expect(revokedHtml).not.toContain(`/provider/courses/${a}/media`);
    const revokedPage = await (await provider.get(
      `/provider/courses/${a}`,
    )).text();
    expect(revokedPage).toContain("نظارت همین دوره لغو یا رد شده است");
    expect(revokedPage).not.toContain(`/provider/courses/${a}/media`);
    const revokedDashboard = await getInstituteDashboardCourses(users.institute, [scopes.institute]);
    expect(revokedDashboard.courses.find((course) => course.courseId === a)).toMatchObject({
      supervisionStatus: "revoked", activeEnrollmentCount: null,
    });
    expect((await getInstituteDashboardCourses(users.otherInstitute, [scopes.institute])).courses).toEqual([]);
    const instituteHome = await institute.get("/institute");
    expect(instituteHome.status()).toBe(200);
    const instituteHtml = await instituteHome.text();
    expect(instituteHtml).toContain("نظارت رد یا لغو شده");
    expect(instituteHtml).toContain("خارج از دامنه دسترسی");
    const revokedInstitutePage = await (await institute.get(
      `/institute/courses/${a}`,
    )).text();
    expect(revokedInstitutePage).toContain(
      "نظارت همین دوره رد یا لغو شده است",
    );
    expect(revokedInstitutePage).not.toContain(
      `/institute/courses/${a}/practice`,
    );
    expect((await decide(institute, a, {
      action: "approve", reason: "تأیید مجدد بدون درخواست تازه ممنوع است.",
    })).status()).toBe(409);

    const rejected = await decide(institute, b, revoke);
    expect(rejected.status()).toBe(200);
    expect(await rejected.json()).toEqual({
      courseId: b, status: "revoked", decision: "rejected",
    });
    expect((await authorized(provider, b)).status()).toBe(404);
    expect((await decide(institute, b, revoke)).status()).toBe(409);
    const decisions = await db.select().from(supervisionEvents)
      .where(inArray(supervisionEvents.courseId, [a, b]));
    expect(decisions.map((row) => row.kind).sort()).toEqual([
      "approved", "rejected", "requested", "requested", "revoked",
    ]);

    // Simulate stale session-derived institute IDs at the service boundary.
    expect(await getInstituteCourseDetail(users.institute, [scopes.institute], a)).not.toBeNull();
    expect(await getInstituteCourseDetail(users.otherInstitute, [scopes.institute], a)).toBeNull();
    await db.update(memberships).set({ status: "suspended" })
      .where(and(
        eq(memberships.userId, users.institute),
        eq(memberships.role, "institute"),
      ));
    expect(await getInstituteCourseDetail(users.institute, [scopes.institute], a)).toBeNull();
    expect((await getInstituteDashboardCourses(users.institute, [scopes.institute])).courses).toEqual([]);
    expect((await institute.get("/api/institute/supervision")).status()).toBe(401);
    const suspendedInstitute = await institute.get("/institute", {
      maxRedirects: 0,
    });
    expect(suspendedInstitute.status()).toBe(307);
    expect(suspendedInstitute.headers().location).toBe("/institute/demo");
    const suspendedAccess = await institute.get("/institute/access", { maxRedirects: 0 });
    expect(suspendedAccess.status()).toBe(307);
    expect(suspendedAccess.headers().location).toBe("/login");
    expect((await decide(institute, a, revoke)).status()).toBe(401);
    expect((await create(provider, {
      ...requestBody, clientRequestId: randomUUID(),
    })).status()).toBe(404);
    await provider.dispose();
    await institute.dispose();
  });
});

import { randomUUID } from "node:crypto";
import { inArray, eq, and, sql } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { getDb } from "../../src/db";
import { getRecentAuditLogs } from "../../src/server/admin/audit";
import {
  auditLogs, courses, denaEliteIntake, memberships, roleApplicationEvents, roleApplications, session,
  user, verifiedEntities,
} from "../../src/db/schema";

test.describe.configure({ mode: "serial" });

test.describe("reviewed role requests, scoped grants and audit on PostgreSQL", () => {
  const db = getDb();
  const ids = { applicant: randomUUID(), reviewer: randomUUID(), outsider: randomUUID() };
  const token = {
    applicant: randomUUID(), reviewer: randomUUID(), outsider: randomUUID(),
  };
  const proposed = { role: "institute", proposedName: "پژوهشگاه نمونه", statement:
    "درخواست بررسی دسترسی موسسه با مدارک قابل ارزیابی توسط مسئول سامانه." };
  const requestIds: string[] = [];
  const tenantCourseId = randomUUID();

  async function client(as?: keyof typeof token): Promise<APIRequestContext> {
    const signed = as ? await serializeSignedCookie(
      "better-auth.session_token", token[as], process.env.BETTER_AUTH_SECRET!,
    ) : undefined;
    return request.newContext({
      baseURL: "http://localhost:3000",
      extraHTTPHeaders: signed ? { Cookie: signed.split(";")[0] } : {},
    });
  }
  const submit = (ctx: APIRequestContext, body: object) => ctx.post(
    "/api/access/role-applications", {
      data: body, headers: { Origin: "http://localhost:3000" },
    },
  );
  const decide = (ctx: APIRequestContext, id: string, body: object) => ctx.post(
    `/api/admin/role-applications/${id}/decision`, {
      data: body, headers: { Origin: "http://localhost:3000" },
    },
  );

  test.beforeAll(async () => {
    const expiresAt = new Date(Date.now() + 3_600_000);
    await db.insert(user).values([
      { id: ids.applicant, name: "applicant", email: `${ids.applicant}@example.test`,
        phoneNumber: "+989" + ids.applicant.replaceAll("-", "").slice(0, 9)
          .replace(/[a-f]/g, "1"), phoneNumberVerified: true },
      { id: ids.reviewer, name: "reviewer", email: `${ids.reviewer}@example.test`,
        phoneNumber: "+989" + ids.reviewer.replaceAll("-", "").slice(0, 9)
          .replace(/[a-f]/g, "2"), phoneNumberVerified: true },
      { id: ids.outsider, name: "outsider", email: `${ids.outsider}@example.test`,
        phoneNumber: "+989" + ids.outsider.replaceAll("-", "").slice(0, 9)
          .replace(/[a-f]/g, "3"), phoneNumberVerified: true },
    ]);
    await db.insert(session).values(Object.keys(token).map((key) => ({
      userId: ids[key as keyof typeof ids],
      token: token[key as keyof typeof token], expiresAt,
    })));
    await db.insert(memberships).values([
      { userId: ids.applicant, role: "student" },
      { userId: ids.outsider, role: "student" },
      // CI bootstrap fixture ONLY; no user-facing /admin signup path exists.
      { userId: ids.reviewer, role: "admin" },
    ]);
  });

  test.afterAll(async () => {
    await db.delete(courses).where(eq(courses.id, tenantCourseId));
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, Object.values(ids)));
    if (requestIds.length) {
      await db.delete(roleApplicationEvents)
        .where(inArray(roleApplicationEvents.applicationId, requestIds));
      await db.delete(roleApplications)
        .where(inArray(roleApplications.id, requestIds));
    }
    await db.delete(memberships).where(inArray(
      memberships.userId, Object.values(ids),
    ));
    await db.delete(verifiedEntities)
      .where(eq(verifiedEntities.verifiedByUserId, ids.reviewer));
    await db.delete(user).where(inArray(user.id, Object.values(ids)));
  });


  test("admin browser landing is reachable only by the active administrator", async ({ page }) => {
    const heading = page.getByRole("heading", { name: "نمای کلی فضای مدیریتی" });
    await page.goto("http://localhost:3000/admin");
    await expect(page).toHaveURL(/\/login(?:\?|$)/);

    const setSession = async (as: keyof typeof token) => {
      const signed = await serializeSignedCookie(
        "better-auth.session_token", token[as], process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token",
        value: signed.split(";")[0]!.slice("better-auth.session_token=".length),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
    };

    await setSession("outsider");
    await page.goto("http://localhost:3000/admin");
    await expect(heading).toHaveCount(0);
    await setSession("reviewer");
    await page.goto("http://localhost:3000/admin");
    await expect(heading).toBeVisible();
  });

  test("anonymous and student cannot review; applicant cannot select admin or scope", async () => {
    const anonymous = await client();
    expect((await anonymous.get("/api/admin/role-applications")).status()).toBe(401);
    expect((await anonymous.get("/api/admin/audit")).status()).toBe(401);
    expect((await anonymous.get("/api/admin/overview")).status()).toBe(401);
    expect((await anonymous.get("/api/access/role-applications")).status()).toBe(401);
    expect((await anonymous.get("/api/organization/overview")).status()).toBe(401);
    expect((await anonymous.get("/api/benefactor/overview")).status()).toBe(401);
    const noSessionAdmin = await anonymous.get("/admin", { maxRedirects: 0 });
    expect(noSessionAdmin.status()).toBe(307);
    expect(noSessionAdmin.headers().location).toBe("/login");
    await anonymous.dispose();

    const applicant = await client("applicant");
    expect((await applicant.get("/api/admin/role-applications")).status()).toBe(403);
    expect((await applicant.get("/api/admin/audit")).status()).toBe(403);
    expect((await applicant.get("/api/admin/overview")).status()).toBe(403);
    expect((await applicant.get("/admin")).status()).toBe(404);
    expect((await applicant.get("/api/organization/overview")).status()).toBe(403);
    expect((await applicant.get("/organization")).status()).toBe(404);
    expect((await applicant.get("/organization/notifications")).status()).toBe(404);
    expect((await applicant.get("/organization/reports")).status()).toBe(404);
    expect((await applicant.get("/organization/growth")).status()).toBe(404);
    expect((await applicant.get("/organization/students")).status()).toBe(404);
    expect((await applicant.get("/api/benefactor/overview")).status()).toBe(403);
    expect((await applicant.get("/benefactor")).status()).toBe(404);
    expect((await applicant.get("/benefactor/reports")).status()).toBe(404);
    expect((await applicant.get("/benefactor/students")).status()).toBe(404);
    expect((await applicant.get("/benefactor/growth")).status()).toBe(404);
    expect((await applicant.get("/benefactor/notifications")).status()).toBe(404);
    expect((await submit(applicant, { ...proposed, role: "admin" })).status()).toBe(400);
    expect((await submit(applicant, { ...proposed, instituteId: randomUUID() })).status()).toBe(400);
    expect((await submit(applicant, { ...proposed, role: "student" })).status()).toBe(400);
    expect((await applicant.post("/api/access/role-applications", {
      data: proposed, headers: { Origin: "https://attacker.invalid" },
    })).status()).toBe(403);
    expect((await applicant.get("/api/access/me")).status()).toBe(200);
    await applicant.dispose();
  });

  test("verified owner submits one pending application; no immediate new role", async () => {
    const applicant = await client("applicant");
    const result = await submit(applicant, proposed);
    expect(result.status()).toBe(201);
    expect(result.headers()["cache-control"]).toContain("no-store");
    const body = await result.json();
    requestIds.push(body.id);
    expect(body.status).toBe("pending");
    expect((await submit(applicant, proposed)).status()).toBe(409);

    const own = await applicant.get("/api/access/role-applications");
    expect(own.status()).toBe(200);
    const list = (await own.json()).applications;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: body.id, role: "institute", status: "pending" });
    expect(JSON.stringify(list)).not.toContain("evidenceReference");
    expect((await applicant.get("/api/access/me")).status()).toBe(200);
    expect((await (await applicant.get("/api/access/me")).json()).memberships)
      .toEqual([{ role: "student" }]);
    const outsider = await client("outsider");
    expect((await (await outsider.get("/api/access/role-applications")).json())
      .applications).toHaveLength(0);
    await outsider.dispose();
    await applicant.dispose();
  });

  test("reviewer must record separate evidence and verified entity; privilege is scoped", async () => {
    const admin = await client("reviewer");
    const [id] = requestIds;
    const queue = await admin.get("/api/admin/role-applications");
    expect(queue.status()).toBe(200);
    expect((await queue.json()).pending).toEqual([
      expect.objectContaining({ id, userId: ids.applicant, role: "institute" }),
    ]);
    const pendingHome = await admin.get("/admin");
    expect(pendingHome.status()).toBe(200);
    const pendingHtml = await pendingHome.text();
    expect(pendingHtml).toContain("نمای کلی درخواست‌های نقش");
    expect(pendingHtml).toContain("پژوهشگاه نمونه");
    expect(pendingHtml).toContain("مؤسسه");
    expect(pendingHtml).toContain(`/admin/role-applications#application-${id}`);
    expect(pendingHtml).not.toContain("private-review/");
    expect(pendingHtml).not.toContain(ids.applicant);
    expect((await admin.get("/account")).status()).toBe(200);
    expect(await (await admin.get("/account")).text()).toContain('href="/admin"');

    expect((await decide(admin, id, { action: "approve",
      reason: "بررسی اولیه انجام شد اما مرجع مدارک هنوز درج نشده است.",
    })).status()).toBe(400);
    const response = await decide(admin, id, {
      action: "approve", verifiedName: "مؤسسه تأییدشده آزمایشی",
      evidenceReference: "private-review/CI-entity-0001",
      reason: "هویت حقوقی و مدارک موسسه در مخزن محدود ارزیابی و ثبت شد.",
    });
    expect(response.status()).toBe(200);
    expect(await response.json()).toMatchObject({
      id, role: "institute", status: "approved",
    });
    expect((await decide(admin, id, {
      action: "reject", reason: "امکان اعمال تصمیم دوم بر درخواست نهایی وجود ندارد.",
    })).status()).toBe(409);
    const completedHome = await admin.get("/admin");
    expect(completedHome.status()).toBe(200);
    expect(await completedHome.text()).not.toContain("پژوهشگاه نمونه");
    const member = await db.select().from(memberships)
      .where(and(eq(memberships.userId, ids.applicant),
        eq(memberships.role, "institute")));
    expect(member).toHaveLength(1);
    expect(member[0].instituteId).toMatch(/^[a-f\d-]{36}$/);
    const [scope] = await db.select().from(verifiedEntities)
      .where(eq(verifiedEntities.id, member[0].instituteId!));
    expect(scope.role).toBe("institute");
    expect(scope.verifiedByUserId).toBe(ids.reviewer);
    expect(scope.name).toBe("مؤسسه تأییدشده آزمایشی");

    const applicant = await client("applicant");
    const owned = await applicant.get("/api/access/me");
    expect((await owned.json()).memberships).toContainEqual({
      role: "institute", instituteId: scope.id,
    });
    expect(JSON.stringify(await (await applicant.get("/api/access/role-applications"))
      .json())).not.toContain("private-review/");
    await applicant.dispose();
    await admin.dispose();
  });

  test("organization home uses approved organization role, never other entity or evidence", async ({ page }) => {
    const applicant = await client("applicant");
    const reviewer = await client("reviewer");
    const outsider = await client("outsider");
    const submission = await submit(applicant, {
      role: "organization", proposedName: "سازمان آزمایشی پیشنهادی",
      statement: "درخواست بررسی قانونی نمایندگی سازمان برای مشاهده محدوده خود.",
    });
    expect(submission.status()).toBe(201);
    const applicationId = (await submission.json()).id as string;
    requestIds.push(applicationId);
    expect((await applicant.get("/api/organization/overview")).status()).toBe(403);
    expect((await applicant.get("/organization")).status()).toBe(404);

    const approval = await decide(reviewer, applicationId, {
      action: "approve", verifiedName: "سازمان آزمایشی تأییدشده",
      evidenceReference: "private-review/CI-organization-0001",
      reason: "مدارک نمایندگی سازمان به طور مستقل و محدود بررسی و ثبت شد.",
    });
    expect(approval.status()).toBe(200);
    const overviewResponse = await reviewer.get("/api/admin/overview");
    expect(overviewResponse.status()).toBe(200);
    expect(overviewResponse.headers()["cache-control"]).toContain("no-store");
    const overview = await overviewResponse.json();
    expect(overview.supervision).toMatchObject({
      requested: expect.any(Number), approved: expect.any(Number), revoked: expect.any(Number),
    });
    expect(overview.exercises).toMatchObject({
      pending: expect.any(Number), approved: expect.any(Number), rejected: expect.any(Number),
    });
    expect(overview.learningAssessments).toMatchObject({
      pending: expect.any(Number), approved: expect.any(Number), rejected: expect.any(Number),
    });
    expect(JSON.stringify(overview)).not.toContain("correctOption");
    expect(JSON.stringify(overview)).not.toContain("studentPracticeAttempts");
    const auditResponse = await reviewer.get("/api/admin/audit");
    expect(auditResponse.status()).toBe(200);
    expect(auditResponse.headers()["cache-control"]).toContain("no-store");
    const audit = await auditResponse.json();
    const roleAudit = audit.events.find((event: { entityId: string }) =>
      event.entityId === applicationId);
    expect(roleAudit).toMatchObject({
      actorId: ids.reviewer,
      actorRole: "admin",
      action: "role_application.approved",
      entityType: "ROLE_APPLICATION",
    });
    expect(JSON.stringify(roleAudit)).not.toContain("مدارک نمایندگی");
    expect(JSON.stringify(roleAudit)).not.toContain("private-review/");
    const reviewerCookie = await serializeSignedCookie(
      "better-auth.session_token", token.reviewer, process.env.BETTER_AUTH_SECRET!,
    );
    await page.context().addCookies([{
      name: "better-auth.session_token",
      value: reviewerCookie.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    await page.goto("http://localhost:3000/admin/audit");
    await expect(page.getByRole("heading", { name: "رویدادهای سیستم" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "تأیید درخواست نقش" }).first()).toBeVisible();

    const paginationEventIds = Array.from({ length: 51 }, () => randomUUID());
    const auditUpdatedAt = new Date(Date.now() + 3_600_000);
    await db.insert(auditLogs).values(paginationEventIds.map((id) => ({
      id,
      actorId: ids.reviewer,
      actorRole: "admin" as const,
      action: "role_application.approved",
      entityType: "ROLE_APPLICATION" as const,
      // All 51 rows share an exact non-millisecond timestamp in PostgreSQL.
      createdAt: sql`${auditUpdatedAt.toISOString()}::timestamptz + interval '123 microseconds'`,
    })));
    expect(await getRecentAuditLogs(ids.applicant)).toBeNull();
    const firstAuditPageResponse = await reviewer.get("/api/admin/audit");
    expect(firstAuditPageResponse.status()).toBe(200);
    const firstAuditPage = await firstAuditPageResponse.json();
    expect(firstAuditPage.events).toHaveLength(50);
    expect(firstAuditPage.nextCursor).toEqual(expect.any(String));
    const secondAuditPageResponse = await reviewer.get(
      `/api/admin/audit?cursor=${encodeURIComponent(firstAuditPage.nextCursor)}`,
    );
    expect(secondAuditPageResponse.status()).toBe(200);
    const secondAuditPage = await secondAuditPageResponse.json();
    const pagedAuditIds = [
      ...firstAuditPage.events.map((event: { id: string }) => event.id),
      ...secondAuditPage.events.map((event: { id: string }) => event.id),
    ].filter((id) => paginationEventIds.includes(id));
    expect(new Set(pagedAuditIds).size).toBe(51);
    expect(pagedAuditIds).toHaveLength(51);
    const [reviewerMembership] = await db.select({ id: memberships.id }).from(memberships).where(and(
      eq(memberships.userId, ids.reviewer), eq(memberships.role, "admin"),
    )).limit(1);
    await db.update(memberships).set({ status: "suspended" }).where(eq(memberships.id, reviewerMembership.id));
    try {
      expect(await getRecentAuditLogs(ids.reviewer)).toBeNull();
    } finally {
      await db.update(memberships).set({ status: "active" }).where(eq(memberships.id, reviewerMembership.id));
    }
    expect((await reviewer.get("/api/admin/audit?cursor=invalid")).status()).toBe(400);

    const [member] = await db.select().from(memberships).where(and(
      eq(memberships.userId, ids.applicant),
      eq(memberships.role, "organization"),
    ));
    expect(member.organizationId).toMatch(/^[a-f\d-]{36}$/);
    const [scope] = await db.select().from(verifiedEntities)
      .where(eq(verifiedEntities.id, member.organizationId!));
    expect(scope.role).toBe("organization");
    expect(scope.name).toBe("سازمان آزمایشی تأییدشده");

    const outsiderScopeId = randomUUID();
    await db.insert(verifiedEntities).values({
      id: outsiderScopeId, role: "organization", name: "سازمان دیگر خصوصی",
      evidenceReference: "private-review/CI-other-organization-0002",
      verifiedByUserId: ids.reviewer,
    });
    await db.insert(memberships).values({
      userId: ids.outsider, role: "organization",
      organizationId: outsiderScopeId,
    });
    const listing = await applicant.get("/api/organization/overview");
    expect(listing.status()).toBe(200);
    expect(listing.headers()["cache-control"]).toContain("no-store");
    const data = await listing.json();
    expect(data.organizations).toHaveLength(1);
    expect(data.organizations[0]).toMatchObject({
      id: scope.id, name: "سازمان آزمایشی تأییدشده",
    });
    const apiText = JSON.stringify(data);
    expect(apiText).not.toContain("private-review/");
    expect(apiText).not.toContain("سازمان دیگر خصوصی");
    expect(apiText).not.toContain(ids.reviewer);
    const outsiderData = await (await outsider.get("/api/organization/overview")).json();
    expect(outsiderData.organizations).toHaveLength(1);
    expect(outsiderData.organizations[0].name).toBe("سازمان دیگر خصوصی");
    expect(JSON.stringify(outsiderData)).not.toContain("سازمان آزمایشی تأییدشده");
    expect((await reviewer.get("/api/organization/overview")).status()).toBe(403);
    expect((await reviewer.get("/organization")).status()).toBe(404);
    expect((await reviewer.get("/organization/notifications")).status()).toBe(404);
    expect((await reviewer.get("/organization/reports")).status()).toBe(404);
    expect((await reviewer.get("/organization/growth")).status()).toBe(404);
    expect((await reviewer.get("/organization/students")).status()).toBe(404);

    const organizationHome = await applicant.get("/organization");
    expect(organizationHome.status()).toBe(200);
    const html = await organizationHome.text();
    expect(html).toContain("سازمان آزمایشی تأییدشده");
    expect(html).not.toContain("سازمان دیگر خصوصی");
    expect(html).not.toContain("private-review/");
    expect(html).not.toContain("CI-organization-0001");
    expect(html).not.toContain("CI-other-organization-0002");
    expect(html).toContain('href="/organization/notifications"');
    const notifications = await applicant.get("/organization/notifications");
    expect(notifications.status()).toBe(200);
    const notificationsHtml = await notifications.text();
    expect(notificationsHtml).toContain("هنوز پرونده‌ای ثبت نشده است");
    expect(notificationsHtml).not.toContain("سازمان دیگر خصوصی");
    expect(notificationsHtml).not.toContain("private-review/");
    expect(html).toContain('href="/organization/reports"');
    const reports = await applicant.get("/organization/reports");
    expect(reports.status()).toBe(200);
    const reportsHtml = await reports.text();
    expect(reportsHtml).toContain("گزارش ثبت و فعال‌سازی");
    expect(reportsHtml).not.toContain("سازمان دیگر خصوصی");
    expect(reportsHtml).not.toContain("private-review/");
    expect(html).toContain('href="/organization/growth"');
    const growth = await applicant.get("/organization/growth");
    expect(growth.status()).toBe(200);
    const growthHtml = await growth.text();
    expect(growthHtml).toContain("تکمیل ورود دانش‌آموزان");
    expect(growthHtml).not.toContain("سازمان دیگر خصوصی");
    expect(growthHtml).not.toContain("private-review/");
    expect(html).toContain('href="/organization/students"');
    const students = await applicant.get("/organization/students");
    expect(students.status()).toBe(200);
    const studentsHtml = await students.text();
    expect(studentsHtml).toContain("فهرست دانش‌آموزان این سازمان");
    expect(studentsHtml).toContain("هنوز دانش‌آموزی در این سازمان ثبت نشده است.");
    expect(studentsHtml).not.toContain("سازمان دیگر خصوصی");
    expect(studentsHtml).not.toContain("private-review/");
    const account = await applicant.get("/account");
    const accountHtml = await account.text();
    expect(accountHtml).toContain('href="/organization"');
    expect(accountHtml).toContain('href="/organization/students"');
    expect(accountHtml).toContain('href="/organization/growth"');
    expect(accountHtml).toContain('href="/organization/reports"');
    expect(accountHtml).toContain('href="/organization/notifications"');
    expect(accountHtml).not.toContain('href="/benefactor"');

    const instituteMembership = await db.select().from(memberships).where(and(
      eq(memberships.userId, ids.applicant),
      eq(memberships.role, "institute"),
    )).limit(1);
    await db.update(memberships).set({
      organizationId: instituteMembership[0].instituteId!,
    }).where(eq(memberships.id, member.id));
    expect((await applicant.get("/api/organization/overview")).status()).toBe(404);
    expect((await applicant.get("/organization")).status()).toBe(404);
    expect((await applicant.get("/organization/notifications")).status()).toBe(404);
    expect((await applicant.get("/organization/reports")).status()).toBe(404);
    expect((await applicant.get("/organization/growth")).status()).toBe(404);
    expect((await applicant.get("/organization/students")).status()).toBe(404);
    await db.update(memberships).set({
      organizationId: scope.id,
    }).where(eq(memberships.id, member.id));

    const signed = await serializeSignedCookie(
      "better-auth.session_token", token.applicant, process.env.BETTER_AUTH_SECRET!,
    );
    await page.context().addCookies([{
      name: "better-auth.session_token",
      value: signed.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    await page.goto("http://localhost:3000/organization");
    await expect(page.getByRole("heading", {
      name: "داشبورد سازمان",
    })).toBeVisible();
    await expect(page.getByText("سازمان آزمایشی تأییدشده", { exact: true })).toBeVisible();
    await page.goto("http://localhost:3000/account");
    await page.getByRole("link", {
      name: "درخواست و پیگیری نقش سازمانی",
    }).click();
    await expect(page).toHaveURL(/\/account\/role-applications$/);

    await db.update(memberships).set({ status: "suspended" })
      .where(eq(memberships.id, member.id));
    expect((await applicant.get("/api/organization/overview")).status()).toBe(403);
    expect((await applicant.get("/organization")).status()).toBe(404);
    expect((await applicant.get("/organization/notifications")).status()).toBe(404);
    expect((await applicant.get("/organization/reports")).status()).toBe(404);
    expect((await applicant.get("/organization/growth")).status()).toBe(404);
    expect((await applicant.get("/organization/students")).status()).toBe(404);
    await db.update(memberships).set({ status: "active" })
      .where(eq(memberships.id, member.id));
    expect((await applicant.get("/organization")).status()).toBe(200);
    expect((await applicant.get("/organization/notifications")).status()).toBe(200);
    expect((await applicant.get("/organization/reports")).status()).toBe(200);
    expect((await applicant.get("/organization/growth")).status()).toBe(200);
    expect((await applicant.get("/organization/students")).status()).toBe(200);
    await reviewer.dispose();
    await outsider.dispose();
    await applicant.dispose();
  });

  test("benefactor home reflects independently approved own identity only", async ({ page }) => {
    const applicant = await client("applicant");
    const reviewer = await client("reviewer");
    const outsider = await client("outsider");
    const submission = await submit(applicant, {
      role: "benefactor", proposedName: "حامی پیشنهادی آزمایشی",
      statement: "درخواست نمایندگی خیر برای مشاهده محدوده حمایتی خود پس از بررسی.",
    });
    expect(submission.status()).toBe(201);
    const applicationId = (await submission.json()).id as string;
    requestIds.push(applicationId);
    expect((await applicant.get("/api/benefactor/overview")).status()).toBe(403);
    expect((await applicant.get("/benefactor")).status()).toBe(404);

    const approval = await decide(reviewer, applicationId, {
      action: "approve", verifiedName: "حامی مستقل تأییدشده",
      evidenceReference: "private-review/CI-benefactor-0001",
      reason: "مدارک نمایندگی حامی مستقل و محرمانه بررسی و ثبت شد.",
    });
    expect(approval.status()).toBe(200);
    const [member] = await db.select().from(memberships).where(and(
      eq(memberships.userId, ids.applicant),
      eq(memberships.role, "benefactor"),
    )).limit(1);
    expect(member.benefactorId).toMatch(/^[a-f0-9-]{36}$/);
    const [scope] = await db.select().from(verifiedEntities)
      .where(eq(verifiedEntities.id, member.benefactorId!));
    expect(scope.role).toBe("benefactor");
    expect(scope.name).toBe("حامی مستقل تأییدشده");

    const outsiderScopeId = randomUUID();
    await db.insert(verifiedEntities).values({
      id: outsiderScopeId, role: "benefactor", name: "حامی دیگر خصوصی",
      evidenceReference: "private-review/CI-other-benefactor-0002",
      verifiedByUserId: ids.reviewer,
    });
    await db.insert(memberships).values({
      userId: ids.outsider, role: "benefactor",
      benefactorId: outsiderScopeId,
    });
    const listing = await applicant.get("/api/benefactor/overview");
    expect(listing.status()).toBe(200);
    expect(listing.headers()["cache-control"]).toContain("no-store");
    const data = await listing.json();
    expect(data.benefactors).toHaveLength(1);
    expect(data.benefactors[0]).toMatchObject({
      id: scope.id, name: "حامی مستقل تأییدشده",
    });
    const apiText = JSON.stringify(data);
    expect(apiText).not.toContain("private-review/");
    expect(apiText).not.toContain("حامی دیگر خصوصی");
    expect(apiText).not.toContain(ids.reviewer);
    const outsiderData = await (await outsider.get("/api/benefactor/overview")).json();
    expect(outsiderData.benefactors).toHaveLength(1);
    expect(outsiderData.benefactors[0].name).toBe("حامی دیگر خصوصی");
    expect(JSON.stringify(outsiderData)).not.toContain("حامی مستقل تأییدشده");
    expect((await reviewer.get("/api/benefactor/overview")).status()).toBe(403);
    expect((await reviewer.get("/benefactor")).status()).toBe(404);
    expect((await reviewer.get("/benefactor/reports")).status()).toBe(404);
    expect((await reviewer.get("/benefactor/students")).status()).toBe(404);
    expect((await reviewer.get("/benefactor/growth")).status()).toBe(404);
    expect((await reviewer.get("/benefactor/notifications")).status()).toBe(404);

    const home = await applicant.get("/benefactor");
    expect(home.status()).toBe(200);
    const html = await home.text();
    expect(html).toContain("حامی مستقل تأییدشده");
    expect(html).not.toContain("حامی دیگر خصوصی");
    expect(html).not.toContain("private-review/");
    expect(html).not.toContain("CI-benefactor-0001");
    expect(html).not.toContain("CI-other-benefactor-0002");
    expect(html).toContain("رسید و گزارش مصرف صندوق");
    expect(html).toContain('href="/benefactor/reports"');
    const reports = await applicant.get("/benefactor/reports");
    expect(reports.status()).toBe(200);
    const reportsHtml = await reports.text();
    expect(reportsHtml).toContain("گزارش‌های دانش‌آموزان تحت حمایت");
    expect(reportsHtml).not.toContain("حامی دیگر خصوصی");
    expect(reportsHtml).not.toContain("private-review/");
    expect(reportsHtml).not.toContain("تومان");
    expect(html).toContain('href="/benefactor/students"');
    const students = await applicant.get("/benefactor/students");
    expect(students.status()).toBe(200);
    const studentsHtml = await students.text();
    expect(studentsHtml).toContain("هنوز حمایت مالی تأییدشده‌ای برای نمایش گزارش ثبت نشده است.");
    expect(studentsHtml).not.toContain("حامی دیگر خصوصی");
    expect(studentsHtml).not.toContain("private-review/");
    expect(studentsHtml).not.toContain("تومان");
    expect(html).toContain('href="/benefactor/growth"');
    const growth = await applicant.get("/benefactor/growth");
    expect(growth.status()).toBe(200);
    const growthHtml = await growth.text();
    expect(growthHtml).toContain("ثبت‌نام فعالی با حمایت تأییدشده برای نمایش گزارش وجود ندارد.");
    expect(growthHtml).not.toContain("حامی دیگر خصوصی");
    expect(growthHtml).not.toContain("private-review/");
    expect(growthHtml).not.toContain("تومان");
    expect(html).toContain('href="/benefactor/notifications"');
    const notifications = await applicant.get("/benefactor/notifications");
    expect(notifications.status()).toBe(200);
    const notificationsHtml = await notifications.text();
    expect(notificationsHtml).toContain("اعلان‌ها و پیگیری‌ها");
    expect(notificationsHtml).not.toContain("حامی دیگر خصوصی");
    expect(notificationsHtml).not.toContain("private-review/");
    expect(await (await applicant.get("/account")).text())
      .toContain('href="/benefactor"');

    const [organizationMembership] = await db.select().from(memberships).where(and(
      eq(memberships.userId, ids.applicant),
      eq(memberships.role, "organization"),
    )).limit(1);
    await db.update(memberships).set({
      benefactorId: organizationMembership.organizationId!,
    }).where(eq(memberships.id, member.id));
    expect((await applicant.get("/api/benefactor/overview")).status()).toBe(404);
    expect((await applicant.get("/benefactor")).status()).toBe(404);
    await db.update(memberships).set({
      benefactorId: scope.id,
    }).where(eq(memberships.id, member.id));

    const signed = await serializeSignedCookie(
      "better-auth.session_token", token.applicant, process.env.BETTER_AUTH_SECRET!,
    );
    await page.context().addCookies([{
      name: "better-auth.session_token",
      value: signed.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    const benefactorViewport = page.viewportSize();
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [path, heading] of [["/benefactor/students", "دانش‌آموزان تحت حمایت شما"], ["/benefactor/growth", "پیشرفت آموزشی تحت حمایت"], ["/benefactor/reports", "گزارش‌های آموزشی"], ["/benefactor/reports/course", "گزارش دوره‌های آموزشی تحت حمایت"], ["/benefactor/reports/student", "گزارش عملکرد ناشناس دانش‌آموزان"], ["/benefactor/reports/growth", "پیشرفت آموزشی تحت حمایت"], ["/benefactor/access", "دامنهٔ دسترسی و حریم خصوصی"], ["/benefactor/notifications", "اعلان‌ها و پیگیری‌ها"], ["/benefactor/profile", "پروفایل خیر و حامی"]]) {
      await page.goto("http://localhost:3000" + path);
      await expect(page.getByRole("heading", { name: heading, exact: true, level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.goto("http://localhost:3000/benefactor");
    await page.getByText("منوی پنل", { exact: true }).click();
    await expect(page.getByRole("navigation", { name: "منوی موبایل خیر و حامی" }).getByRole("link", { name: "داشبورد", exact: true })).toHaveAttribute("aria-current", "page");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    if (benefactorViewport) await page.setViewportSize(benefactorViewport);
    await expect(page.getByRole("heading", {
      name: "هویت‌های حمایتی دارای دسترسی",
    })).toBeVisible();
    await expect(page.getByText("حامی مستقل تأییدشده", { exact: true })).toBeVisible();
    await page.goto("http://localhost:3000/account");
    await page.getByRole("link", {
      name: "درخواست و پیگیری نقش سازمانی",
    }).click();
    await expect(page).toHaveURL(/\/account\/role-applications$/);

    await db.update(memberships).set({ status: "suspended" })
      .where(eq(memberships.id, member.id));
    expect((await applicant.get("/api/benefactor/overview")).status()).toBe(403);
    expect((await applicant.get("/benefactor")).status()).toBe(404);
    expect((await applicant.get("/benefactor/reports")).status()).toBe(404);
    expect((await applicant.get("/benefactor/students")).status()).toBe(404);
    expect((await applicant.get("/benefactor/growth")).status()).toBe(404);
    expect((await applicant.get("/benefactor/notifications")).status()).toBe(404);
    await db.update(memberships).set({ status: "active" })
      .where(eq(memberships.id, member.id));
    expect((await applicant.get("/benefactor")).status()).toBe(200);
    expect((await applicant.get("/benefactor/reports")).status()).toBe(200);
    expect((await applicant.get("/benefactor/students")).status()).toBe(200);
    expect((await applicant.get("/benefactor/growth")).status()).toBe(200);
    expect((await applicant.get("/benefactor/notifications")).status()).toBe(200);
    await reviewer.dispose();
    await outsider.dispose();
    await applicant.dispose();
  });

  test("rejected role does not grant scope; no self-review even for admins", async ({ page }) => {
    const applicant = await client("applicant");
    const rejection = await submit(applicant, {
      role: "provider", proposedName: "ارائه‌دهنده آزمایشی",
      statement: "درخواست بررسی مستقل مدارک ارائه دهنده پیش از دریافت دسترسی.",
    });
    expect(rejection.status()).toBe(201);
    const rejectedId = (await rejection.json()).id;
    requestIds.push(rejectedId);

    const admin = await client("reviewer");
    // Exercise the *actual* guarded admin review page and clicked reject button.
    const signed = await serializeSignedCookie(
      "better-auth.session_token", token.reviewer, process.env.BETTER_AUTH_SECRET!,
    );
    await page.context().addCookies([{
      name: "better-auth.session_token",
      value: signed.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    const adminViewport = page.viewportSize();
    await page.setViewportSize({ width: 375, height: 812 });
    for (const [path, heading] of [
      ["/admin/accounts", "حساب‌ها و عضویت‌ها"],
      ["/admin/institutes", "مؤسسه‌ها و آموزشگاه‌ها"],
      ["/admin/providers", "ارائه‌دهندگان"],
      ["/admin/organizations", "سازمان‌ها"],
      ["/admin/benefactors", "خیرین و حامیان"],
      ["/admin/courses", "دوره‌ها"],
      ["/admin/supervision", "نظارت دوره‌ها"],
      ["/admin/practices", "تمرین‌ها"],
      ["/admin/learning-assessments", "ارزیابی‌های یادگیری"],
      ["/admin/organization-statistics", "آمار ثبت دانش‌آموزان سازمانی"],
      ["/admin/privacy-events", "رویدادهای ثبت، حذف و API"],
      ["/admin/reports", "گزارش‌های مدیریتی"],
      ["/admin/audit", "رویدادهای سیستم"],
      ["/admin/settings", "تنظیمات مدیریت"],
      ["/admin/provider-collaborations", "درخواست‌های پذیرفته‌شدهٔ مؤسسه‌ها"],
      ["/admin/service-accounting", "نظارت، گزارش و حسابداری خدمات مؤسسه"],
      ["/admin/question-bank", "بانک سؤال دنا"],
      ["/admin/exams", "آزمون‌های هماهنگ دنا"],
      ["/admin/exams/new", "ساخت آزمون"],
    ]) {
      await page.goto("http://localhost:3000" + path);
      await expect(page.getByRole("heading", { name: heading, exact: true, level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    }
    await page.goto("http://localhost:3000/admin");
    await page.getByText("بخش‌های پنل ادمین", { exact: false }).click();
    const adminNav = page.getByRole("navigation", { name: "منوی ادمین موبایل" });
    await expect(adminNav.getByRole("link", { name: "نمای کلی", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(adminNav.getByRole("link", { name: "پشتیبانی فنی", exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    if (adminViewport) await page.setViewportSize(adminViewport);
    await expect(page.getByRole("heading", {
      name: "نمای کلی درخواست‌های نقش",
    })).toBeVisible();
    await expect(page.getByRole("heading", {
      name: "ارائه‌دهنده · ارائه‌دهنده آزمایشی",
    })).toBeVisible();
    await page.getByRole("link", { name: "بازکردن همین پرونده در صف بررسی" }).click();
    await expect(page).toHaveURL(/\/admin\/role-applications(?:#.*)?$/);
    await expect(page.getByRole("heading", { name: "درخواست‌های نقش سازمانی" })).toBeVisible();
    const entry = page.locator("li").filter({ hasText: "ارائه‌دهنده آزمایشی" });
    await expect(entry).toBeVisible();
    await entry.getByLabel("دلیل تصمیم").fill("مدرک لازم برای تایید ارائه‌دهنده ارائه نشده است.");
    const requestDone = page.waitForResponse((res) =>
      res.url().endsWith(`/api/admin/role-applications/${rejectedId}/decision`)
      && res.request().method() === "POST",
    );
    await entry.getByRole("button", { name: "رد درخواست با دلیل" }).click();
    expect((await requestDone).status()).toBe(200);
    await expect(page.getByRole("status")).toContainText("تصمیم و سوابق آن ثبت شد.");
    expect((await submit(applicant, {
      role: "provider", proposedName: "ارائه‌دهنده آزمایشی",
      statement: "درخواست دوم بدون بازگشایی رسمی پرونده تایید نمی شود.",
    })).status()).toBe(409);
    const [denied] = await db.select().from(roleApplications)
      .where(eq(roleApplications.id, rejectedId));
    expect(denied.assignedScopeId).toBeNull();
    const rejectedHome = await admin.get("/admin");
    expect(rejectedHome.status()).toBe(200);
    expect(await rejectedHome.text()).not.toContain("ارائه‌دهنده آزمایشی");

    const self = await submit(admin, {
      role: "benefactor", proposedName: "حامی آزمایشی",
      statement: "حساب بازبین نباید درخواست مربوط به خودش را تایید کند.",
    });
    expect(self.status()).toBe(201);
    const selfId = (await self.json()).id;
    requestIds.push(selfId);
    expect((await decide(admin, selfId, {
      action: "approve", verifiedName: "حامی آزمایشی",
      evidenceReference: "private-review/CI-self-0001",
      reason: "بررسی درخواست خود بازبین به صورت مستقل لازم است.",
    })).status()).toBe(403);
    const selfPendingHome = await admin.get("/admin");
    expect(selfPendingHome.status()).toBe(200);
    expect(await selfPendingHome.text()).toContain("حامی آزمایشی");

    const events = await db.select().from(roleApplicationEvents)
      .where(eq(roleApplicationEvents.applicationId, requestIds[0]));
    expect(events.map((item) => item.kind).sort()).toEqual(["approved", "submitted"]);
    await db.update(memberships).set({ status: "suspended" })
      .where(and(eq(memberships.userId, ids.reviewer),
        eq(memberships.role, "admin")));
    expect((await admin.get("/api/admin/role-applications")).status()).toBe(401);
    const suspendedHome = await admin.get("/admin", { maxRedirects: 0 });
    expect(suspendedHome.status()).toBe(307);
    expect(suspendedHome.headers().location).toBe("/login");
    await admin.dispose();
    await applicant.dispose();
  });
});


test.describe("opt-in Elite Club application and explicit membership decision", () => {
  const db = getDb();
  const ids = { student: randomUUID(), outsider: randomUUID(), reviewer: randomUUID() };
  const tokens = { student: randomUUID(), outsider: randomUUID(), reviewer: randomUUID() };
  const origin = "http://localhost:3000";
  const submitPath = "/api/student/elite-intake";
  const inbox = "/admin/elite-intake";

  async function signedCookie(key: keyof typeof ids) {
    return (await serializeSignedCookie(
      "better-auth.session_token", tokens[key], process.env.BETTER_AUTH_SECRET!,
    )).split(";")[0];
  }

  test.beforeAll(async () => {
    await db.insert(user).values(Object.values(ids).map((id) => ({
      id, name: "Synthetic Elite test account", email: `${id}@example.test`,
    })));
    await db.insert(session).values((Object.keys(ids) as Array<keyof typeof ids>).map((key) => ({
      userId: ids[key], token: tokens[key], expiresAt: new Date(Date.now() + 3_600_000),
    })));
    await db.insert(memberships).values([
      { userId: ids.student, role: "student" }, { userId: ids.outsider, role: "student" },
      { userId: ids.reviewer, role: "admin" }, { userId: ids.reviewer, role: "student" },
    ]);
  });

  test.afterAll(async () => {
    await db.delete(denaEliteIntake).where(inArray(denaEliteIntake.studentUserId, Object.values(ids)));
    await db.delete(auditLogs).where(eq(auditLogs.actorId, ids.reviewer));
    await db.delete(user).where(inArray(user.id, Object.values(ids)));
  });

  test("student intake remains private and admin records one auditable manual membership decision", async ({ browser, page }) => {
    const loadRole = async (target: typeof page, key: keyof typeof ids) => {
      await target.context().addCookies([{
        name: "better-auth.session_token", value: (await signedCookie(key)).split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
    };
    await loadRole(page, "student");
    await page.goto(origin + "/student/elite-club");
    await expect(page.getByText("بدون درخواست", { exact: true })).toBeVisible();
    const forged = await page.request.post(origin + submitPath, { data: { studentId: ids.outsider }, headers: { Origin: origin } });
    expect(forged.status()).toBe(400);
    const createdResponse = page.waitForResponse((response) =>
      response.url().endsWith(submitPath) && response.request().method() === "POST");
    await page.getByRole("button", { name: "ثبت درخواست بررسی عضویت" }).click();
    expect((await createdResponse).status()).toBe(201);
    await expect(page.getByText("در انتظار بررسی", { exact: true })).toBeVisible();
    const [persisted] = await db.select().from(denaEliteIntake).where(eq(denaEliteIntake.studentUserId, ids.student));
    expect(persisted.status).toBe("submitted");
    const retry = await page.request.post(origin + submitPath, { data: {}, headers: { Origin: origin } });
    expect(retry.status()).toBe(200);
    expect((await retry.json()).application.id).toBe(persisted.id);

    const other = await browser.newContext();
    const admin = await browser.newContext();
    try {
      const otherPage = await other.newPage();
      await loadRole(otherPage, "outsider");
      await otherPage.goto(origin + "/student/elite-club");
      await expect(otherPage.getByText("بدون درخواست", { exact: true })).toBeVisible();
      await expect(otherPage.getByText(persisted.id, { exact: true })).toHaveCount(0);
      expect((await otherPage.goto(origin + inbox))?.status()).toBe(404);
      const reviewPath = `/api/admin/elite-intake/${persisted.id}/review`;
      expect((await other.request.post(origin + reviewPath, { data: {}, headers: { Origin: origin } })).status()).toBe(403);
      const adminPage = await admin.newPage();
      await loadRole(adminPage, "reviewer");
      await adminPage.goto(origin + inbox);
      const row = adminPage.getByRole("listitem").filter({ hasText: persisted.id });
      await expect(row).toBeVisible();
      expect((await admin.request.post(origin + reviewPath, { data: {}, headers: { Origin: "https://other.example.test" } })).status()).toBe(403);
      expect((await admin.request.post(origin + reviewPath, { data: { status: "accepted" }, headers: { Origin: origin } })).status()).toBe(400);
      await row.getByRole("button", { name: "ثبت بررسی" }).click();
      await expect(row.getByText("بررسی ثبت شد؛ تصمیم نهایی هنوز ثبت نشده است.")).toBeVisible();
      expect((await admin.request.post(origin + reviewPath, { data: {}, headers: { Origin: origin } })).status()).toBe(409);

      await page.reload();
      await expect(page.getByText("بررسی ثبت شد", { exact: true })).toBeVisible();
      await expect(page.getByText("ثبت یا بررسی درخواست به معنی عضویت، قبولی یا دریافت حمایت نیست.")).toBeVisible();
      const [reviewed] = await db.select().from(denaEliteIntake).where(eq(denaEliteIntake.id, persisted.id));
      expect(reviewed).toMatchObject({ status: "reviewed", reviewedBy: ids.reviewer });
      expect(reviewed.reviewedAt).toBeInstanceOf(Date);
      const decisionPath = `/api/admin/elite-intake/${persisted.id}/decision`;
      const memberPath = "/student/elite-club/member";
      expect((await page.goto(origin + memberPath))?.status()).toBe(404);
      expect((await other.request.post(origin + decisionPath, { data: { decision: "approved" }, headers: { Origin: origin } })).status()).toBe(403);
      expect((await admin.request.post(origin + decisionPath, {
        data: { decision: "approved", reviewer: ids.outsider }, headers: { Origin: origin },
      })).status()).toBe(400);
      expect((await admin.request.post(origin + decisionPath, {
        data: { decision: "approved" }, headers: { Origin: "https://other.example.test" },
      })).status()).toBe(403);
      await row.getByLabel("تصمیم نهایی عضویت").selectOption("approved");
      await row.getByRole("button", { name: "ثبت تصمیم نهایی" }).click();
      await expect(row).toHaveCount(0);
      expect((await admin.request.post(origin + decisionPath, { data: { decision: "rejected" }, headers: { Origin: origin } })).status()).toBe(409);
      await page.goto(origin + "/student/elite-club");
      await expect(page.getByText("عضویت تأیید شد", { exact: true })).toBeVisible();
      await page.getByRole("link", { name: "مشاهدهٔ عضویت من" }).click();
      await expect(page.getByRole("heading", { name: "عضویت تأییدشدهٔ باشگاه نخبگان" })).toBeVisible();
      await expect(page.getByText(persisted.id, { exact: true })).toBeVisible();
      expect((await otherPage.goto(origin + memberPath))?.status()).toBe(404);

      const self = await admin.request.post(origin + submitPath, { data: {}, headers: { Origin: origin } });
      expect(self.status()).toBe(201);
      const selfId = (await self.json()).application.id;
      expect((await admin.request.post(origin + `/api/admin/elite-intake/${selfId}/decision`, {
        data: { decision: "approved" }, headers: { Origin: origin },
      })).status()).toBe(403);

      await otherPage.goto(origin + "/student/elite-club");
      await otherPage.getByRole("button", { name: "ثبت درخواست بررسی عضویت" }).click();
      await expect(otherPage.getByText("در انتظار بررسی", { exact: true })).toBeVisible();
      const [otherApplication] = await db.select().from(denaEliteIntake).where(eq(denaEliteIntake.studentUserId, ids.outsider));
      await adminPage.reload();
      await expect(adminPage.getByText(selfId, { exact: true })).toHaveCount(0);
      const otherRow = adminPage.getByRole("listitem").filter({ hasText: otherApplication.id });
      await otherRow.getByLabel("تصمیم نهایی عضویت").selectOption("rejected");
      await otherRow.getByRole("button", { name: "ثبت تصمیم نهایی" }).click();
      await expect(otherRow).toHaveCount(0);
      await otherPage.reload();
      await expect(otherPage.getByText("درخواست عضویت رد شد", { exact: true })).toBeVisible();
      expect((await otherPage.goto(origin + memberPath))?.status()).toBe(404);

      const decisions = await db.select().from(denaEliteIntake)
        .where(inArray(denaEliteIntake.id, [persisted.id, otherApplication.id]));
      expect(decisions).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: persisted.id, status: "approved", decidedBy: ids.reviewer, decidedAt: expect.any(Date), reviewedAt: reviewed.reviewedAt }),
        expect.objectContaining({ id: otherApplication.id, status: "rejected", decidedBy: ids.reviewer, decidedAt: expect.any(Date), reviewedAt: null }),
      ]));
      const events = await db.select().from(auditLogs).where(eq(auditLogs.actorId, ids.reviewer));
      expect(events).toHaveLength(2);
      expect(events).toEqual(expect.arrayContaining([
        expect.objectContaining({ entityId: persisted.id, entityType: "ELITE_CLUB_APPLICATION", action: "elite.membership.approved" }),
        expect.objectContaining({ entityId: otherApplication.id, entityType: "ELITE_CLUB_APPLICATION", action: "elite.membership.rejected" }),
      ]));
      const roles = await db.select({ role: memberships.role }).from(memberships).where(eq(memberships.userId, ids.student));
      expect(roles).toEqual([{ role: "student" }]);
    } finally { await Promise.all([other.close(), admin.close()]); }
  });
});

import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { TokenVerifier } from "livekit-server-sdk";
import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  auditLogs, financialEntries, financialJournals, instituteServiceCatalog,
  instituteServiceCalls, instituteServiceOrders, memberships, serviceCallFollowUps,
  serviceCallMediaEvents, serviceTimeLedger, serviceOrderMessages,
  serviceOrderAttachments, session, user, verifiedEntities,
  educatorInstituteAffiliations, independentEducatorProfiles, privateTeacherBookings,
  counselingCaseAssignments, courses, courseTeamMembers, roleApplications,
} from "../../src/db/schema";
import { captureInstituteServiceOrderPayment } from "../../src/server/finance/service-order-payments";
import { endInstituteServiceCall, startInstituteServiceCall } from "../../src/server/institute/service-calls";
import { recordInstituteServiceCallUsage } from "../../src/server/institute/service-call-usage";
import { recordLiveKitPresenceEvent } from "../../src/server/institute/livekit-usage";
import { inspectPrivateTeacherMediaEligibility } from "../../src/server/institute/private-teacher-media-preflight";
import { getPrivateTeacherInstituteWorkspace, schedulePrivateTeacher } from "../../src/server/institute/private-teacher-bookings";
import { getAdminCallReconciliation } from "../../src/server/admin/service-call-reconciliation";

test.describe.configure({ mode: "serial" });

test.describe("institute service order guardian consent", () => {
  const db = getDb();
  const users = {
    admin: randomUUID(), institute: randomUUID(), otherInstitute: randomUUID(),
    student: randomUUID(),
  };
  const tokens = {
    admin: randomUUID(), institute: randomUUID(), otherInstitute: randomUUID(), student: randomUUID(),
  };
  const instituteId = randomUUID();
  const otherInstituteId = randomUUID();
  const serviceId = randomUUID();
  const noConsentServiceId = randomUUID();
  const orderId = randomUUID();
  const orderIdempotencyKey = randomUUID();
  let concurrentlyCreatedOrderId: string | undefined;
  const createdServiceCallIds: string[] = [];
  const consentPath = `/api/institute/service-orders/${orderId}/consent`;

  async function client(as?: keyof typeof tokens): Promise<APIRequestContext> {
    const cookie = as ? await serializeSignedCookie(
      "better-auth.session_token", tokens[as], process.env.BETTER_AUTH_SECRET!,
    ) : undefined;
    return request.newContext({ baseURL: "http://localhost:3000",
      extraHTTPHeaders: cookie ? { Cookie: cookie.split(";")[0] } : {} });
  }
  const post = (ctx: APIRequestContext, path: string, data: object) =>
    ctx.post(path, { data, headers: { Origin: "http://localhost:3000" } });

  test.beforeAll(async () => {
    await db.insert(user).values(Object.entries(users).map(([name, id]) => ({
      id, name, email: `${id}@service-consent.example.test`,
    })));
    await db.insert(verifiedEntities).values([
      { id: instituteId, role: "institute", name: "service consent institute",
        evidenceReference: "test/service-consent-institute", verifiedByUserId: users.admin },
      { id: otherInstituteId, role: "institute", name: "other service institute",
        evidenceReference: "test/other-service-consent-institute", verifiedByUserId: users.admin },
    ]);
    await db.insert(memberships).values([
      { userId: users.admin, role: "admin" },
      { userId: users.institute, role: "institute", instituteId },
      { userId: users.otherInstitute, role: "institute", instituteId: otherInstituteId },
      { userId: users.student, role: "student" },
    ]);
    const expiresAt = new Date(Date.now() + 3_600_000);
    await db.insert(session).values(Object.entries(tokens).map(([name, token]) => ({
      userId: users[name as keyof typeof tokens], token, expiresAt,
    })));
    await db.insert(instituteServiceCatalog).values({
      id: serviceId, instituteId, createdByUserId: users.institute,
      title: "مشاورهٔ آزمایشی", category: "consultation",
      description: "خدمت آزمایشی برای آزمون جریان رضایت سرپرست.",
      priceToman: 200_000, includedMinutes: 60, validityDays: 30,
      guardianConsentRequired: true, cancellationPolicy: "درخواست پرداخت‌نشده قابل لغو است.",
      status: "active",
    });
    await db.insert(instituteServiceCatalog).values({
      id: noConsentServiceId, instituteId, createdByUserId: users.institute,
      title: "خدمت آزمایشی بدون سهمیه", category: "support",
      description: "برای آزمون درخواست تکراری و لغو قبل از پرداخت.",
      priceToman: 50_000, includedMinutes: null, validityDays: null,
      guardianConsentRequired: false, cancellationPolicy: "درخواست پرداخت‌نشده قابل لغو است.",
      status: "active",
    });
    await db.insert(instituteServiceOrders).values({
      id: orderId, idempotencyKey: randomUUID(), studentUserId: users.student,
      serviceId, instituteId, serviceTitleSnapshot: "مشاورهٔ آزمایشی",
      categorySnapshot: "consultation", priceToman: 200_000,
      grossRials: 2_000_000, denaShareRials: 200_000, instituteShareRials: 1_800_000,
      commissionBasisPoints: 1_000, includedMinutes: 60, validityDays: 30,
      guardianConsentRequired: true, status: "awaiting_guardian_consent",
    });
  });

  test.afterAll(async () => {
    await db.delete(serviceOrderAttachments).where(eq(serviceOrderAttachments.serviceOrderId, orderId));
    await db.delete(serviceOrderMessages).where(eq(serviceOrderMessages.serviceOrderId, orderId));
    if (createdServiceCallIds.length) {
      await db.delete(serviceCallFollowUps).where(inArray(
        serviceCallFollowUps.serviceCallId, createdServiceCallIds,
      ));
      await db.delete(serviceCallMediaEvents).where(inArray(
        serviceCallMediaEvents.serviceCallId, createdServiceCallIds,
      ));
      await db.delete(auditLogs).where(and(
        eq(auditLogs.entityType, "SERVICE_CALL"), inArray(auditLogs.entityId, createdServiceCallIds),
      ));
      await db.delete(instituteServiceCalls).where(inArray(instituteServiceCalls.id, createdServiceCallIds));
    }
    await db.delete(serviceTimeLedger).where(eq(serviceTimeLedger.serviceOrderId, orderId));
    await db.delete(auditLogs).where(and(
      eq(auditLogs.entityType, "SERVICE_ORDER"), eq(auditLogs.entityId, orderId),
    ));
    await db.delete(instituteServiceOrders).where(eq(instituteServiceOrders.id, orderId));
    if (concurrentlyCreatedOrderId) {
      await db.delete(auditLogs).where(and(
        eq(auditLogs.entityType, "SERVICE_ORDER"),
        eq(auditLogs.entityId, concurrentlyCreatedOrderId),
      ));
      await db.delete(instituteServiceOrders).where(
        eq(instituteServiceOrders.id, concurrentlyCreatedOrderId),
      );
    }
    await db.delete(instituteServiceCatalog).where(inArray(
      instituteServiceCatalog.id, [serviceId, noConsentServiceId],
    ));
    await db.delete(session).where(inArray(session.userId, Object.values(users)));
    await db.delete(memberships).where(inArray(memberships.userId, Object.values(users)));
    await db.delete(verifiedEntities).where(inArray(
      verifiedEntities.id, [instituteId, otherInstituteId],
    ));
    await db.delete(user).where(inArray(user.id, Object.values(users)));
  });

  test("scopes confirmation and aggregate summary to the responsible institute", async ({ page }) => {
    const anonymous = await client();
    expect((await post(anonymous, consentPath, { consentConfirmed: true })).status()).toBe(401);
    await anonymous.dispose();

    const student = await client("student");
    expect((await post(student, consentPath, { consentConfirmed: true })).status()).toBe(404);
    const detailPath = "/student/services/orders/" + orderId;
    const catalog = await student.get("/student/services");
    expect(catalog.status()).toBe(200);
    expect(await catalog.text()).toContain("/student/services/" + serviceId);
    const servicePage = await student.get("/student/services/" + serviceId);
    expect(servicePage.status()).toBe(200);
    const serviceHtml = await servicePage.text();
    expect(serviceHtml).toContain("مشاورهٔ آزمایشی");
    expect(serviceHtml).toContain("هزینهٔ فعلی اعلام‌شده");
    expect(serviceHtml).toContain(detailPath);
    expect(serviceHtml).toContain("در انتظار تأیید مؤسسه دربارهٔ رضایت");
    expect((await student.get("/student/services/" + randomUUID())).status()).toBe(404);
    const pendingDetail = await student.get(detailPath);
    expect(pendingDetail.status()).toBe(200);
    expect(await pendingDetail.text()).toContain("پیگیری رضایت سرپرست");
    const consentView = await student.get(detailPath + "/consent");
    expect(consentView.status()).toBe(200);
    expect(await consentView.text()).toContain("در انتظار تأیید مؤسسه");
    expect((await student.get("/student/services/orders/" + randomUUID())).status()).toBe(404);
    const signedStudentForNav = await serializeSignedCookie(
      "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
    );
    const navCookie = signedStudentForNav.split(";")[0];
    await page.context().addCookies([{
      name: "better-auth.session_token", value: navCookie.slice(navCookie.indexOf("=") + 1),
      url: "http://localhost:3000",
    }]);
    for (const width of [375, 900]) {
      await page.setViewportSize({ width, height: 900 });
      for (const [route, current] of [
        ["/student/services", "مرکز خدمات"],
        ["/student/services/" + serviceId, "مرکز خدمات"],
        ["/student/services/orders", "خدمات من"],
        [detailPath, "خدمات من"],
        [detailPath + "/consent", "خدمات من"],
      ]) {
        await page.goto("http://localhost:3000" + route);
        const nav = page.getByRole("navigation", { name: "ناوبری خدمات دانش‌آموز" });
        await expect(nav).toBeVisible();
        await expect(nav.getByRole("link", { name: current, exact: true })).toHaveAttribute("aria-current", "page");
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
      }
    }
    const [unchanged] = await db.select().from(instituteServiceOrders).where(eq(instituteServiceOrders.id, orderId));
    expect(unchanged.status).toBe("awaiting_guardian_consent");
    expect(unchanged.guardianConsentConfirmedAt).toBeNull();
    await student.dispose();

    const institute = await client("institute");
    expect((await institute.get("/student/services/orders/" + orderId)).status()).toBe(404);
    expect((await institute.get("/student/services/orders/" + orderId + "/consent")).status()).toBe(404);
    expect((await institute.get("/student/services/" + serviceId)).status()).toBe(404);
    const inbox = await institute.get("/institute/service-orders");
    expect(inbox.status()).toBe(200);
    expect(await inbox.text()).toContain(
      "تأیید می‌کنم رضایت سرپرست برای همین درخواست خدمت اخذ شده است.",
    );
    const initialSummary = await (await institute.get("/api/institute/service-orders")).json();
    expect(initialSummary.summary).toEqual({
      total: 1,
      statuses: {
        awaiting_guardian_consent: 1,
        awaiting_payment: 0,
        paid: 0,
        cancelled: 0,
      },
    });
    expect((await institute.post(consentPath, {
      data: { consentConfirmed: true }, headers: { Origin: "https://attacker.invalid" },
    })).status()).toBe(403);
    expect((await post(institute, consentPath, { consentConfirmed: false })).status()).toBe(400);

    const otherInstitute = await client("otherInstitute");
    expect((await post(otherInstitute, consentPath, { consentConfirmed: true })).status()).toBe(404);
    const emptyInbox = await otherInstitute.get("/api/institute/service-orders");
    expect(emptyInbox.status()).toBe(200);
    expect((await emptyInbox.json()).summary).toEqual({
      total: 0,
      statuses: {
        awaiting_guardian_consent: 0,
        awaiting_payment: 0,
        paid: 0,
        cancelled: 0,
      },
    });
    await otherInstitute.dispose();

    await expect(captureInstituteServiceOrderPayment({
      orderId,
      gatewayEventId: `gateway-test-${randomUUID()}`,
      grossRials: 2_000_000,
    })).rejects.toMatchObject({ kind: "order_not_payable" });

    const first = await post(institute, consentPath, { consentConfirmed: true });
    expect(first.status()).toBe(200);
    expect(await first.json()).toMatchObject({
      order: { id: orderId, status: "awaiting_payment", duplicate: false },
    });
    const replay = await post(institute, consentPath, { consentConfirmed: true });
    expect(await replay.json()).toMatchObject({
      order: { id: orderId, status: "awaiting_payment", duplicate: true },
    });

    const [order] = await db.select().from(instituteServiceOrders)
      .where(eq(instituteServiceOrders.id, orderId));
    expect(order?.status).toBe("awaiting_payment");
    expect(order?.paidAt).toBeNull();
    expect(order?.guardianConsentConfirmedAt).toBeInstanceOf(Date);
    expect(order?.guardianConsentConfirmedByUserId).toBe(users.institute);
    expect(await db.select().from(auditLogs).where(and(
      eq(auditLogs.action, "institute.service_order.guardian_consent_confirmed"),
      eq(auditLogs.entityId, orderId),
    ))).toHaveLength(1);
    const updatedInbox = await institute.get("/institute/service-orders");
    expect(await updatedInbox.text()).toContain("تأیید مؤسسه ثبت شده");
    const updatedSummary = await (await institute.get("/api/institute/service-orders")).json();
    expect(updatedSummary.summary.statuses.awaiting_payment).toBe(1);
    expect(updatedSummary.summary.statuses.paid).toBe(0);

    const studentAfter = await client("student");
    const studentHistory = await studentAfter.get("/student/services/orders");
    expect(studentHistory.status()).toBe(200);
    expect(await studentHistory.text()).toContain(
      "تأیید مؤسسه دربارهٔ رضایت سرپرست ثبت شده است.",
    );
    expect(await studentHistory.text()).toContain("هیچ مبلغی دریافت نشده است.");
    const updatedDetail = await studentAfter.get("/student/services/orders/" + orderId);
    expect(updatedDetail.status()).toBe(200);
    expect(await updatedDetail.text()).toContain("در انتظار پرداخت");
    const noLongerPending = await studentAfter.get("/student/services/orders/" + orderId + "/consent", { maxRedirects: 0 });
    expect(noLongerPending.status()).toBe(307);
    expect(noLongerPending.headers().location).toBe("/student/services/orders/" + orderId);
    await studentAfter.dispose();
    await institute.dispose();
  });

  test("pages and filters the scoped consultation and support queue in the browser", async ({ page }) => {
    const foreignServiceId = randomUUID();
    const foreignOrderId = randomUUID();
    const fixtures = Array.from({ length: 32 }, (_, index) => ({
      id: randomUUID(), idempotencyKey: randomUUID(), studentUserId: users.student,
      serviceId: noConsentServiceId, instituteId, categorySnapshot: "support",
      serviceTitleSnapshot: `درخواست پشتیبانی صف ${index}`, status: "cancelled" as const,
      priceToman: 50_000, grossRials: 500_000, denaShareRials: 50_000, instituteShareRials: 450_000,
      guardianConsentRequired: false,
      // Identical timestamps deliberately exercise the UUID tie-break.
      createdAt: new Date("2026-01-01T10:00:00Z"),
    }));
    try {
      await db.insert(instituteServiceCatalog).values({
        id: foreignServiceId, instituteId: otherInstituteId, createdByUserId: users.otherInstitute,
        title: "پشتیبانی مؤسسه دیگر", category: "support", description: "خدمت آزمایشی مؤسسه دیگر",
        priceToman: 50_000, guardianConsentRequired: false, cancellationPolicy: "درخواست قابل لغو است.",
        status: "active",
      });
      await db.insert(instituteServiceOrders).values([
        ...fixtures,
        {
          ...fixtures[0], id: foreignOrderId, idempotencyKey: randomUUID(), instituteId: otherInstituteId,
          serviceId: foreignServiceId, serviceTitleSnapshot: "درخواست مؤسسه دیگر",
        },
      ]);
      const signed = await serializeSignedCookie(
        "better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!,
      );
      const cookie = signed.split(";")[0];
      await page.context().addCookies([{
        name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1),
        url: "http://localhost:3000",
      }]);
      const origin = "http://localhost:3000/institute/service-orders";
      await page.goto(origin);
      await page.getByLabel("نوع خدمت", { exact: true }).selectOption("support");
      await page.getByLabel("وضعیت درخواست", { exact: true }).selectOption("cancelled");
      await page.getByRole("button", { name: "اعمال فیلترها" }).click();
      const queueItems = page.getByRole("list", { name: "درخواست‌های این صفحه" }).getByRole("heading", { level: 3 });
      await expect(queueItems).toHaveCount(30);
      const firstTitles = await queueItems.allTextContents();
      expect(firstTitles.every((title) => title.startsWith("درخواست پشتیبانی صف "))).toBe(true);
      await page.getByRole("link", { name: "درخواست‌های قدیمی‌تر" }).click();
      await expect(page.getByLabel("نوع خدمت", { exact: true })).toHaveValue("support");
      await expect(page.getByLabel("وضعیت درخواست", { exact: true })).toHaveValue("cancelled");
      await expect(queueItems).toHaveCount(2);
      expect(new Set([...firstTitles, ...await queueItems.allTextContents()]).size).toBe(32);
      await expect(page.getByRole("link", { name: "درخواست‌های قدیمی‌تر" })).toHaveCount(0);

      await page.goto(origin + `?category=support&status=cancelled&before=${foreignOrderId}`);
      await expect(page.getByText("درخواست قدیمی‌تری پیدا نشد.")).toBeVisible();
      await expect(queueItems).toHaveCount(0);
      await expect(page.getByText("درخواست مؤسسه دیگر", { exact: true })).toHaveCount(0);
      await page.getByRole("link", { name: "درخواست‌های جدیدتر" }).click();
      await expect(queueItems).toHaveCount(30);
      await page.getByLabel("نوع خدمت", { exact: true }).selectOption("consultation");
      await page.getByRole("button", { name: "اعمال فیلترها" }).click();
      await expect(page.getByText("درخواستی مطابق فیلترها پیدا نشد.")).toBeVisible();
    } finally {
      await db.delete(instituteServiceOrders).where(inArray(
        instituteServiceOrders.id, [...fixtures.map(item => item.id), foreignOrderId],
      ));
      await db.delete(instituteServiceCatalog).where(eq(instituteServiceCatalog.id, foreignServiceId));
    }
  });

  test("captures a verified payment once with an atomic balanced journal", async ({ page }) => {
    const gatewayEventId = `gateway-test-${randomUUID()}`;
    const captured = await captureInstituteServiceOrderPayment({
      orderId, gatewayEventId, grossRials: 2_000_000,
    });
    expect(captured).toEqual({ orderId, status: "paid", duplicate: false });

    const replay = await captureInstituteServiceOrderPayment({
      orderId, gatewayEventId, grossRials: 2_000_000,
    });
    expect(replay).toEqual({ orderId, status: "paid", duplicate: true });
    await expect(captureInstituteServiceOrderPayment({
      orderId, gatewayEventId: `gateway-test-${randomUUID()}`, grossRials: 2_000_000,
    })).rejects.toMatchObject({ kind: "event_reused" });
    await expect(captureInstituteServiceOrderPayment({
      orderId, gatewayEventId: `gateway-test-${randomUUID()}`, grossRials: 1_999_999,
    })).rejects.toMatchObject({ kind: "amount_mismatch" });

    const [order] = await db.select().from(instituteServiceOrders)
      .where(eq(instituteServiceOrders.id, orderId));
    expect(order?.status).toBe("paid");
    expect(order?.paidAt).toBeInstanceOf(Date);
    const [journal] = await db.select().from(financialJournals)
      .where(eq(financialJournals.eventKey, `service-payment:${gatewayEventId}`));
    expect(journal).toMatchObject({
      sourceId: orderId,
      revenueStream: "institute_service",
      eventType: "payment_captured",
    });
    const entries = await db.select().from(financialEntries)
      .where(eq(financialEntries.journalId, journal!.id));
    expect(entries).toHaveLength(3);
    expect(entries.reduce((sum, entry) => sum + entry.debitRials, 0)).toBe(2_000_000);
    expect(entries.reduce((sum, entry) => sum + entry.creditRials, 0)).toBe(2_000_000);
    const quotaGrants = await db.select().from(serviceTimeLedger)
      .where(eq(serviceTimeLedger.serviceOrderId, orderId));
    expect(quotaGrants).toHaveLength(1);
    expect(quotaGrants[0]).toMatchObject({
      eventKey: `service-quota-grant:${orderId}`, eventType: "grant", seconds: 3_600,
      serviceSessionId: null,
    });
    const student = await client("student");
    const studentPage = await student.get("/student/services/orders");
    expect(await studentPage.text()).toContain("ماندهٔ ثبت‌شده");
    expect(await studentPage.text()).toContain("۶۰ دقیقه");
    await student.dispose();
    const institute = await client("institute");
    const institutePage = await institute.get("/institute/service-orders");
    expect(await institutePage.text()).toContain("مصرف ثبت‌شده");
    expect(await institutePage.text()).toContain("۶۰ دقیقه");

    const cookie = await serializeSignedCookie(
      "better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!,
    );
    const cookiePair = cookie.split(";")[0];
    const cookieSeparator = cookiePair.indexOf("=");
    await page.context().addCookies([{
      name: cookiePair.slice(0, cookieSeparator),
      value: cookiePair.slice(cookieSeparator + 1),
      url: "http://localhost:3000",
    }]);
    await page.goto("http://localhost:3000/institute/service-orders");
    const orderCard = page.locator("li").filter({ hasText: `کد درخواست ${orderId.slice(0, 8)}` });
    const plannedAt = new Date(Date.now() + 120_000);
    const localDateTime = `${plannedAt.getFullYear()}-${String(plannedAt.getMonth() + 1).padStart(2, "0")}-${String(plannedAt.getDate()).padStart(2, "0")}T${String(plannedAt.getHours()).padStart(2, "0")}:${String(plannedAt.getMinutes()).padStart(2, "0")}`;
    await orderCard.getByLabel("زمان جلسه").fill(localDateTime);
    const scheduleResponsePromise = page.waitForResponse((response) =>
      response.url().endsWith(`/api/institute/service-orders/${orderId}/calls`) &&
      response.request().method() === "POST",
    );
    await orderCard.getByRole("button", { name: "زمان‌بندی جلسه" }).click();
    const scheduleResponse = await scheduleResponsePromise;
    expect(scheduleResponse.status()).toBe(201);
    const [browserCall] = await db.select({ id: instituteServiceCalls.id })
      .from(instituteServiceCalls).where(and(
        eq(instituteServiceCalls.serviceOrderId, orderId),
        eq(instituteServiceCalls.status, "scheduled"),
      )).limit(1);
    if (!browserCall) throw new Error("UI did not create a scheduled service call");
    createdServiceCallIds.push(browserCall.id);
    await expect(orderCard.getByText("زمان‌بندی‌شده")).toBeVisible();
    await orderCard.getByRole("button", { name: "لغو جلسه" }).last().click();
    await expect(orderCard.getByText("لغوشده")).toBeVisible();
    await institute.dispose();
  });

  test("paid service conversation scopes participants, replay and unavailable storage", async ({ page }) => {
    const messagesPath = "/api/service-orders/" + orderId + "/messages";
    const attachmentsPath = "/api/service-orders/" + orderId + "/attachments";
    const unauthenticated = await client();
    expect((await unauthenticated.get(messagesPath)).status()).toBe(404);
    expect((await unauthenticated.get(attachmentsPath)).status()).toBe(401);
    expect((await post(unauthenticated, messagesPath, {
      body: "anonymous", idempotencyKey: randomUUID(),
    })).status()).toBe(404);
    await unauthenticated.dispose();

    const outsider = await client("otherInstitute");
    expect((await outsider.get(messagesPath)).status()).toBe(404);
    expect((await post(outsider, messagesPath, {
      body: "foreign organization", idempotencyKey: randomUUID(),
    })).status()).toBe(404);
    expect((await outsider.get(attachmentsPath)).status()).toBe(404);
    // Check authorization before revealing scanner availability.
    expect((await outsider.post(attachmentsPath, {
      data: { files: "invalid" }, headers: { Origin: "http://localhost:3000" },
    })).status()).toBe(404);
    await outsider.dispose();

    const student = await client("student");
    const institute = await client("institute");
    expect((await student.get("/api/service-orders/" + randomUUID() + "/messages")).status()).toBe(404);
    expect((await student.post(messagesPath, { data: {
      body: "forged origin", idempotencyKey: randomUUID(),
    }, headers: { Origin: "https://attacker.invalid" } })).status()).toBe(403);
    expect((await post(student, messagesPath, {
      body: "x".repeat(4001), idempotencyKey: randomUUID(),
    })).status()).toBe(400);
    expect((await post(student, messagesPath, {
      body: "contains unknown field", idempotencyKey: randomUUID(), role: "admin",
    })).status()).toBe(400);

    // Reject oversized transport bodies before JSON parsing or persistence.
    expect((await post(student, messagesPath, {
      body: "x".repeat(36_004), idempotencyKey: randomUUID(),
    })).status()).toBe(413);
    // Preserve the existing character-based limit for multibyte JSON.
    expect((await post(student, messagesPath, {
      body: "漢".repeat(4001), idempotencyKey: randomUUID(),
    })).status()).toBe(400);
    expect((await post(student, messagesPath, {
      body: "آ".repeat(12_001), idempotencyKey: randomUUID(),
    })).status()).toBe(413);

    const firstKey = randomUUID();
    const first = await post(student, messagesPath, {
      body: "پیام آزمایشی دانش‌آموز", idempotencyKey: firstKey,
    });
    expect(first.status()).toBe(201);
    const firstBody = await first.json();
    expect(firstBody.message).toMatchObject({
      body: "پیام آزمایشی دانش‌آموز", duplicate: false,
      senderUserId: users.student,
    });

    const replay = await post(student, messagesPath, {
      body: "پیام آزمایشی دانش‌آموز", idempotencyKey: firstKey,
    });
    expect(replay.status()).toBe(200);
    expect((await replay.json()).message).toMatchObject({
      id: firstBody.message.id, duplicate: true,
    });
    expect((await post(student, messagesPath, {
      body: "متن متفاوت با همان شناسه", idempotencyKey: firstKey,
    })).status()).toBe(409);

    // Two simultaneous retries must not produce duplicate messages.
    const concurrentKey = randomUUID();
    const [raceA, raceB] = await Promise.all([
      post(student, messagesPath, { body: "پیام هم‌زمان", idempotencyKey: concurrentKey }),
      post(student, messagesPath, { body: "پیام هم‌زمان", idempotencyKey: concurrentKey }),
    ]);
    expect([raceA.status(), raceB.status()].sort()).toEqual([200, 201]);
    const [responseA, responseB] = await Promise.all([raceA.json(), raceB.json()]);
    expect(responseA.message.id).toBe(responseB.message.id);

    const fromInstitute = await post(institute, messagesPath, {
      body: "پاسخ مؤسسه", idempotencyKey: randomUUID(),
    });
    expect(fromInstitute.status()).toBe(201);
    const studentConversation = await student.get(messagesPath);
    const instituteConversation = await institute.get(messagesPath);
    expect(studentConversation.status()).toBe(200);
    expect(instituteConversation.status()).toBe(200);
    const studentData = (await studentConversation.json()).conversation;
    const instituteData = (await instituteConversation.json()).conversation;
    expect(studentData.role).toBe("student");
    expect(instituteData.role).toBe("institute");
    expect(studentData.messages.map((message: { body: string }) => message.body))
      .toEqual(expect.arrayContaining(["پیام آزمایشی دانش‌آموز", "پیام هم‌زمان", "پاسخ مؤسسه"]));
    expect(studentData.messages).toHaveLength(3);
    expect(instituteData.messages).toHaveLength(3);
    expect(studentConversation.headers()["cache-control"]).toContain("no-store");

    const files = await student.get(attachmentsPath);
    expect(files.status()).toBe(200);
    expect(await files.json()).toMatchObject({
      attachments: [], uploadAvailable: false,
    });
    expect((await student.post(attachmentsPath, {
      data: { files: "invalid" }, headers: { Origin: "http://localhost:3000" },
    })).status()).toBe(503); // No configured scanner: fail closed
    expect((await student.get(attachmentsPath + "/" + randomUUID())).status()).toBe(404);

    const signedStudent = await serializeSignedCookie(
      "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
    );
    const cookiePair = signedStudent.split(";")[0];
    await page.context().addCookies([{
      name: "better-auth.session_token", value: cookiePair.slice(cookiePair.indexOf("=") + 1),
      url: "http://localhost:3000",
    }]);
    await page.setViewportSize({ width: 900, height: 900 });
    await page.goto("http://localhost:3000/service-orders/" + orderId + "/messages");
    await expect(page.getByRole("navigation", { name: "ناوبری خدمات دانش‌آموز" }).getByRole("link", { name: "خدمات من", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { name: "مشاورهٔ آزمایشی" })).toBeVisible();
    await expect(page.getByText("پیام آزمایشی دانش‌آموز")).toBeVisible();
    await expect(page.getByText("پاسخ مؤسسه")).toBeVisible();
    await expect(page.getByText("ذخیره‌سازی امن یا اسکن فایل در این محیط تنظیم نشده است.")).toBeVisible();
    await expect(page.getByRole("button", { name: "اشتراک‌گذاری فایل" })).toBeDisabled();
    await page.getByRole("textbox", { name: "متن پیام" }).fill("پیام ثبت‌شده از مرورگر");
    const sent = page.waitForResponse((response) =>
      response.url().endsWith(messagesPath) && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "ارسال پیام" }).click();
    expect((await sent).status()).toBe(201);
    await expect(page.getByText("پیام ثبت‌شده از مرورگر")).toBeVisible();

    await Promise.all([student.dispose(), institute.dispose()]);
  });

  test("scopes call scheduling to paid consented service quotas and audits its lifecycle", async ({ page }) => {
    const scheduledAt = new Date(Date.now() + 60_000).toISOString();
    const idempotencyKey = randomUUID();
    const path = `/api/institute/service-orders/${orderId}/calls`;
    const anonymous = await client();
    expect((await post(anonymous, path, { scheduledAt, idempotencyKey })).status()).toBe(401);
    await anonymous.dispose();

    const student = await client("student");
    expect((await post(student, path, { scheduledAt, idempotencyKey })).status()).toBe(404);
    await student.dispose();

    const otherInstitute = await client("otherInstitute");
    expect((await post(otherInstitute, path, { scheduledAt, idempotencyKey })).status()).toBe(404);
    await otherInstitute.dispose();

    const institute = await client("institute");
    const created = await post(institute, path, { scheduledAt, idempotencyKey });
    expect(created.status()).toBe(201);
    const createdBody = await created.json();
    const serviceCallId = createdBody.call.id as string;
    createdServiceCallIds.push(serviceCallId);
    expect(createdBody.call).toMatchObject({ status: "scheduled", duplicate: false });

    const replay = await post(institute, path, { scheduledAt, idempotencyKey });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({ call: {
      id: serviceCallId, status: "scheduled", duplicate: true,
    } });
    expect((await post(institute, path, {
      scheduledAt: new Date(Date.now() + 120_000).toISOString(), idempotencyKey,
    })).status()).toBe(409);
    expect((await post(institute, path, {
      scheduledAt, idempotencyKey: randomUUID(),
    })).status()).toBe(409);
    const earlyStart = await post(institute,
      `/api/institute/service-calls/${serviceCallId}`, { action: "start" });
    expect(earlyStart.status()).toBe(409);
    expect(await earlyStart.json()).toMatchObject({ error: "call_too_early" });

    // A signed provider join for a known scheduled (not started) room must
    // request shutdown without moving the lifecycle or recording usage.
    const scheduledJoin = {
      eventId: `scheduled-join-${randomUUID()}`, callId: serviceCallId,
      identity: users.student, kind: "joined" as const,
      occurredAt: new Date(Math.floor(Date.now() / 1_000) * 1_000),
    };
    expect(await recordLiveKitPresenceEvent(scheduledJoin)).toMatchObject({
      ignored: true, shouldEndRoom: true, connectedSeconds: 0,
    });
    const started = await startInstituteServiceCall(
      users.institute, serviceCallId, new Date(Date.parse(scheduledAt) + 1_000),
    );
    expect(started).toMatchObject({ status: "started", duplicate: false });
    const joinPath = `/api/service-calls/${serviceCallId}/token`;
    const anonymousJoin = await client();
    expect((await post(anonymousJoin, joinPath, {})).status()).toBe(401);
    await anonymousJoin.dispose();
    const unrelatedInstitute = await client("otherInstitute");
    expect((await post(unrelatedInstitute, joinPath, {})).status()).toBe(404);
    expect((await post(unrelatedInstitute,
      `/api/student/service-calls/${serviceCallId}/end`, {})).status()).toBe(404);
    await unrelatedInstitute.dispose();
    const instituteToken = await post(institute, joinPath, {});
    expect(instituteToken.status()).toBe(200);
    const instituteTokenBody = await instituteToken.json();
    expect(await new TokenVerifier(
      process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!,
    ).verify(instituteTokenBody.token)).toMatchObject({
      sub: users.institute, video: { room: serviceCallId, roomJoin: true, canPublishData: false },
    });
    expect(JSON.parse(Buffer.from(instituteTokenBody.token.split(".")[1], "base64url").toString("utf8")).video.canPublishSources)
      .toEqual(["camera", "microphone"]);

    const studentJoin = await client("student");
    // A booked student cannot bypass a suspended student membership by
    // using an active membership in the responsible institute.
    const [alternateMembership] = await db.insert(memberships).values({
      userId: users.student, role: "institute", instituteId,
    }).returning({ id: memberships.id });
    try {
      await db.update(memberships).set({ status: "suspended" }).where(and(
        eq(memberships.userId, users.student), eq(memberships.role, "student"),
      ));
      expect((await post(studentJoin, joinPath, {})).status()).toBe(404);
      const suspendedJoin = {
        eventId: `suspended-join-${randomUUID()}`, callId: serviceCallId,
        identity: users.student, kind: "joined" as const,
        occurredAt: new Date(Math.floor(Date.now() / 1_000) * 1_000),
      };
      for (let retry = 0; retry < 2; retry++) {
        expect(await recordLiveKitPresenceEvent(suspendedJoin)).toMatchObject({
          ignored: true, shouldEndRoom: false, removeParticipantIdentity: users.student,
          connectedSeconds: 0,
        });
      }
      const unrelatedJoin = { ...suspendedJoin, eventId: `unrelated-join-${randomUUID()}`, identity: users.otherInstitute };
      expect(await recordLiveKitPresenceEvent(unrelatedJoin)).toMatchObject({
        ignored: true, shouldEndRoom: false, removeParticipantIdentity: users.otherInstitute,
      });
      expect(await db.select().from(serviceCallMediaEvents).where(
        eq(serviceCallMediaEvents.serviceCallId, serviceCallId),
      )).toHaveLength(0);
      const deniedEnd = await post(studentJoin, `/api/student/service-calls/${serviceCallId}/end`, {});
      expect([403, 404]).toContain(deniedEnd.status());
      expect((await db.select().from(instituteServiceCalls).where(eq(instituteServiceCalls.id, serviceCallId)))[0].status).toBe("started");
    } finally {
      await db.update(memberships).set({ status: "active" }).where(and(
        eq(memberships.userId, users.student), eq(memberships.role, "student"),
      ));
      await db.delete(memberships).where(eq(memberships.id, alternateMembership!.id));
    }
    const tokenResponse = await post(studentJoin, joinPath, {});
    expect(tokenResponse.status()).toBe(200);
    const tokenBody = await tokenResponse.json();
    expect(tokenBody.url).toBe("wss://calls.example.test");
    const claims = await new TokenVerifier(
      process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!,
    ).verify(tokenBody.token);
    expect(claims).toMatchObject({
      sub: users.student,
      video: { room: serviceCallId, roomJoin: true, canPublish: true, canSubscribe: true, canPublishData: false },
    });
    expect(JSON.parse(Buffer.from(tokenBody.token.split(".")[1], "base64url").toString("utf8")).video.canPublishSources)
      .toEqual(["camera", "microphone"]);
    expect(tokenBody.expiresAt).toBeTruthy();
    await studentJoin.dispose();

    const signedStudent = await serializeSignedCookie(
      "better-auth.session_token", tokens.student, process.env.BETTER_AUTH_SECRET!,
    );
    const cookiePair = signedStudent.split(";")[0];
    const cookieSeparator = cookiePair.indexOf("=");
    await page.context().addCookies([{
      name: cookiePair.slice(0, cookieSeparator),
      value: cookiePair.slice(cookieSeparator + 1),
      url: "http://localhost:3000",
      httpOnly: true,
      sameSite: "Lax",
    }]);
    await page.goto("http://localhost:3000/student/services/orders");
    const liveCall = page.getByRole("region", { name: "تماس زنده" });
    await expect(liveCall).toBeVisible();
    const mediaDisclosure = liveCall.getByRole("checkbox").first();
    await expect(mediaDisclosure).not.toBeChecked();
    const audioOnly = liveCall.getByRole("checkbox", { name: "ورود فقط با صدا" });
    await expect(audioOnly).not.toBeChecked();
    const joinButton = liveCall.getByRole("button", { name: "ورود به جلسه" });
    await expect(joinButton).toBeDisabled();
    await mediaDisclosure.check();
    await expect(joinButton).toBeEnabled();
    expect(await startInstituteServiceCall(
      users.institute, serviceCallId, new Date(Date.parse(scheduledAt) + 2_000),
    )).toMatchObject({ status: "started", duplicate: true });
    await expect(recordInstituteServiceCallUsage({ providerId: "livekit", event: {
      callId: serviceCallId, eventId: `usage-event-${randomUUID()}`,
      state: "ended", billableSeconds: 17,
    } })).rejects.toMatchObject({ kind: "call_not_ended" });
    const followUpPath = `/api/institute/service-calls/${serviceCallId}/follow-up`;
    expect((await post(institute, followUpPath, {
      summary: "یادداشت پیش از پایان جلسه منتشر نمی‌شود.", nextSteps: [],
    })).status()).toBe(409);
    await db.update(instituteServiceCalls).set({ startedAt: new Date(Date.now() - 1_000) })
      .where(eq(instituteServiceCalls.id, serviceCallId));
    const studentEnds = await client("student");
    const endPath = `/api/student/service-calls/${serviceCallId}/end`;
    // Simulate an ambiguous gateway failure before sending the real end action.
    // No camera, microphone, or LiveKit connection is required to end a session.
    await page.route(`**${endPath}`, (route) => route.fulfill({ status: 503, json: { error: "Gateway unavailable" } }));
    await liveCall.getByRole("button", { name: "پایان جلسه", exact: true }).click();
    await liveCall.getByRole("button", { name: "تأیید پایان جلسه" }).click();
    await expect(liveCall.getByRole("button", { name: "تلاش مجدد برای پایان جلسه" })).toBeEnabled();
    await expect(liveCall.getByRole("button", { name: "ورود به جلسه" })).toHaveCount(0);
    await page.unroute(`**${endPath}`);
    await page.reload();
    await liveCall.getByRole("button", { name: "پایان جلسه", exact: true }).click();
    const studentEndResponse = page.waitForResponse((response) => response.url().endsWith(endPath) && response.request().method() === "POST");
    await liveCall.getByRole("button", { name: "تأیید پایان جلسه" }).click();
    const studentEnded = await studentEndResponse;
    expect(studentEnded.status()).toBe(200);
    expect(await studentEnded.json()).toMatchObject({
      call: { id: serviceCallId, status: "ended", duplicate: false },
    });
    await page.reload();
    const recovery = page.getByRole("region", { name: "بازیابی پایان جلسه" });
    await expect(recovery).toBeVisible();
    await expect(page.getByRole("region", { name: "تماس زنده" })).toHaveCount(0);
    const replayResponse = page.waitForResponse((response) => response.url().endsWith(endPath) && response.request().method() === "POST");
    await recovery.getByRole("button", { name: "تلاش مجدد برای بستن اتاق" }).click();
    expect(await (await replayResponse).json()).toMatchObject({ call: { id: serviceCallId, status: "ended", duplicate: true } });
    await expect(recovery.getByRole("status")).toHaveText("پایان جلسه از سرور تأیید شد.");
    expect(await (await post(studentEnds, endPath, {})).json()).toMatchObject({
      call: { id: serviceCallId, status: "ended", duplicate: true },
    });
    await studentEnds.dispose();
    expect(await endInstituteServiceCall(
      users.institute, serviceCallId, new Date(Date.parse(scheduledAt) + 4_000),
    )).toMatchObject({ status: "ended", duplicate: true });
    const unrelatedFollowUp = await client("otherInstitute");
    expect((await post(unrelatedFollowUp, followUpPath, {
      summary: "این متن برای دانش‌آموز به اشتراک گذاشته می‌شود.", nextSteps: [],
    })).status()).toBe(404);
    await unrelatedFollowUp.dispose();
    const published = await post(institute, followUpPath, {
      summary: "برنامهٔ مرور هفتگی با سه بازهٔ کوتاه آماده شد.",
      nextSteps: ["مرور فصل سوم تا پنجشنبه", "ثبت پرسش‌ها برای جلسهٔ بعد"],
    });
    expect(published.status()).toBe(200);
    expect(await published.json()).toMatchObject({ followUp: {
      serviceCallId,
      summary: "برنامهٔ مرور هفتگی با سه بازهٔ کوتاه آماده شد.",
      nextSteps: ["مرور فصل سوم تا پنجشنبه", "ثبت پرسش‌ها برای جلسهٔ بعد"],
    } });
    const endedCallJoin = await client("student");
    expect((await post(endedCallJoin, joinPath, {})).status()).toBe(404);
    await endedCallJoin.dispose();
    expect(await db.select().from(auditLogs).where(and(
      eq(auditLogs.entityType, "SERVICE_CALL"), eq(auditLogs.entityId, serviceCallId),
    ))).toHaveLength(4);
    const usageEventId = `usage-event-${randomUUID()}`;
    const usageInput = { providerId: "livekit", event: {
      callId: serviceCallId, eventId: usageEventId, state: "ended" as const, billableSeconds: 17,
    } };
    const [usageFirst, usageReplay] = await Promise.all([
      recordInstituteServiceCallUsage(usageInput),
      recordInstituteServiceCallUsage(usageInput),
    ]);
    expect([usageFirst.duplicate, usageReplay.duplicate].sort()).toEqual([false, true]);
    expect(usageFirst).toMatchObject({
      serviceOrderId: orderId, callId: serviceCallId,
      consumedSeconds: 17, remainingSeconds: 3_583,
    });
    expect(await db.select().from(serviceTimeLedger).where(and(
      eq(serviceTimeLedger.serviceOrderId, orderId),
      eq(serviceTimeLedger.serviceSessionId, serviceCallId),
      eq(serviceTimeLedger.eventType, "consume"),
    ))).toHaveLength(1);
    await expect(recordInstituteServiceCallUsage({
      providerId: "livekit",
      event: { ...usageInput.event, billableSeconds: 18 },
    })).rejects.toMatchObject({ kind: "event_reused" });
    await expect(recordInstituteServiceCallUsage({
      providerId: "livekit",
      event: { ...usageInput.event, eventId: `other-event-${randomUUID()}` },
    })).rejects.toMatchObject({ kind: "event_reused" });

    // Both authenticated usage writers share one settlement boundary.
    await expect(recordLiveKitPresenceEvent({
      eventId: `legacy-settled-finish-${randomUUID()}`, callId: serviceCallId,
      identity: null, kind: "room_finished",
      occurredAt: new Date(Math.floor(Date.now() / 1_000) * 1_000),
    })).rejects.toMatchObject({ kind: "event_reused" });
    expect(await db.select().from(serviceCallMediaEvents).where(
      eq(serviceCallMediaEvents.serviceCallId, serviceCallId),
    )).toHaveLength(0);

    const secondSchedule = new Date(Date.now() + 120_000).toISOString();
    const secondCreated = await post(institute, path, {
      scheduledAt: secondSchedule, idempotencyKey: randomUUID(),
    });
    expect(secondCreated.status()).toBe(201);
    const secondCallId = (await secondCreated.json()).call.id as string;
    createdServiceCallIds.push(secondCallId);
    await startInstituteServiceCall(
      users.institute, secondCallId, new Date(Date.parse(secondSchedule) + 1_000),
    );
    await endInstituteServiceCall(
      users.institute, secondCallId, new Date(Date.parse(secondSchedule) + 60_000),
    );
    const secondPresenceStart = Math.ceil((Date.parse(secondSchedule) + 2_000) / 1_000) * 1_000;
    const secondPresence = [
      { at: 0, identity: users.student, kind: "joined" as const },
      { at: 5, identity: users.institute, kind: "joined" as const },
      { at: 26, identity: users.student, kind: "left" as const },
      { at: 40, identity: null, kind: "room_finished" as const },
    ];
    const secondPresenceResults = [];
    for (const [index, presence] of secondPresence.entries()) {
      secondPresenceResults.push(await recordLiveKitPresenceEvent({
        eventId: `second-presence-${index}-${randomUUID()}`,
        callId: secondCallId,
        identity: presence.identity,
        kind: presence.kind,
        occurredAt: new Date(secondPresenceStart + presence.at * 1_000),
      }));
    }
    expect(secondPresenceResults.at(-1)).toMatchObject({ connectedSeconds: 21, duplicate: false });

    // A delayed historical leave would reconstruct only 10 seconds, but
    // must not silently overwrite the already finalized 21-second projection.
    const historicalLeave = {
      eventId: `historical-leave-${randomUUID()}`, callId: secondCallId,
      identity: users.student, kind: "left" as const,
      occurredAt: new Date(secondPresenceStart + 15_000),
    };
    expect(await recordLiveKitPresenceEvent(historicalLeave)).toMatchObject({
      connectedSeconds: 21, duplicate: false, ignored: false,
    });
    expect(await recordLiveKitPresenceEvent(historicalLeave)).toMatchObject({
      connectedSeconds: 21, duplicate: true,
    });
    const [historicalEvidence] = await db.select().from(serviceCallMediaEvents).where(
      eq(serviceCallMediaEvents.providerEventId, historicalLeave.eventId),
    );
    expect(historicalEvidence).toMatchObject({
      serviceCallId: secondCallId, participantUserId: users.student,
      kind: "left", occurredAt: historicalLeave.occurredAt,
    });
    const [finalizedCall] = await db.select().from(instituteServiceCalls).where(
      eq(instituteServiceCalls.id, secondCallId),
    );
    expect(finalizedCall).toMatchObject({ connectedSeconds: 21, status: "ended" });
    const lateJoin = {
      eventId: `late-rejoin-${randomUUID()}`, callId: secondCallId,
      identity: users.student, kind: "joined" as const,
      occurredAt: new Date(secondPresenceStart + 120_000),
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      expect(await recordLiveKitPresenceEvent(lateJoin)).toMatchObject({
        connectedSeconds: 21, ignored: true, shouldEndRoom: true,
      });
    }
    expect(await db.select().from(serviceCallMediaEvents).where(
      eq(serviceCallMediaEvents.providerEventId, lateJoin.eventId),
    )).toHaveLength(0);
    // Distinct terminal event IDs, including concurrent deliveries, cannot
    // charge the original appointment again.
    const extraFinishes = await Promise.all([0, 1].map(index => recordLiveKitPresenceEvent({
      eventId: `recreated-finish-${index}-${randomUUID()}`, callId: secondCallId,
      identity: null, kind: "room_finished",
      occurredAt: new Date(secondPresenceStart + (130 + index) * 1_000),
    })));
    for (const result of extraFinishes) expect(result).toMatchObject({
      connectedSeconds: 21, ignored: true, shouldEndRoom: false,
    });
    const usageRows = await db.select().from(serviceTimeLedger).where(and(
      eq(serviceTimeLedger.serviceSessionId, secondCallId),
      eq(serviceTimeLedger.eventType, "consume"),
    ));
    expect(usageRows).toHaveLength(1);
    expect(usageRows[0].seconds).toBe(21);
    expect(await db.select().from(serviceCallMediaEvents).where(and(
      eq(serviceCallMediaEvents.serviceCallId, secondCallId),
      eq(serviceCallMediaEvents.kind, "room_finished"),
    ))).toHaveLength(1);
    await expect(recordInstituteServiceCallUsage({
      providerId: "livekit", event: {
        callId: secondCallId, eventId: `alternate-usage-${randomUUID()}`,
        state: "ended", billableSeconds: 21,
      },
    })).rejects.toMatchObject({ kind: "event_reused" });

    const studentHistory = await client("student");
    const studentHistoryBody = await (await studentHistory.get("/student/services/orders")).text();
    expect(studentHistoryBody).toContain("زمان جلسه");
    expect(studentHistoryBody).toContain("خلاصهٔ قابل‌مشاهدهٔ جلسه");
    expect(studentHistoryBody).toContain("برنامهٔ مرور هفتگی با سه بازهٔ کوتاه آماده شد.");
    expect(studentHistoryBody).toContain("مرور فصل سوم تا پنجشنبه");
    expect(studentHistoryBody).toContain("مصرف ثبت‌شده");
    expect(studentHistoryBody).toContain("۳۸ ثانیه");
    expect(studentHistoryBody).toContain("۵۹ دقیقه و ۲۲ ثانیه");
    const detail = await studentHistory.get("/student/services/orders/" + orderId);
    expect(detail.status()).toBe(200);
    const detailHtml = await detail.text();
    expect(detailHtml).toContain("برنامهٔ مرور هفتگی با سه بازهٔ کوتاه آماده شد.");
    expect(detailHtml).toContain("۵۹ دقیقه و ۲۲ ثانیه");
    await studentHistory.dispose();
    const institutePage = await (await institute.get("/institute/service-orders")).text();
    expect(institutePage).toContain("جلسه‌های خدمت");
    expect(institutePage).toContain("مصرف ثبت‌شده");
    expect(institutePage).toContain("۳۸ ثانیه");

    // A finished room with no overlap has no positive consume row, but
    // another usage writer still must not create one for the same call.
    const zeroSchedule = new Date(Date.now() + 180_000).toISOString();
    const zeroCreated = await post(institute, path, {
      scheduledAt: zeroSchedule, idempotencyKey: randomUUID(),
    });
    expect(zeroCreated.status()).toBe(201);
    const zeroCallId = (await zeroCreated.json()).call.id as string;
    createdServiceCallIds.push(zeroCallId);
    await startInstituteServiceCall(
      users.institute, zeroCallId, new Date(Date.parse(zeroSchedule) + 1_000),
    );
    const zeroFinish = {
      eventId: `zero-finish-${randomUUID()}`, callId: zeroCallId,
      identity: null, kind: "room_finished" as const,
      occurredAt: new Date(Math.ceil((Date.parse(zeroSchedule) + 2_000) / 1_000) * 1_000),
    };
    expect(await recordLiveKitPresenceEvent(zeroFinish)).toMatchObject({
      connectedSeconds: 0, duplicate: false,
    });
    expect(await recordLiveKitPresenceEvent({
      ...zeroFinish, eventId: `zero-finish-repeat-${randomUUID()}`,
    })).toMatchObject({ connectedSeconds: 0, ignored: true });
    await expect(recordInstituteServiceCallUsage({
      providerId: "livekit", event: {
        callId: zeroCallId, eventId: `zero-alternate-usage-${randomUUID()}`,
        state: "ended", billableSeconds: 1,
      },
    })).rejects.toMatchObject({ kind: "event_reused" });
    expect(await db.select().from(serviceTimeLedger).where(and(
      eq(serviceTimeLedger.serviceSessionId, zeroCallId),
      eq(serviceTimeLedger.eventType, "consume"),
    ))).toHaveLength(0);

    const reconciled = await getAdminCallReconciliation(users.admin, orderId, secondCallId);
    expect(reconciled?.report).toMatchObject({
      connectedSeconds: 21, reconstructedSeconds: 10, ledgerSeconds: 21,
      terminalCount: 1, consumeRowCount: 1, issues: ["evidence_projection_mismatch"],
    });
    const zeroReport = await getAdminCallReconciliation(users.admin, orderId, zeroCallId);
    expect(zeroReport?.report).toMatchObject({
      connectedSeconds: 0, reconstructedSeconds: 0, ledgerSeconds: null,
      terminalCount: 1, consumeRowCount: 0, issues: [],
    });
    const legacy = await getAdminCallReconciliation(users.admin, orderId, serviceCallId);
    expect(legacy?.report).toMatchObject({
      reconstructedSeconds: null, ledgerSeconds: 17,
      issues: expect.arrayContaining(["missing_terminal"]),
    });
    expect(await getAdminCallReconciliation(users.student, orderId, secondCallId)).toBeNull();
    expect(await getAdminCallReconciliation(users.institute, orderId, secondCallId)).toBeNull();
    expect(await getAdminCallReconciliation(users.admin, randomUUID(), secondCallId)).toBeNull();
    expect((await getAdminCallReconciliation(users.admin, orderId, randomUUID()))?.report).toBeNull();
    const admin = await client("admin");
    const reportPath = "/admin/service-accounting?status=paid&order=" + orderId + "&call=" + secondCallId;
    const reportPage = await admin.get(reportPath);
    expect(reportPage.status()).toBe(200);
    const reportHtml = await reportPage.text();
    expect(reportHtml).toContain("تطبیق مصرف تماس");
    expect(reportHtml).toContain("اختلاف شواهد رسانه‌ای و زمان ثبت‌شده جلسه");
    expect(reportHtml).not.toContain(users.student);
    expect(reportHtml).not.toContain(historicalLeave.eventId);
    expect((await institute.get(reportPath)).status()).toBe(404);
    expect(reconciled?.roomObservation).toBeNull();
    // CI disables real media control; an unavailable observation must not
    // be displayed as absence or mutate the ledger.
    const observation = await getAdminCallReconciliation(users.admin, orderId, secondCallId, undefined, true);
    expect(observation?.roomObservation).toEqual({ status: "unavailable", observedAt: null });
    expect(await getAdminCallReconciliation(users.student, orderId, secondCallId, undefined, true)).toBeNull();
    expect((await getAdminCallReconciliation(users.admin, orderId, randomUUID(), undefined, true))?.roomObservation).toBeNull();
    const observedPage = await admin.get(reportPath + "&observeRoom=1");
    expect(observedPage.status()).toBe(200);
    expect(await observedPage.text()).toContain("وضعیت اتاق قابل بررسی نیست");
    await db.update(memberships).set({ status: "suspended" }).where(and(
      eq(memberships.userId, users.admin), eq(memberships.role, "admin"),
    ));
    try {
      expect(await getAdminCallReconciliation(users.admin, orderId, secondCallId)).toBeNull();
    } finally {
      await db.update(memberships).set({ status: "active" }).where(and(
        eq(memberships.userId, users.admin), eq(memberships.role, "admin"),
      ));
      await admin.dispose();
    }
    expect(await db.select().from(serviceTimeLedger).where(and(
      eq(serviceTimeLedger.serviceSessionId, secondCallId),
      eq(serviceTimeLedger.eventType, "consume"),
    ))).toEqual(usageRows);
    await institute.dispose();
  });

  test("manual no-show is scoped and replay safe without financial or media changes", async ({ page }) => {
    const institute = await client("institute");
    const other = await client("otherInstitute");
    const student = await client("student");
    const at = new Date(Date.now() + 120_000).toISOString();
    const created = await post(institute, `/api/institute/service-orders/${orderId}/calls`, { scheduledAt: at, idempotencyKey: randomUUID() });
    expect(created.status()).toBe(201);
    const id = (await created.json()).call.id as string;
    createdServiceCallIds.push(id);
    const path = `/api/institute/service-calls/${id}`;
    // An active membership in a different institute must never substitute
    // for the suspended exact tenant, including lifecycle retries.
    const [alternate] = await db.insert(memberships).values({
      userId: users.institute, role: "institute", instituteId: otherInstituteId,
    }).returning({ id: memberships.id });
    try {
      await db.update(memberships).set({ status: "suspended" }).where(and(
        eq(memberships.userId, users.institute), eq(memberships.role, "institute"),
        eq(memberships.instituteId, instituteId),
      ));
      for (const action of ["start", "end", "cancel", "no_show"]) {
        expect((await post(institute, path, { action })).status()).toBe(404);
      }
      expect((await post(institute, `/api/institute/service-orders/${orderId}/calls`, {
        scheduledAt: at, idempotencyKey: randomUUID(),
      })).status()).toBe(404);
      expect((await post(institute, `${path}/follow-up`, {
        summary: "این یادداشت نباید منتشر شود.", nextSteps: [],
      })).status()).toBe(404);
      expect((await db.select().from(instituteServiceCalls).where(eq(instituteServiceCalls.id, id)))[0].status).toBe("scheduled");
    } finally {
      await db.update(memberships).set({ status: "active" }).where(and(
        eq(memberships.userId, users.institute), eq(memberships.role, "institute"),
        eq(memberships.instituteId, instituteId),
      ));
      await db.delete(memberships).where(eq(memberships.id, alternate!.id));
    }
    const before = await db.select().from(serviceTimeLedger).where(eq(serviceTimeLedger.serviceOrderId, orderId));
    const [orderBefore] = await db.select().from(instituteServiceOrders).where(eq(instituteServiceOrders.id, orderId));
    expect((await post(institute, path, { action: "no_show" })).status()).toBe(409);
    expect((await post(other, path, { action: "no_show" })).status()).toBe(404);
    expect((await post(student, path, { action: "no_show" })).status()).toBe(404);
    expect((await institute.post(path, { data: { action: "no_show" }, headers: { Origin: "https://attacker.invalid" } })).status()).toBe(403);
    await db.update(instituteServiceCalls).set({ scheduledAt: new Date(Date.now() - 60_000) }).where(eq(instituteServiceCalls.id, id));
    const cookie = await serializeSignedCookie("better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!);
    await page.context().addCookies([{
      name: "better-auth.session_token", value: cookie.split(";")[0].split("=").slice(1).join("="),
      domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
    }]);
    await page.goto("http://localhost:3000/institute/service-orders");
    const button = page.getByRole("button", { name: "ثبت عدم حضور", exact: true });
    await expect(button).toBeEnabled();
    page.once("dialog", dialog => void dialog.dismiss());
    await button.click();
    expect((await db.select().from(instituteServiceCalls).where(eq(instituteServiceCalls.id, id)))[0].status).toBe("scheduled");
    page.once("dialog", dialog => void dialog.accept());
    const response = page.waitForResponse(r => r.url().endsWith(path) && r.request().method() === "POST");
    await button.click();
    expect((await response).status()).toBe(200);
    await expect(page.getByText("عدم حضور ثبت‌شده", { exact: false }).first()).toBeVisible();
    const replay = await post(institute, path, { action: "no_show" });
    expect(replay.status()).toBe(200);
    expect(await replay.json()).toMatchObject({ call: { id, status: "cancelled", duplicate: true } });
    const [row] = await db.select().from(instituteServiceCalls).where(eq(instituteServiceCalls.id, id));
    expect(row).toMatchObject({ status: "cancelled", noShowByUserId: users.institute, startedAt: null, endedAt: null, connectedSeconds: 0 });
    expect(row.noShowAt).not.toBeNull();
    expect(await db.select().from(serviceTimeLedger).where(eq(serviceTimeLedger.serviceOrderId, orderId))).toEqual(before);
    expect((await db.select().from(instituteServiceOrders).where(eq(instituteServiceOrders.id, orderId)))[0]).toEqual(orderBefore);
    expect(await db.select().from(auditLogs).where(and(eq(auditLogs.entityId, id), eq(auditLogs.action, "institute.service_call.no_show")))).toHaveLength(1);
    expect((await post(institute, path, { action: "start" })).status()).toBe(404);
    expect(await (await student.get("/student/services/orders/" + orderId)).text()).toContain("عدم حضور ثبت‌شده");
    await institute.dispose(); await other.dispose(); await student.dispose();
  });

  test("serializes concurrent idempotent requests and allows unpaid cancellation", async () => {
    const student = await client("student");
    const path = `/api/student/services/${noConsentServiceId}/orders`;
    const [first, retry] = await Promise.all([
      post(student, path, { idempotencyKey: orderIdempotencyKey }),
      post(student, path, { idempotencyKey: orderIdempotencyKey }),
    ]);
    expect([first.status(), retry.status()].sort()).toEqual([200, 201]);
    const firstBody = await first.json();
    const retryBody = await retry.json();
    expect(firstBody.order.id).toBe(retryBody.order.id);
    const createdOrderId: string = firstBody.order.id;
    concurrentlyCreatedOrderId = createdOrderId;
    expect([firstBody.order.duplicate, retryBody.order.duplicate].sort()).toEqual([false, true]);
    expect(firstBody.order.status).toBe("awaiting_payment");

    const cancelPath = `/api/student/services/orders/${createdOrderId}/cancel`;
    const cancelled = await post(student, cancelPath, {});
    expect(cancelled.status()).toBe(200);
    expect(await cancelled.json()).toMatchObject({
      order: { id: createdOrderId, status: "cancelled", duplicate: false },
    });
    const replayedCancel = await post(student, cancelPath, {});
    expect(await replayedCancel.json()).toMatchObject({
      order: { id: createdOrderId, status: "cancelled", duplicate: true },
    });
    const [storedOrder] = await db.select().from(instituteServiceOrders)
      .where(eq(instituteServiceOrders.id, createdOrderId));
    expect(storedOrder?.paidAt).toBeNull();
    expect(storedOrder?.status).toBe("cancelled");
    const servicePage = await student.get("/student/services/" + noConsentServiceId);
    expect(servicePage.status()).toBe(200);
    expect(await servicePage.text()).toContain("آخرین درخواست");
    await db.update(instituteServiceCatalog).set({ status: "paused" }).where(eq(instituteServiceCatalog.id, noConsentServiceId));
    try {
      expect((await student.get("/student/services/" + noConsentServiceId)).status()).toBe(404);
      const oldOrder = await student.get("/student/services/orders/" + createdOrderId);
      expect(oldOrder.status()).toBe(200);
      expect(await oldOrder.text()).toContain("لغوشده");
      expect((await post(student, path, { idempotencyKey: randomUUID() })).status()).not.toBe(201);
    } finally {
      await db.update(instituteServiceCatalog).set({ status: "active" }).where(eq(instituteServiceCatalog.id, noConsentServiceId));
    }
    await student.dispose();
  });
});

test("book a named affiliated teacher, scope both views and cancel without opening media", async ({ page }) => {
  const db = getDb();
  const ids = { manager: randomUUID(), outsider: randomUUID(), teacher: randomUUID(), student: randomUUID() };
  const tenant = randomUUID(), otherTenant = randomUUID(), profile = randomUUID(), affiliationId = randomUUID();
  const catalog = randomUUID(), orderId = randomUUID(), otherCatalog = randomUUID(), otherOrderId = randomUUID();
  const otherAffiliationId = randomUUID();
  const serviceTitle = "تدریس خصوصی آزمایشی هندسه";
  const memberTokens = { manager: randomUUID(), outsider: randomUUID(), teacher: randomUUID(), student: randomUUID() };
  const expire = new Date(Date.now() + 3_600_000);
  async function signAs(as: keyof typeof memberTokens) {
    await page.context().clearCookies();
    const cookie = (await serializeSignedCookie(
      "better-auth.session_token", memberTokens[as], process.env.BETTER_AUTH_SECRET!,
    )).split(";")[0];
    await page.context().addCookies([{
      name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://localhost:3000",
    }]);
  }
  try {
    await db.insert(user).values(Object.entries(ids).map(([name, id]) => ({ name, id, email: id + "@booking.example.test" })));
    await db.insert(verifiedEntities).values([tenant, otherTenant].map((id) => ({
      id, role: "institute" as const, name: "مؤسسه آزمایشی", evidenceReference: id, verifiedByUserId: ids.manager,
    })));
    await db.insert(memberships).values([
      { userId: ids.manager, role: "institute", instituteId: tenant },
      { userId: ids.outsider, role: "institute", instituteId: otherTenant },
      { userId: ids.teacher, role: "student" }, { userId: ids.student, role: "student" },
    ]);
    await db.insert(session).values(Object.entries(memberTokens).map(([name, token]) => ({
      userId: ids[name as keyof typeof ids], token, expiresAt: expire,
    })));
    await db.insert(independentEducatorProfiles).values({ id: profile, userId: ids.teacher, displayName: "معلم آزمایشی هندسه" });
    await db.insert(educatorInstituteAffiliations).values({
      id: affiliationId, educatorProfileId: profile, instituteId: tenant, requestedByUserId: ids.teacher,
      clientRequestId: randomUUID(), displayNameSnapshot: "معلم آزمایشی هندسه", statement: "درخواست آموزشی آزمایشی",
      status: "approved", reviewedByUserId: ids.manager, reviewedAt: new Date(), decisionReason: "همکاری آموزشی آزمایشی تأیید شد.",
    });
    await db.insert(instituteServiceCatalog).values({
      id: catalog, instituteId: tenant, createdByUserId: ids.manager, title: serviceTitle, category: "private_tutoring",
      description: "شرح خدمت آزمایشی تدریس خصوصی هندسه", priceToman: 200_000, includedMinutes: 60,
      validityDays: 30, guardianConsentRequired: false, cancellationPolicy: "سیاست لغو آزمایشی", status: "active",
    });
    await db.insert(instituteServiceOrders).values({
      id: orderId, idempotencyKey: randomUUID(), studentUserId: ids.student, serviceId: catalog, instituteId: tenant,
      serviceTitleSnapshot: serviceTitle, categorySnapshot: "private_tutoring", priceToman: 200_000,
      grossRials: 2_000_000, denaShareRials: 200_000, instituteShareRials: 1_800_000,
      commissionBasisPoints: 1_000, includedMinutes: 60, validityDays: 30,
      guardianConsentRequired: false, status: "awaiting_payment",
    });
    const tomorrowLocal = new Date(Date.now() + 86_400_000 + 210 * 60_000).toISOString().slice(0, 16);
    const input = { orderId, affiliationId, localTime: tomorrowLocal, durationMinutes: 30 };
    await expect(schedulePrivateTeacher(ids.manager, input)).rejects.toMatchObject({ code: "unavailable" });
    const paidAt = new Date();
    await db.update(instituteServiceOrders).set({ status: "paid", paidAt }).where(eq(instituteServiceOrders.id, orderId));
    await db.insert(serviceTimeLedger).values({ serviceOrderId: orderId, eventKey: "booking-grant-" + orderId, eventType: "grant", seconds: 3600 });
    await expect(schedulePrivateTeacher(ids.outsider, input)).rejects.toMatchObject({ code: "unavailable" });
    await expect(schedulePrivateTeacher(ids.manager, { ...input, affiliationId: randomUUID() })).rejects.toMatchObject({ code: "unavailable" });
    await expect(schedulePrivateTeacher(ids.manager, { ...input, durationMinutes: 61 })).rejects.toMatchObject({ code: "unavailable" });
    const nearExpiry = new Date(+paidAt + 30 * 86_400_000 + (210 - 10) * 60_000).toISOString().slice(0, 16);
    await expect(schedulePrivateTeacher(ids.manager, { ...input, localTime: nearExpiry })).rejects.toMatchObject({ code: "unavailable" });
    const workspace = await getPrivateTeacherInstituteWorkspace(ids.manager);
    expect(workspace.orders.map((record) => record.id)).toContain(orderId);
    expect(workspace.teachers.map((teacher) => teacher.id)).toContain(affiliationId);
    await signAs("manager");
    const path = "http://localhost:3000/institute/private-teacher-bookings";
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "نوبت‌های تدریس خصوصی" })).toBeVisible();
    await page.getByRole("combobox", { name: "معلم", exact: true }).selectOption(affiliationId);
    await page.getByLabel("زمان تهران").fill(tomorrowLocal);
    await page.getByLabel("مدت (دقیقه)").fill("30");
    await page.getByRole("button", { name: "ثبت نوبت" }).click();
    await expect(page.getByRole("status")).toHaveText("نوبت ثبت شد.");
    const bookings = await db.select().from(privateTeacherBookings).where(eq(privateTeacherBookings.orderId, orderId));
    expect(bookings).toHaveLength(1);
    expect(bookings[0].durationMinutes).toBe(30);
    const mediaStart = bookings[0].scheduledAt;
    const mediaEnd = new Date(+mediaStart + 30 * 60_000);
    const cursor = bookings[0].id;
    const inspect = (actor: string, at = mediaStart) => inspectPrivateTeacherMediaEligibility(actor, cursor, at);
    await expect(inspect(ids.student)).resolves.toMatchObject({ side: "student", endsAt: mediaEnd });
    await expect(inspect(ids.teacher)).resolves.toMatchObject({ side: "assigned_educator", endsAt: mediaEnd });
    await expect(inspect(ids.manager)).resolves.toBeNull();
    await expect(inspect(ids.outsider)).resolves.toBeNull();
    await expect(inspect(ids.student, new Date(+mediaStart - 1))).resolves.toBeNull();
    await expect(inspect(ids.teacher, mediaEnd)).resolves.toBeNull();
    await db.update(educatorInstituteAffiliations).set({ status: "revoked", endedAt: new Date() })
      .where(eq(educatorInstituteAffiliations.id, affiliationId));
    await expect(inspect(ids.teacher)).resolves.toBeNull();
    await expect(inspect(ids.student)).resolves.toBeNull();
    await db.update(educatorInstituteAffiliations).set({ status: "approved", endedAt: null })
      .where(eq(educatorInstituteAffiliations.id, affiliationId));
    const consumptionKey = "booking-preflight-consume-" + orderId;
    await db.insert(serviceTimeLedger).values({ serviceOrderId: orderId, eventKey: consumptionKey,
      eventType: "consume", seconds: 2000, serviceSessionId: randomUUID() });
    await expect(inspect(ids.teacher)).resolves.toBeNull();
    await db.delete(serviceTimeLedger).where(eq(serviceTimeLedger.eventKey, consumptionKey));
    expect(await schedulePrivateTeacher(ids.manager, input)).toBe(bookings[0].id);
    expect(await db.select().from(instituteServiceCalls).where(eq(instituteServiceCalls.serviceOrderId, orderId))).toEqual([]);
    await signAs("teacher");
    const workbench = "http://localhost:3000/account/independent-educator/appointments";
    await page.goto(workbench);
    await expect(page.getByText(serviceTitle)).toBeVisible();
    await expect(page.getByText("مدت: ۳۰ دقیقه")).toBeVisible();
    await expect(page.getByText(ids.student)).toHaveCount(0);
    await signAs("student");
    await page.goto(workbench);
    await expect(page.getByText(serviceTitle)).toHaveCount(0);
    await page.goto("http://localhost:3000/student/services/orders/" + orderId);
    await expect(page.getByRole("heading", { name: "نوبت تدریس خصوصی" })).toBeVisible();
    await expect(page.getByText("معلم: معلم آزمایشی هندسه")).toBeVisible();
    await expect(page.getByText("مدت: ۳۰ دقیقه")).toBeVisible();
    await signAs("manager");
    await page.goto(path);
    await page.getByRole("button", { name: "لغو نوبت" }).click();
    await expect(page.getByRole("status")).toHaveText("نوبت لغو شد.");
    await expect(inspect(ids.teacher)).resolves.toBeNull();
    await signAs("teacher");
    await page.goto(workbench);
    await expect(page.getByText(serviceTitle)).toHaveCount(0);

    // Independent paid scopes can book the same educator concurrently.
    // Different start times still overlap and must not both commit.
    const [mainCatalog] = await db.select().from(instituteServiceCatalog).where(eq(instituteServiceCatalog.id, catalog));
    const [firstOrder] = await db.select().from(instituteServiceOrders).where(eq(instituteServiceOrders.id, orderId));
    await db.insert(educatorInstituteAffiliations).values({
      id: otherAffiliationId, educatorProfileId: profile, instituteId: otherTenant, requestedByUserId: ids.teacher,
      clientRequestId: randomUUID(), displayNameSnapshot: "معلم آزمایشی هندسه", statement: "درخواست آموزشی آزمایشی",
      status: "approved", reviewedByUserId: ids.outsider, reviewedAt: new Date(), decisionReason: "همکاری آموزشی آزمایشی تأیید شد.",
    });
    await db.insert(instituteServiceCatalog).values({
      ...mainCatalog, id: otherCatalog, instituteId: otherTenant, createdByUserId: ids.outsider,
    });
    await db.insert(instituteServiceOrders).values({
      ...firstOrder, id: otherOrderId, instituteId: otherTenant, serviceId: otherCatalog, idempotencyKey: randomUUID(),
    });
    await db.insert(serviceTimeLedger).values({
      serviceOrderId: otherOrderId, eventKey: "booking-grant-" + otherOrderId, eventType: "grant", seconds: 3600,
    });
    const plus = (local: string, minutes: number) => new Date(Number(new Date(local + ":00Z")) + minutes * 60_000).toISOString().slice(0, 16);
    const later = { ...input, orderId: otherOrderId, affiliationId: otherAffiliationId, localTime: plus(tomorrowLocal, 15) };
    const candidates = [{ manager: ids.manager, details: input }, { manager: ids.outsider, details: later }];
    const attempts = await Promise.allSettled(candidates.map((c) => schedulePrivateTeacher(c.manager, c.details)));
    const winner = attempts.findIndex((a) => a.status === "fulfilled");
    expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
    expect(attempts[1 - winner]).toMatchObject({ status: "rejected", reason: { code: "busy" } });
    const loser = candidates[1 - winner];
    const edge = plus(candidates[winner].details.localTime, 30);
    expect(await schedulePrivateTeacher(loser.manager, { ...loser.details, localTime: edge })).toBeTruthy();
    const ledger = await db.select().from(serviceTimeLedger).where(inArray(serviceTimeLedger.serviceOrderId, [orderId, otherOrderId]));
    expect(ledger.map((entry) => entry.eventType)).toEqual(["grant", "grant"]);
  } finally {
    await db.delete(auditLogs).where(inArray(auditLogs.entityId, [orderId, otherOrderId]));
    await db.delete(privateTeacherBookings).where(inArray(privateTeacherBookings.orderId, [orderId, otherOrderId]));
    await db.delete(serviceTimeLedger).where(inArray(serviceTimeLedger.serviceOrderId, [orderId, otherOrderId]));
    await db.delete(instituteServiceOrders).where(inArray(instituteServiceOrders.id, [orderId, otherOrderId]));
    await db.delete(instituteServiceCatalog).where(inArray(instituteServiceCatalog.id, [catalog, otherCatalog]));
    await db.delete(educatorInstituteAffiliations).where(inArray(educatorInstituteAffiliations.id, [affiliationId, otherAffiliationId]));
    await db.delete(independentEducatorProfiles).where(eq(independentEducatorProfiles.id, profile));
    await db.delete(session).where(inArray(session.userId, Object.values(ids)));
    await db.delete(memberships).where(inArray(memberships.userId, Object.values(ids)));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, [tenant, otherTenant]));
    await db.delete(user).where(inArray(user.id, Object.values(ids)));
  }
});


test.describe("explicit same-institute counseling case assignment", () => {
  const db = getDb();
  const keys = ["admin", "manager", "legacy", "first", "second", "foreign", "courseOnly", "student"] as const;
  type Account = typeof keys[number];
  const id = Object.fromEntries(keys.map((key) => [key, randomUUID()])) as Record<Account, string>;
  const tokens = Object.fromEntries(keys.map((key) => [key, randomUUID()])) as Record<Account, string>;
  const institute = randomUUID();
  const outsideInstitute = randomUUID();
  const courseId = randomUUID();
  const serviceIds = [randomUUID(), randomUUID()];
  const ownOrder = randomUUID();
  const separateOrder = randomUUID();
  const outsideOrder = randomUUID();
  const affiliateNames = { manager: "مدیر آزمون", first: "مشاور اول", second: "مشاور دوم", foreign: "مشاور بیرونی", courseOnly: "مشاور فقط دوره" };
  const affiliated = ["manager", "first", "second", "foreign"] as const;
  const names = [...affiliated, "courseOnly"] as const;
  const profiles = Object.fromEntries(names.map((key) => [key, randomUUID()])) as Record<typeof names[number], string>;
  const affiliations = Object.fromEntries(names.map((key) => [key, randomUUID()])) as Record<typeof names[number], string>;
  const origin = "http://localhost:3000";
  const workbench = "/account/independent-educator/counseling-cases";
  const endpoint = (orderId: string) => `/api/institute/service-orders/${orderId}/counseling-assignment`;
  const managerPage = (orderId: string) => `/institute/service-orders/${orderId}/counseling`;

  test.beforeAll(async () => {
    await db.insert(user).values(keys.map((key, index) => ({
      id: id[key], name: `Synthetic counseling ${key}`, email: `${id[key]}@example.test`,
      phoneNumber: "+98919" + new Date().getTime().toString().slice(-5) + String(index).padStart(2, "0"),
      phoneNumberVerified: true,
    })));
    await db.insert(verifiedEntities).values([
      { id: institute, role: "institute", name: "مؤسسهٔ پرونده مشاوره", evidenceReference: "test/counseling-office", verifiedByUserId: id.admin },
      { id: outsideInstitute, role: "institute", name: "مؤسسهٔ دیگر", evidenceReference: "test/counseling-other", verifiedByUserId: id.admin },
    ]);
    await db.insert(memberships).values([
      { userId: id.admin, role: "admin" }, { userId: id.manager, role: "institute", instituteId: institute },
      { userId: id.legacy, role: "institute", instituteId: institute },
      ...(["manager", "student", "first", "second", "foreign", "courseOnly"] as const)
        .map((key) => ({ userId: id[key], role: "student" as const })),
    ]);
    await db.insert(roleApplications).values({ userId: id.manager, requestedRole: "institute", proposedName: "مؤسسهٔ پرونده مشاوره",
      statement: "پروندهٔ مبدأ برای تأیید مدیر مؤسسه", status: "approved", reviewedAt: new Date(), reviewerUserId: id.admin,
      decisionReason: "تأیید مصنوعی حساب مدیر مؤسسه در آزمون", assignedScopeId: institute,
    });
    await db.insert(session).values(keys.map((key) => ({
      userId: id[key], token: tokens[key], expiresAt: new Date(Date.now() + 3_600_000),
    })));
    await db.insert(independentEducatorProfiles).values(names.map((key) => ({
      id: profiles[key], userId: id[key], displayName: affiliateNames[key],
    })));
    await db.insert(educatorInstituteAffiliations).values(names.map((key) => ({
      id: affiliations[key], educatorProfileId: profiles[key],
      instituteId: key === "foreign" ? outsideInstitute : institute,
      requestedByUserId: id[key], clientRequestId: randomUUID(), displayNameSnapshot: affiliateNames[key],
      statement: "درخواست آزمایشی برای همکاری با مؤسسه.",
      ...(key === "courseOnly" ? {} : { status: "approved" as const, reviewedByUserId: id.manager,
        reviewedAt: new Date(), decisionReason: "تأیید مصنوعی همکاری مستقل در آزمون" }),
    })));
    await db.insert(courses).values({
      id: courseId, ownerType: "institute", responsibleInstituteId: institute, title: "دورهٔ نمونهٔ مستقل از خدمت",
    });
    await db.insert(courseTeamMembers).values({
      courseId, instituteId: institute, memberUserId: id.courseOnly,
      assignedByInstituteUserId: id.manager, role: "counselor",
    });
    await db.insert(instituteServiceCatalog).values(serviceIds.map((serviceId, index) => ({
      id: serviceId, instituteId: index ? outsideInstitute : institute, createdByUserId: id.manager,
      title: index ? "مشاورهٔ مؤسسهٔ دیگر" : "مشاورهٔ اختصاصی",
      category: "consultation" as const, status: "active" as const,
      description: "پروندهٔ مصنوعی برای آزمون دسترسی محدود به خدمت.",
      priceToman: 10_000, guardianConsentRequired: false, cancellationPolicy: "سیاست نمونه برای آزمون",
    })));
    await db.insert(instituteServiceOrders).values([
      { id: ownOrder, title: "پروندهٔ فقط مشاور تخصیص‌یافته", office: institute, service: serviceIds[0] },
      { id: separateOrder, title: "پروندهٔ تخصیص‌نیافته", office: institute, service: serviceIds[0] },
      { id: outsideOrder, title: "پروندهٔ مؤسسهٔ دیگر", office: outsideInstitute, service: serviceIds[1] },
    ].map((row) => ({
      id: row.id, idempotencyKey: randomUUID(), studentUserId: id.student, serviceId: row.service,
      instituteId: row.office, serviceTitleSnapshot: row.title, categorySnapshot: "consultation",
      priceToman: 10_000, grossRials: 100_000, denaShareRials: 10_000, instituteShareRials: 90_000,
      guardianConsentRequired: false, status: "awaiting_payment" as const,
    })));
  });

  test.afterAll(async () => {
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, Object.values(id)));
    await db.delete(counselingCaseAssignments).where(inArray(counselingCaseAssignments.orderId, [ownOrder, separateOrder, outsideOrder]));
    await db.delete(instituteServiceOrders).where(inArray(instituteServiceOrders.id, [ownOrder, separateOrder, outsideOrder]));
    await db.delete(instituteServiceCatalog).where(inArray(instituteServiceCatalog.id, serviceIds));
    await db.delete(courseTeamMembers).where(eq(courseTeamMembers.courseId, courseId));
    await db.delete(courses).where(eq(courses.id, courseId));
    await db.delete(educatorInstituteAffiliations).where(inArray(educatorInstituteAffiliations.id, Object.values(affiliations)));
    await db.delete(independentEducatorProfiles).where(inArray(independentEducatorProfiles.id, Object.values(profiles)));
    await db.delete(roleApplications).where(eq(roleApplications.userId, id.manager));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, [institute, outsideInstitute]));
    await db.delete(user).where(inArray(user.id, Object.values(id)));
  });

  test("manager assignment is separate from eligibility and revokes case access immediately", async ({ browser, page }) => {
    async function signIn(target: typeof page, key: Account) {
      const signed = await serializeSignedCookie("better-auth.session_token", tokens[key], process.env.BETTER_AUTH_SECRET!);
      await target.context().addCookies([{
        name: "better-auth.session_token", value: signed.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
    }
    const advisor = await browser.newContext();
    const ordinary = await browser.newContext();
    try {
      await signIn(page, "manager");
      const staffPage = await ordinary.newPage();
      await signIn(staffPage, "legacy");
      const advisorPage = await advisor.newPage();
      await signIn(advisorPage, "first");
      const orgCase = "/institute/service-orders";
      await page.goto(origin + orgCase);
      const card = page.getByRole("listitem").filter({ hasText: "پروندهٔ فقط مشاور تخصیص‌یافته" });
      await card.getByRole("link", { name: "تخصیص مشاور" }).click();
      await expect(page.getByRole("heading", { name: "تخصیص پروندهٔ مشاوره" })).toBeVisible();
      const postAs = (target: typeof page, order: string, affiliationId: string | null, expectedAssignmentId: string | null = null) =>
        target.request.post(origin + endpoint(order), { data: { affiliationId, expectedAssignmentId }, headers: { Origin: origin } });
      expect((await postAs(staffPage, ownOrder, affiliations.first)).status()).toBe(404);
      expect((await staffPage.goto(origin + managerPage(ownOrder)))?.status()).toBe(404);
      expect((await postAs(page, outsideOrder, affiliations.foreign)).status()).toBe(404);
      expect((await postAs(page, ownOrder, affiliations.foreign)).status()).toBe(404);
      expect((await postAs(page, ownOrder, affiliations.manager)).status()).toBe(404);
      expect((await postAs(page, ownOrder, affiliations.courseOnly)).status()).toBe(404);
      await advisorPage.goto(origin + "/account/independent-educator");
      await advisorPage.getByRole("link", { name: "پرونده‌های مشاورهٔ من", exact: true }).click();
      await expect(advisorPage).toHaveURL(origin + workbench);
      await expect(advisorPage.getByText("پروندهٔ تخصیص‌یافتهٔ فعالی در این صفحه نیست.")).toBeVisible();

      await page.getByLabel("تخصیص مشاور").selectOption(affiliations.first);
      await page.getByRole("button", { name: "ذخیرهٔ تخصیص" }).click();
      await expect(page.getByText("مشاور فعلی: مشاور اول")).toBeVisible();
      const [old] = await db.select().from(counselingCaseAssignments).where(eq(counselingCaseAssignments.orderId, ownOrder));
      expect((await postAs(page, ownOrder, affiliations.second)).status()).toBe(409);
      await advisorPage.reload();
      await expect(advisorPage.getByRole("heading", { name: "پروندهٔ فقط مشاور تخصیص‌یافته" })).toBeVisible();
      await expect(advisorPage.getByText("پروندهٔ تخصیص‌نیافته", { exact: true })).toHaveCount(0);
      await expect(advisorPage.getByText("پروندهٔ مؤسسهٔ دیگر", { exact: true })).toHaveCount(0);
      expect(await advisorPage.locator("main").textContent()).not.toContain(id.student);
      expect((await postAs(advisorPage, ownOrder, affiliations.first, old.id)).status()).toBe(404);
      await db.update(memberships).set({ status: "suspended" }).where(eq(memberships.userId, id.first));
      await advisorPage.goto(origin + workbench);
      await expect(advisorPage).toHaveURL(/\/login$/);
      await db.update(memberships).set({ status: "active" }).where(eq(memberships.userId, id.first));

      await page.getByLabel("تخصیص مشاور").selectOption(affiliations.second);
      await page.getByRole("button", { name: "ذخیرهٔ تخصیص" }).click();
      await expect(page.getByText("مشاور فعلی: مشاور دوم")).toBeVisible();
      await advisorPage.goto(origin + workbench);
      await expect(advisorPage.getByText("پروندهٔ تخصیص‌یافتهٔ فعالی در این صفحه نیست.")).toBeVisible();
      await signIn(advisorPage, "second");
      await advisorPage.goto(origin + workbench);
      await expect(advisorPage.getByRole("heading", { name: "پروندهٔ فقط مشاور تخصیص‌یافته" })).toBeVisible();
      await db.update(educatorInstituteAffiliations).set({ status: "revoked", endedAt: new Date() })
        .where(eq(educatorInstituteAffiliations.id, affiliations.second));
      await advisorPage.reload();
      await expect(advisorPage.getByText("پروندهٔ تخصیص‌یافتهٔ فعالی در این صفحه نیست.")).toBeVisible();

      // An affiliation revoke removes counselor visibility, but the manager must
      // still be able to close the stored assignment from the real form.
      await page.reload();
      await expect(page.getByText("تخصیص فعلی ثبت شده؛ وضعیت دسترسی همکار از فهرست مجاز تأیید نشد.")).toBeVisible();
      const revoked = await db.select().from(counselingCaseAssignments)
        .where(and(eq(counselingCaseAssignments.orderId, ownOrder),
          eq(counselingCaseAssignments.affiliationId, affiliations.second)));
      expect(revoked).toHaveLength(1);
      expect(revoked[0].endedAt).toBeNull();
      expect((await postAs(page, ownOrder, null, old.id)).status()).toBe(409);
      await page.getByLabel("تخصیص مشاور").selectOption("remove");
      await page.getByRole("button", { name: "ذخیرهٔ تخصیص" }).click();
      await expect(page.getByRole("status")).toHaveText("تخصیص به‌روزرسانی شد.");
      await expect(page.getByText("هنوز مشاوری تخصیص نیافته است.")).toBeVisible();
      await expect(page.getByRole("option", { name: "لغو تخصیص فعلی" })).toHaveCount(0);
      await page.reload();
      await expect(page.getByText("هنوز مشاوری تخصیص نیافته است.")).toBeVisible();
      await advisorPage.reload();
      await expect(advisorPage.getByText("پروندهٔ تخصیص‌یافتهٔ فعالی در این صفحه نیست.")).toBeVisible();
      const [ended] = await db.select().from(counselingCaseAssignments).where(eq(counselingCaseAssignments.id, revoked[0].id));
      expect(ended.endedByUserId).toBe(id.manager);
      expect(ended.endedAt).toBeInstanceOf(Date);

      const caseEvents = await db.select().from(auditLogs).where(eq(auditLogs.entityId, ownOrder));
      expect(caseEvents.map(({ action }) => action).sort()).toEqual([
        "institute.counseling_case.assigned", "institute.counseling_case.assigned",
        "institute.counseling_case.assignment_ended", "institute.counseling_case.assignment_ended",
      ]);
      await db.update(memberships).set({ status: "suspended" })
        .where(and(eq(memberships.userId, id.manager), eq(memberships.role, "institute")));
      expect((await page.goto(origin + managerPage(ownOrder)))?.status()).toBe(404);
      expect((await postAs(page, ownOrder, null, old.id)).status()).toBe(404);
      const [order] = await db.select({ paidAt: instituteServiceOrders.paidAt, status: instituteServiceOrders.status })
        .from(instituteServiceOrders).where(eq(instituteServiceOrders.id, ownOrder));
      expect(order).toEqual({ status: "awaiting_payment", paidAt: null });
    } finally { await Promise.all([advisor.close(), ordinary.close()]); }
  });
});

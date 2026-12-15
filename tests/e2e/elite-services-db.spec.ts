import { randomUUID } from "node:crypto";
import { serializeSignedCookie } from "better-call";
import { eq, inArray } from "drizzle-orm";
import { expect, test, type BrowserContext } from "@playwright/test";
import { getDb } from "../../src/db";
import { auditLogs, denaEliteIntake, eliteServiceOffers, eliteServiceRequests, eliteServiceScheduleResponses, eliteServiceSchedules, independentEducatorProfiles, memberships, session, user } from "../../src/db/schema";
import { eliteServiceCategories } from "../../src/domain/access/elite-services";
import { eliteScheduleCategories, eliteTehranZone } from "../../src/domain/access/elite-service-schedule";
import { listOwnCounselingCases } from "../../src/server/institute/counseling-cases";

test("four club services use real admin catalogue and private member workflow without assigning privileges", async ({ browser }) => {
  test.setTimeout(120_000);
  const db = getDb(), origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const ids = { member: randomUUID(), outsider: randomUUID(), admin: randomUUID(), otherMember: randomUUID() };
  const labels = eliteServiceCategories.map((_, index) => "فرصت آزمایشی " + index + " " + randomUUID().slice(0, 6));
  const names = Object.values(ids);
  const contexts: BrowserContext[] = [];
  const clubPath = "/student/elite-club", adminPath = "/admin/elite-intake/services";
  const memberWrite = "/api/student/elite-services", adminWrite = "/api/admin/elite-services";
  try {
    await db.insert(user).values(names.map((id) => ({ id, name: "Synthetic Club test", email: id + "@example.test" })));
    await db.insert(memberships).values([
      { userId: ids.member, role: "student" }, { userId: ids.outsider, role: "student" },
      { userId: ids.otherMember, role: "student" }, { userId: ids.admin, role: "admin" },
    ]);
    await db.insert(denaEliteIntake).values([
      { studentUserId: ids.member, status: "approved", decidedAt: new Date(), decidedBy: ids.admin, submittedAt: new Date(Date.now() - 10_000) },
      { studentUserId: ids.otherMember, status: "approved", decidedAt: new Date(), decidedBy: ids.admin, submittedAt: new Date(Date.now() - 10_000) },
      { studentUserId: ids.outsider, status: "submitted" },
    ]);
    async function signIn(id: string) {
      const token = randomUUID();
      await db.insert(session).values({ userId: id, token, expiresAt: new Date(Date.now() + 3_600_000) });
      const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
      const context = await browser.newContext();
      contexts.push(context);
      await context.addCookies([{
        url: origin, name: "better-auth.session_token", value: signed.split(";")[0]!.slice("better-auth.session_token=".length),
        httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      return context;
    }
    const [admin, member, outsider, other] = await Promise.all(Object.values(ids).map(signIn))
      .then(([member, outsider, admin, other]) => [admin, member, outsider, other]);
    const [adminPage, memberPage, outsiderPage, otherPage] = await Promise.all([admin, member, outsider, other].map((context) => context.newPage()));
    await adminPage.goto(origin + "/admin/elite-intake");
    await adminPage.getByRole("link", { name: "مدیریت فرصت‌های باشگاه" }).click();
    await expect(adminPage.getByRole("heading", { name: "فرصت‌های باشگاه نخبگان" })).toBeVisible();
    expect((await outsiderPage.goto(origin + adminPath))?.status()).toBe(404);
    const invalid = await outsider.request.post(origin + adminWrite, {
      data: { action: "create", category: eliteServiceCategories[0], title: labels[0], description: "Synthetic" },
      headers: { Origin: origin },
    });
    expect(invalid.status()).toBe(403);

    for (const [index, category] of eliteServiceCategories.entries()) {
      await adminPage.getByLabel("دستهٔ خدمت").selectOption(category);
      await adminPage.getByLabel("عنوان فرصت").fill(labels[index]);
      await adminPage.getByLabel("توضیح فرصت").fill("توضیح ساختگی برای آزمون باشگاه.");
      const created = adminPage.waitForResponse((response) => response.url().endsWith(adminWrite) && response.request().method() === "POST");
      await adminPage.getByRole("button", { name: "ثبت پیش‌نویس فرصت" }).click();
      expect((await created).status()).toBe(201);
      const offer = adminPage.getByRole("listitem").filter({ hasText: labels[index] });
      await expect(offer.getByText("غیرفعال برای اعضا", { exact: false })).toBeVisible();
      await memberPage.goto(origin + clubPath + "/" + category);
      await expect(memberPage.getByText(labels[index], { exact: true })).toHaveCount(0);
      const released = adminPage.waitForResponse((response) => response.url().endsWith(adminWrite) && response.request().method() === "POST");
      await offer.getByRole("button", { name: "انتشار برای اعضا" }).click();
      expect((await released).status()).toBe(200);
      await expect(offer.getByText("منتشرشده برای اعضا", { exact: false })).toBeVisible();
    }

    const published = await db.select().from(eliteServiceOffers).where(eq(eliteServiceOffers.createdBy, ids.admin));
    expect(published).toHaveLength(4);
    for (const [index, category] of eliteServiceCategories.entries()) {
      await memberPage.goto(origin + clubPath + "/" + category);
      const entry = memberPage.getByRole("listitem").filter({ hasText: labels[index] });
      await expect(entry).toBeVisible();
      expect(await memberPage.getByText(labels[(index + 1) % labels.length], { exact: true }).count()).toBe(0);
      await entry.getByRole("button", { name: "ثبت اعلام علاقه" }).click();
      await expect(entry.getByText("در انتظار بررسی", { exact: true })).toBeVisible();
    }
    const teaching = published.find((offer) => offer.category === "teaching-support")!;
    const teachingPath = origin + clubPath + "/teaching-support";
    await outsiderPage.goto(teachingPath);
    await expect(outsiderPage.getByText("ثبت درخواست فقط برای اعضای تأییدشدهٔ باشگاه امکان‌پذیر است.")).toBeVisible();
    await expect(outsiderPage.getByText(teaching.title)).toHaveCount(0);
    const send = (context: BrowserContext, offerId: string, referer = origin) => context.request.post(origin + memberWrite, {
      data: { offerId }, headers: { Origin: referer },
    });
    expect((await send(outsider, teaching.id)).status()).toBe(403);
    await db.update(denaEliteIntake).set({ status: "rejected", decidedAt: new Date(), decidedBy: ids.admin })
      .where(eq(denaEliteIntake.studentUserId, ids.outsider));
    await outsiderPage.reload();
    await expect(outsiderPage.getByText(teaching.title)).toHaveCount(0);
    expect((await send(outsider, teaching.id)).status()).toBe(403);
    const anonymous = await browser.newContext();
    contexts.push(anonymous);
    const anonymousPage = await anonymous.newPage();
    await anonymousPage.goto(teachingPath);
    await expect(anonymousPage).toHaveURL(/\/login(?:\?|$)/);
    await expect(anonymousPage.getByText(teaching.title)).toHaveCount(0);
    expect((await send(anonymous, teaching.id)).status()).toBe(401);
    expect((await member.request.post(origin + memberWrite, {
      data: { offerId: teaching.id, studentUserId: ids.otherMember }, headers: { Origin: origin },
    })).status()).toBe(400);
    expect((await send(member, teaching.id, "https://not-dena.example.test")).status()).toBe(403);
    const [first, retry] = await Promise.all([send(member, teaching.id), send(member, teaching.id)]);
    expect(first.status()).toBe(200);
    expect(retry.status()).toBe(200);
    const ticket = (await first.json()).request.id as string;
    expect((await retry.json()).request.id).toBe(ticket);
    expect(first.headers()["cache-control"]).toContain("no-store");
    await otherPage.goto(teachingPath);
    await expect(otherPage.getByText(ticket, { exact: true })).toHaveCount(0);

    await adminPage.reload();
    const scope = adminPage.getByRole("region", { name: "درخواست‌های در انتظار بررسی" });
    expect((await other.request.post(origin + adminWrite, {
      data: { action: "review", requestId: ticket, decision: "reviewed" }, headers: { Origin: origin },
    })).status()).toBe(403);
    const row = scope.getByRole("listitem").filter({ hasText: ticket });
    await expect(row).toBeVisible();
    await expect(row.getByText(ids.member)).toHaveCount(0);
    await row.getByRole("button", { name: "ثبت نتیجهٔ بررسی" }).click();
    await expect(row).toHaveCount(0);
    expect((await admin.request.post(origin + adminWrite, {
      data: { action: "review", requestId: ticket, decision: "declined" }, headers: { Origin: origin },
    })).status()).toBe(409);
    await memberPage.goto(teachingPath);
    const reviewed = memberPage.getByRole("listitem").filter({ hasText: teaching.title });
    await expect(reviewed.getByText("بررسی شد", { exact: true })).toBeVisible();
    const allSaved = await db.select().from(eliteServiceRequests).where(inArray(eliteServiceRequests.offerId, published.map((offer) => offer.id)));
    expect(allSaved).toHaveLength(4);
    expect(allSaved.find((saved) => saved.id === ticket)).toMatchObject({ status: "reviewed", reviewedBy: ids.admin });
    expect(await listOwnCounselingCases(ids.member)).toEqual({ items: [], next: null });
    expect(await db.select({ id: independentEducatorProfiles.id }).from(independentEducatorProfiles)
      .where(eq(independentEducatorProfiles.userId, ids.member))).toEqual([]);
    expect(await db.select({ role: memberships.role }).from(memberships).where(eq(memberships.userId, ids.member))).toEqual([{ role: "student" }]);
    expect(await db.select({ action: auditLogs.action, entityType: auditLogs.entityType }).from(auditLogs).where(eq(auditLogs.entityId, ticket)))
      .toEqual([{ action: "elite.service.request_reviewed", entityType: "ELITE_CLUB_SERVICE_REQUEST" }]);

    const catalogue = adminPage.getByRole("region", { name: "فهرست فرصت‌ها" });
    const catalogueRow = catalogue.getByRole("listitem").filter({ hasText: teaching.title });
    await catalogueRow.getByRole("button", { name: "بستن امکان درخواست" }).click();
    await expect(catalogueRow.getByText("غیرفعال برای اعضا", { exact: false })).toBeVisible();
    expect((await send(other, teaching.id)).status()).toBe(404);
    await otherPage.reload();
    await expect(otherPage.getByText(teaching.title)).toHaveCount(0);
    await memberPage.reload();
    await expect(reviewed.getByText("بررسی شد", { exact: true })).toBeVisible();
    await db.update(memberships).set({ status: "suspended" }).where(eq(memberships.userId, ids.member));
    await memberPage.reload();
    await expect(memberPage.getByText(teaching.title)).toHaveCount(0);
    const stillOpen = published.find((offer) => offer.published && offer.id !== teaching.id)!;
    expect([401, 403]).toContain((await send(member, stillOpen.id)).status());
    await db.update(memberships).set({ status: "revoked" }).where(eq(memberships.userId, ids.member));
    expect([401, 403]).toContain((await send(member, stillOpen.id)).status());
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    const fixtures = await db.select({ id: eliteServiceOffers.id }).from(eliteServiceOffers).where(eq(eliteServiceOffers.createdBy, ids.admin));
    if (fixtures.length) await db.delete(eliteServiceRequests).where(inArray(eliteServiceRequests.offerId, fixtures.map((offer) => offer.id)));
    await db.delete(eliteServiceOffers).where(eq(eliteServiceOffers.createdBy, ids.admin));
    await db.delete(denaEliteIntake).where(inArray(denaEliteIntake.studentUserId, names));
    await db.delete(auditLogs).where(eq(auditLogs.actorId, ids.admin));
    await db.delete(user).where(inArray(user.id, names));
  }
});

test("administrator records only private proposed Tehran times with revision-safe changes and cancellation", async ({ browser }) => {
  test.setTimeout(120_000);
  const db = getDb(), origin = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const ids = { member: randomUUID(), admin: randomUUID(), otherMember: randomUUID() };
  const names = Object.values(ids), contexts: BrowserContext[] = [];
  const base = "/admin/elite-intake/services";
  const endpoint = origin + "/api/admin/elite-service-schedules";
  const school = "/student/elite-club/educational-support";
  const suffix = randomUUID().slice(0, 7);
  const title = "برنامه‌ریزی آزمایشی " + suffix;
  const tehranClock = new Intl.DateTimeFormat("sv-SE", { timeZone: eliteTehranZone,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const point = (minutes: number) => new Date(Math.floor(Date.now() / 60000) * 60000 + minutes * 60000);
  const start = point(1500), revised = point(1550);
  const formTime = (date: Date) => tehranClock.format(date).replace(" ", "T");
  const stamp = new Date(Date.now() - 3_600_000);
  try {
    await db.insert(user).values(names.map((id) => ({ id, name: "Synthetic Schedule", email: id + "@example.test" })));
    await db.insert(memberships).values([
      { userId: ids.member, role: "student" }, { userId: ids.otherMember, role: "student" },
      { userId: ids.admin, role: "admin" },
    ]);
    const enrolled = await db.insert(denaEliteIntake).values([ids.member, ids.otherMember].map((studentUserId) => ({
      studentUserId, status: "approved" as const, submittedAt: stamp, decidedAt: stamp, decidedBy: ids.admin,
    }))).returning();
    const [own, other] = [ids.member, ids.otherMember].map((id) => enrolled.find((item) => item.studentUserId === id)!);
    const offers = await db.insert(eliteServiceOffers).values([
      ...eliteScheduleCategories.map((category) => ({ category, title: title + " " + category, description: "آزمایشی",
        published: true, createdBy: ids.admin })),
      { category: "teaching-support", title: title + " helper", description: "آزمایشی", published: true, createdBy: ids.admin },
      { category: "educational-support", title: title + " pending", description: "آزمایشی", published: true, createdBy: ids.admin },
    ]).returning();
    const opportunities = await db.insert(eliteServiceRequests).values([
      ...offers.slice(0, 4).map((offer) => ({ offerId: offer.id, applicationId: own.id, status: "reviewed" as const,
        submittedAt: stamp, reviewedAt: stamp, reviewedBy: ids.admin })),
      { offerId: offers[0].id, applicationId: other.id, status: "reviewed", submittedAt: stamp, reviewedAt: stamp, reviewedBy: ids.admin },
      { offerId: offers[4].id, applicationId: own.id, status: "submitted" },
    ]).returning();
    const [education, business, recreation, helper, otherRequest, pending] = opportunities;
    async function signIn(id: string) {
      const token = randomUUID();
      await db.insert(session).values({ userId: id, token, expiresAt: new Date(Date.now() + 3_600_000) });
      const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
      const context = await browser.newContext();
      contexts.push(context);
      await context.addCookies([{
        url: origin, name: "better-auth.session_token", value: signed.split(";")[0]!.slice("better-auth.session_token=".length),
        httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      return context;
    }
    const [admin, member, foreign] = await Promise.all([ids.admin, ids.member, ids.otherMember].map(signIn));
    const [adminPage, memberPage, foreignPage] = await Promise.all([admin, member, foreign].map((context) => context.newPage()));
    await adminPage.goto(origin + base);
    const entry = adminPage.getByRole("link", { name: "زمان پیشنهادی درخواست‌های بررسی‌شده" });
    await expect(entry).toHaveAttribute("href", base + "/schedules");
    await entry.click();
    await expect(adminPage.getByRole("heading", { name: "زمان پیشنهادی خدمات باشگاه" })).toBeVisible();
    await expect(adminPage.getByText(helper.id, { exact: true })).toHaveCount(0);
    await expect(adminPage.getByText(pending.id, { exact: true })).toHaveCount(0);
    const post = (context: BrowserContext, data: object, sameOrigin = origin) =>
      context.request.post(endpoint, { data, headers: { Origin: sameOrigin } });
    const first = { action: "schedule", requestId: education.id, expectedRevision: 0, tehranTime: formTime(start) };
    expect((await post(member, first)).status()).toBe(403);
    expect((await post(admin, first, "https://not-dena.example.test")).status()).toBe(403);
    expect((await post(admin, { ...first, requestId: helper.id })).status()).toBe(404);
    expect((await post(admin, { ...first, requestId: pending.id })).status()).toBe(404);
    expect((await post(admin, { ...first, tehranTime: "2030-02-30T12:15" })).status()).toBe(400);
    expect((await post(admin, { ...first, tehranTime: formTime(point(-60)) })).status()).toBe(409);

    const responseEndpoint = origin + "/api/student/elite-service-schedules";
    const ownResponse = (context: BrowserContext, requestId: string, expectedRevision: number,
      decision = "accepted", sameOrigin = origin) => context.request.post(responseEndpoint, {
      data: { requestId, expectedRevision, decision }, headers: { Origin: sameOrigin },
    });
    const row = adminPage.getByRole("listitem").filter({ hasText: education.id });
    await row.getByLabel("تاریخ میلادی و ساعت پیشنهادی (وقت تهران)").fill(formTime(start));
    await row.getByRole("button", { name: "ثبت زمان پیشنهادی" }).click();
    await expect(row.locator("time")).toHaveAttribute("datetime", start.toISOString());
    for (const request of [business, recreation]) {
      const otherCategory = adminPage.getByRole("listitem").filter({ hasText: request.id });
      await otherCategory.getByLabel("تاریخ میلادی و ساعت پیشنهادی (وقت تهران)").fill(formTime(start));
      await otherCategory.getByRole("button", { name: "ثبت زمان پیشنهادی" }).click();
      await expect(otherCategory.locator("time")).toHaveAttribute("datetime", start.toISOString());
    }
    expect((await post(admin, first)).status()).toBe(409);
    expect((await post(admin, { ...first, expectedRevision: 1, action: "reschedule" })).status()).toBe(409);
    await memberPage.goto(origin + school);
    const ownCard = memberPage.getByRole("listitem").filter({ hasText: education.id });
    await expect(ownCard.locator("time")).toHaveAttribute("datetime", start.toISOString());
    await foreignPage.goto(origin + school);
    await expect(foreignPage.getByText(otherRequest.id, { exact: true })).toBeVisible();
    await expect(foreignPage.getByText(education.id, { exact: true })).toHaveCount(0);
    await expect(foreignPage.locator("time")).toHaveCount(0);
    expect((await ownResponse(foreign, education.id, 1)).status()).toBe(404);
    expect((await ownResponse(member, helper.id, 1)).status()).toBe(404);
    expect((await ownResponse(member, pending.id, 1)).status()).toBe(404);
    expect((await ownResponse(member, education.id, 1, "accepted", "https://not-dena.example.test")).status()).toBe(403);
    await ownCard.getByRole("button", { name: "پذیرش زمان پیشنهادی", exact: true }).click();
    await expect(ownCard.getByText("زمان پیشنهادی را پذیرفتید.", { exact: true })).toBeVisible();
    expect((await ownResponse(member, education.id, 1)).status()).toBe(200);
    expect((await ownResponse(member, education.id, 1, "declined")).status()).toBe(409);
    await adminPage.reload();
    await expect(row.getByText("پاسخ عضو به همین زمان: پذیرفته شد", { exact: true })).toBeVisible();

    await row.getByLabel("تاریخ میلادی و ساعت پیشنهادی (وقت تهران)").fill(formTime(revised));
    await row.getByRole("button", { name: "تغییر زمان پیشنهادی" }).click();
    await expect(row.locator("time")).toHaveAttribute("datetime", revised.toISOString());
    await memberPage.reload();
    await expect(ownCard.locator("time")).toHaveAttribute("datetime", revised.toISOString());
    await expect(ownCard.getByText("زمان پیشنهادی را پذیرفتید.", { exact: true })).toHaveCount(0);
    expect((await ownResponse(member, education.id, 1)).status()).toBe(409);
    await ownCard.getByRole("button", { name: "نپذیرفتن زمان پیشنهادی", exact: true }).click();
    await expect(ownCard.getByText("زمان پیشنهادی را نپذیرفتید.", { exact: true })).toBeVisible();
    await adminPage.reload();
    await expect(row.getByText("پاسخ عضو به همین زمان: پذیرفته نشد", { exact: true })).toBeVisible();

    await row.getByRole("button", { name: "لغو زمان پیشنهادی" }).click();
    await expect(row.getByText("زمان پیشنهادی لغو شده است.")).toBeVisible();
    await memberPage.reload();
    await expect(ownCard.getByText("زمان پیشنهادی لغو شده است.")).toBeVisible();
    await expect(ownCard.locator("time")).toHaveCount(0);
    await expect(ownCard.getByRole("button", { name: "پذیرش زمان پیشنهادی", exact: true })).toHaveCount(0);
    expect((await ownResponse(member, education.id, 3)).status()).toBe(409);
    expect((await ownResponse(member, education.id, 2)).status()).toBe(409);
    // Exercise the cutoff with a previously valid proposal that has already started.
    await db.update(eliteServiceSchedules).set({ recordedAt: point(-120), startsAt: point(-60) })
      .where(eq(eliteServiceSchedules.requestId, business.id));
    expect((await ownResponse(member, business.id, 1)).status()).toBe(409);
    await memberPage.goto(origin + "/student/elite-club/business-support");
    await expect(memberPage.getByText("مهلت پاسخ به زمان پیشنهادی گذشته است.", { exact: true })).toBeVisible();
    await memberPage.goto(origin + school);
    const history = await db.select().from(eliteServiceSchedules).where(eq(eliteServiceSchedules.requestId, education.id));
    expect(history.map((event) => [event.revision, event.action, event.startsAt?.toISOString() ?? null]).sort()).toEqual([
      [1, "schedule", start.toISOString()], [2, "reschedule", revised.toISOString()], [3, "cancel", null],
    ]);
    const audits = await db.select({ action: auditLogs.action, actorId: auditLogs.actorId })
      .from(auditLogs).where(inArray(auditLogs.entityId, history.map((event) => event.id)));
    const replies = await db.select({ scheduleId: eliteServiceScheduleResponses.scheduleId, decision: eliteServiceScheduleResponses.decision })
      .from(eliteServiceScheduleResponses).where(inArray(eliteServiceScheduleResponses.scheduleId, history.map((event) => event.id)));
    expect(replies).toHaveLength(2);
    expect(replies).toEqual(expect.arrayContaining([
      { scheduleId: history.find((event) => event.revision === 1)!.id, decision: "accepted" },
      { scheduleId: history.find((event) => event.revision === 2)!.id, decision: "declined" },
    ]));
    expect(audits).toHaveLength(5);
    expect(audits.filter((entry) => entry.actorId === ids.member)).toEqual(expect.arrayContaining([
      { action: "elite.service.schedule_accepted", actorId: ids.member },
      { action: "elite.service.schedule_declined", actorId: ids.member },
    ]));
    expect(audits).toEqual(expect.arrayContaining(["recorded", "changed", "cancelled"].map((kind) =>
      ({ action: "elite.service.schedule_" + kind, actorId: ids.admin }))));
    await db.update(memberships).set({ status: "suspended" }).where(eq(memberships.userId, ids.member));
    await memberPage.reload();
    await expect(memberPage.getByText(education.id, { exact: true })).toHaveCount(0);
    expect((await post(admin, { ...first, expectedRevision: 3 })).status()).toBe(409);
    expect([401, 403]).toContain((await ownResponse(member, business.id, 1)).status());
    await db.update(memberships).set({ status: "revoked" }).where(eq(memberships.userId, ids.member));
    expect([401, 403]).toContain((await ownResponse(member, recreation.id, 1)).status());
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    const fixtures = await db.select({ id: eliteServiceOffers.id }).from(eliteServiceOffers).where(eq(eliteServiceOffers.createdBy, ids.admin));
    if (fixtures.length) {
      const offerIds = fixtures.map((offer) => offer.id);
      const scheduleIds = await db.select({ id: eliteServiceSchedules.id }).from(eliteServiceSchedules)
        .where(inArray(eliteServiceSchedules.offerId, offerIds));
      if (scheduleIds.length) await db.delete(eliteServiceScheduleResponses)
        .where(inArray(eliteServiceScheduleResponses.scheduleId, scheduleIds.map((event) => event.id)));
      await db.delete(eliteServiceSchedules).where(inArray(eliteServiceSchedules.offerId, offerIds));
      await db.delete(eliteServiceRequests).where(inArray(eliteServiceRequests.offerId, offerIds));
    }
    await db.delete(eliteServiceOffers).where(eq(eliteServiceOffers.createdBy, ids.admin));
    await db.delete(denaEliteIntake).where(inArray(denaEliteIntake.studentUserId, names));
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, [ids.admin, ids.member]));
    await db.delete(user).where(inArray(user.id, names));
  }
});

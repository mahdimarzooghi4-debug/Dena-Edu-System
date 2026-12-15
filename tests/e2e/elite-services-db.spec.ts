import { randomUUID } from "node:crypto";
import { serializeSignedCookie } from "better-call";
import { eq, inArray } from "drizzle-orm";
import { expect, test, type BrowserContext } from "@playwright/test";
import { getDb } from "../../src/db";
import { auditLogs, denaEliteIntake, eliteServiceOffers, eliteServiceRequests, independentEducatorProfiles, memberships, session, user } from "../../src/db/schema";
import { eliteServiceCategories } from "../../src/domain/access/elite-services";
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

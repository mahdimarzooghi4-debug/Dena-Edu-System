import { randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { eq, inArray } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { expect, test } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  auditLogs, courses, memberships, session, supervisionEvents, supervisionGrants, user, verifiedEntities,
} from "../../src/db/schema";

test("institute dashboard counts older actionable supervision and opens the second queue page", async ({ page, context }) => {
  const db = getDb();
  const [operator, provider, providerId, institute, otherInstitute, foreignCourse, token] =
    Array.from({ length: 7 }, () => randomUUID());
  const pending = Array.from({ length: 51 }, () => randomUUID());
  const approved = Array.from({ length: 21 }, () => randomUUID());
  const ids = [...pending, ...approved, foreignCourse];
  const older = Date.now() - 3_600_000;
  const recent = Date.now() - 60_000;
  const targetTitle = "Old request 51";
  try {
    await db.insert(user).values([operator, provider].map((id) => ({
      id, name: "Synthetic supervision", email: `${id}@example.test`,
    })));
    await db.insert(verifiedEntities).values([
      { id: providerId, role: "provider", name: "Provider fixture", evidenceReference: "test", verifiedByUserId: operator },
      { id: institute, role: "institute", name: "Institute fixture", evidenceReference: "test", verifiedByUserId: operator },
      { id: otherInstitute, role: "institute", name: "Other institute fixture", evidenceReference: "test", verifiedByUserId: operator },
    ]);
    await db.insert(memberships).values([
      { userId: operator, role: "institute", instituteId: institute },
      { userId: provider, role: "provider", providerId },
    ]);
    await db.insert(session).values({ userId: operator, token, expiresAt: new Date(Date.now() + 3600000) });
    await db.insert(courses).values([
      ...pending.map((id, i) => ({ id, title: `Old request ${i + 1}`, providerId, responsibleInstituteId: institute })),
      ...approved.map((id, i) => ({ id, title: `New approved ${i + 1}`, providerId, responsibleInstituteId: institute })),
      { id: foreignCourse, title: "Foreign old request", providerId, responsibleInstituteId: otherInstitute },
    ]);
    await db.insert(supervisionGrants).values([
      ...pending.map((courseId, i) => ({
        courseId, providerId, instituteId: institute, requestedByProviderUserId: provider, requestedAt: new Date(older + i * 1000),
      })),
      ...approved.map((courseId, i) => ({
        courseId, providerId, instituteId: institute, requestedByProviderUserId: provider,
        requestedAt: new Date(recent + i * 1000), status: "approved" as const,
        approvedByInstituteUserId: operator, approvedAt: new Date(recent + i * 1000),
      })),
      { courseId: foreignCourse, providerId, instituteId: otherInstitute, requestedByProviderUserId: provider, requestedAt: new Date(older) },
    ]);

    const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
    const cookie = signed.split(";")[0];
    await context.addCookies([{ name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://localhost:3000" }]);
    await page.goto("http://localhost:3000/institute");
    await expectAuthenticatedRtlLayout(page, "institute", "mobile");
    await expect(page.getByText("New approved 21", { exact: true })).toBeVisible();
    await expect(page.getByText(targetTitle, { exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: /۵۱ درخواست نظارت در انتظار تصمیم/ }).click();
    await expect(page).toHaveURL("http://localhost:3000/institute/providers?status=requested");
    await expect(page.getByRole("heading", { name: "Old request 1", exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Foreign old request", exact: true })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: targetTitle, exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "درخواست‌های بعدی نظارت", exact: true }).click();
    const card = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: targetTitle, exact: true }) });
    await expect(card).toBeVisible();
    await expectAuthenticatedRtlLayout(page, "institute/providers", "mobile", [320, 390, 1440]);
    await card.getByLabel("دلیل تصمیم").fill("تأیید آزمایشی دوره از صفحهٔ دوم.");
    await card.getByRole("button", { name: "تأیید نظارت همین دوره" }).click();
    await expect(page.getByText("تصمیم نظارتی فقط برای همان دوره ثبت و بلافاصله در دسترسی‌ها اعمال شد.")).toBeVisible();
    await expect(card).toHaveCount(0);
    const [changed] = await db.select({ status: supervisionGrants.status }).from(supervisionGrants)
      .where(eq(supervisionGrants.courseId, pending.at(-1)!));
    expect(changed.status).toBe("approved");
    await page.goto("http://localhost:3000/institute");
    await expect(page.getByRole("link", { name: /۵۰ درخواست نظارت در انتظار تصمیم/ })).toBeVisible();
    const foreign = await page.request.get(`http://localhost:3000/api/institute/supervision?status=requested&before=${foreignCourse}`);
    expect(foreign.status()).toBe(200);
    expect(await foreign.json()).toEqual({ courses: [], next: null });
    expect((await page.request.get("http://localhost:3000/api/institute/supervision?before=bad")).status()).toBe(400);
  } finally {
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, [operator, provider]));
    await db.delete(supervisionEvents).where(inArray(supervisionEvents.courseId, ids));
    await db.delete(supervisionGrants).where(inArray(supervisionGrants.courseId, ids));
    await db.delete(courses).where(inArray(courses.id, ids));
    await db.delete(session).where(inArray(session.userId, [operator]));
    await db.delete(memberships).where(inArray(memberships.userId, [operator, provider]));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, [providerId, institute, otherInstitute]));
    await db.delete(user).where(inArray(user.id, [operator, provider]));
  }
});

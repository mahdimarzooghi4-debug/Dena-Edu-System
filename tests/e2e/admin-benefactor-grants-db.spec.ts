import { randomUUID } from "node:crypto";
import { inArray, sql } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { test, expect } from "@playwright/test";
import { getDb } from "../../src/db";
import { courses, memberships, session, studentEnrollments, user, verifiedEntities } from "../../src/db/schema";

test("admin navigation grants and revokes existing support", async ({ page, context }) => {
  const db = getDb();
  const [admin, learner, benefactor, institute, course, enrollment, token] = Array.from({ length: 7 }, () => randomUUID());
  try {
    await db.insert(user).values([
      { id: admin, name: "Management fixture", email: admin + "@example.test" },
      { id: learner, name: "Synthetic learner", email: learner + "@example.test" },
    ]);
    await db.insert(verifiedEntities).values([
      { id: benefactor, name: "Sample benefactor", role: "benefactor", evidenceReference: "test", verifiedByUserId: admin },
      { id: institute, name: "Sample institute", role: "institute", evidenceReference: "test", verifiedByUserId: admin },
    ]);
    await db.insert(memberships).values({ userId: admin, role: "admin" });
    await db.insert(session).values({ userId: admin, token, expiresAt: new Date(Date.now() + 3600000) });
    await db.insert(courses).values({
      id: course, title: "Grant Course Fixture", ownerType: "institute", responsibleInstituteId: institute,
    });
    await db.insert(studentEnrollments).values({ id: enrollment, studentUserId: learner, courseId: course });
    const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
    const cookie = signed.split(";")[0];
    await context.addCookies([{ name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://localhost:3000" }]);
    await page.goto("http://localhost:3000/admin");
    await page.getByRole("navigation", { name: "منوی ادمین", exact: true })
      .getByRole("link", { name: "مجوز گزارش حامیان" }).click();
    await expect(page.getByRole("heading", { name: "دسترسی حامی به گزارش آموزشی ناشناس" })).toBeVisible();
    await page.getByLabel("شناسهٔ حامی", { exact: true }).fill(benefactor);
    await page.getByLabel("شناسهٔ ثبت‌نام فعال دانش‌آموز", { exact: true }).fill(enrollment);
    await page.getByLabel("مرجع تأییدشدهٔ پرداخت", { exact: true }).fill("approved synthetic fixture");
    await page.getByRole("checkbox", { name: "مدرک پرداخت را با این حامی و همین ثبت‌نام تطبیق دادم." }).check();
    await page.getByRole("button", { name: "ثبت مجوز گزارش" }).click();
    const grantStatus = page.getByRole("status").filter({ hasText: "مجوز ثبت شد." });
    await expect(grantStatus).toBeVisible();
    const grantId = await grantStatus.locator("bdi").innerText();
    await expect(page.getByText("Sample benefactor · Grant Course Fixture", { exact: true })).toBeVisible();
    await expect(page.getByText("approved synthetic fixture", { exact: true })).toHaveCount(0);
    await page.getByLabel("شناسهٔ مجوز", { exact: true }).fill(grantId);
    await page.getByRole("checkbox", { name: "لغو دسترسی این مجوز را تأیید می‌کنم." }).check();
    await page.getByRole("button", { name: "لغو دسترسی گزارش" }).click();
    await expect(page.getByRole("status").filter({ hasText: "دسترسی لغو شد." })).toBeVisible();
    const result = await db.execute<{ confirmed_by: string; revoked_by: string }>(sql`
      SELECT confirmed_by, revoked_by FROM dena_benefactor_learning_grants WHERE id = ${grantId}
    `);
    expect(result[0]).toMatchObject({ confirmed_by: admin, revoked_by: admin });
  } finally {
    await db.execute(sql`DELETE FROM dena_benefactor_learning_grants WHERE enrollment_id = ${enrollment}`);
    await db.execute(sql`DELETE FROM dena_benefactor_recipients WHERE benefactor_id = ${benefactor}`);
    await db.delete(studentEnrollments).where(inArray(studentEnrollments.id, [enrollment]));
    await db.delete(courses).where(inArray(courses.id, [course]));
    await db.delete(session).where(inArray(session.token, [token]));
    await db.delete(memberships).where(inArray(memberships.userId, [admin]));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, [benefactor, institute]));
    await db.delete(user).where(inArray(user.id, [admin, learner]));
  }
});

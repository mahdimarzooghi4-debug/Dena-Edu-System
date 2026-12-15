import { randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { inArray, sql } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { test, expect } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  auditLogs, courses, memberships, organizationCourseReportAssignments as assignments,
  session, user, verifiedEntities,
} from "../../src/db/schema";

test("admin assigns and revokes a published course; scoped organization sees title only", async ({ page, context }) => {
  const db = getDb();
  const [admin, manager, otherManager, organization, otherOrganization, institute, course, draft,
    adminToken, managerToken, otherToken] = Array.from({ length: 11 }, () => randomUUID());
  const users = [admin, manager, otherManager];
  const entities = [organization, otherOrganization, institute];
  const courseIds = [course, draft];
  async function signIn(token: string) {
    const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
    const cookie = signed.split(";")[0];
    await context.addCookies([{ name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://localhost:3000" }]);
  }
  try {
    await db.insert(user).values(users.map((id) => ({ id, name: "Synthetic account", email: id + "@example.test" })));
    await db.insert(verifiedEntities).values([
      { id: organization, name: "Fixture organization", role: "organization", evidenceReference: "test", verifiedByUserId: admin },
      { id: otherOrganization, name: "Other organization", role: "organization", evidenceReference: "test", verifiedByUserId: admin },
      { id: institute, name: "Fixture institute", role: "institute", evidenceReference: "test", verifiedByUserId: admin },
    ]);
    await db.insert(memberships).values([
      { userId: admin, role: "admin" }, { userId: manager, role: "organization", organizationId: organization },
      { userId: otherManager, role: "organization", organizationId: otherOrganization },
    ]);
    await db.insert(session).values([adminToken, managerToken, otherToken].map((token, i) => ({
      userId: users[i], token, expiresAt: new Date(Date.now() + 3600000),
    })));
    await db.insert(courses).values([
      { id: course, title: "Assigned Course Fixture", ownerType: "institute", publicationStatus: "published", publishedAt: new Date(), responsibleInstituteId: institute },
      { id: draft, title: "Draft Course Fixture", ownerType: "institute", responsibleInstituteId: institute },
    ]);
    await signIn(adminToken);
    await page.goto("http://localhost:3000/admin");
    await expectAuthenticatedRtlLayout(page, "admin", "both");
    await page.getByRole("navigation", { name: "منوی ادمین", exact: true })
      .getByRole("link", { name: "تخصیص دوره به سازمان" }).click();
    await expectAuthenticatedRtlLayout(page, "admin/organization-course-assignments", "both", [320, 390, 1440]);
    const response = await page.request.post("http://localhost:3000/api/admin/organization-course-assignments", {
      headers: { Origin: "http://localhost:3000" }, data: { action: "assign", organizationId: organization, courseId: draft },
    });
    expect(response.status()).toBe(409);
    await page.getByLabel("شناسهٔ سازمان", { exact: true }).fill(organization);
    await page.getByLabel("شناسهٔ دورهٔ منتشرشده", { exact: true }).fill(course);
    await page.getByRole("checkbox", { name: "تخصیص همین دوره به همین سازمان را تأیید می‌کنم." }).check();
    await page.getByRole("button", { name: "ثبت تخصیص دوره" }).click();
    await expect(page.getByRole("status").filter({ hasText: "دوره به سازمان تخصیص یافت." })).toBeVisible();
    await expect(page.getByText("Fixture organization · Assigned Course Fixture", { exact: true })).toBeVisible();

    await signIn(managerToken);
    await page.goto("http://localhost:3000/organization/reports/course");
    await expectAuthenticatedRtlLayout(page, "organization", "text");
    await expect(page.getByRole("main").getByText("Assigned Course Fixture", { exact: true })).toBeVisible();
    const html = await page.locator("main").innerHTML();
    for (const id of [...users, ...entities, ...courseIds]) expect(html).not.toContain(id);
    await expect(page.getByText("نمایش نمره در نسخهٔ عملیاتی فعال نیست.")).toBeVisible();
    await signIn(otherToken);
    await page.reload();
    await expect(page.getByRole("main").getByText("Assigned Course Fixture", { exact: true })).toHaveCount(0);
    const denied = await page.request.post("http://localhost:3000/api/admin/organization-course-assignments", {
      headers: { Origin: "http://localhost:3000" }, data: { action: "assign", organizationId: otherOrganization, courseId: course },
    });
    expect(denied.status()).toBe(403);

    await signIn(adminToken);
    await page.goto("http://localhost:3000/admin/organization-course-assignments");
    await page.getByRole("checkbox", { name: "لغو همین تخصیص را تأیید می‌کنم." }).check();
    await page.getByRole("button", { name: "لغو تخصیص" }).click();
    await expect(page.getByText("لغوشده", { exact: true })).toBeVisible();
    await signIn(managerToken);
    await page.goto("http://localhost:3000/organization/reports/course");
    await expect(page.getByRole("main").getByText("Assigned Course Fixture", { exact: true })).toHaveCount(0);
    const audit = await db.execute<{ action: string }>(sql`
      SELECT action FROM ${auditLogs} WHERE actor_id = ${admin} ORDER BY created_at, action
    `);
    expect(audit.map((item) => item.action)).toEqual([
      "organization.course_report.assigned", "organization.course_report.revoked",
    ]);
  } finally {
    await db.delete(auditLogs).where(inArray(auditLogs.actorId, [admin]));
    await db.delete(assignments).where(inArray(assignments.organizationId, [organization, otherOrganization]));
    await db.delete(courses).where(inArray(courses.id, courseIds));
    await db.delete(session).where(inArray(session.userId, users));
    await db.delete(memberships).where(inArray(memberships.userId, users));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, entities));
    await db.delete(user).where(inArray(user.id, users));
  }
});

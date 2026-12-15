import { randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { inArray } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { expect, test } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  memberships, providerInstituteCollaborations, session, user, verifiedEntities,
} from "../../src/db/schema";

test("provider services pages approved institutions independently of newer history", async ({ page, context }) => {
  const db = getDb();
  const [admin, provider, providerId, otherProviderId, foreignInstitute, historyInstitute, foreignApproval, token] =
    Array.from({ length: 8 }, () => randomUUID());
  const instituteIds = Array.from({ length: 21 }, () => randomUUID());
  const entities = [providerId, otherProviderId, foreignInstitute, historyInstitute, ...instituteIds];
  const old = new Date(Date.now() - 172_800_000);
  const recent = new Date(Date.now() - 60_000);
  try {
    await db.insert(user).values([admin, provider].map((id) => ({
      id, name: "Synthetic provider session", email: `${id}@example.test`,
    })));
    await db.insert(verifiedEntities).values([
      { id: providerId, name: "My Provider Fixture", role: "provider", evidenceReference: "test", verifiedByUserId: admin },
      { id: otherProviderId, name: "Other Provider Fixture", role: "provider", evidenceReference: "test", verifiedByUserId: admin },
      { id: foreignInstitute, name: "Foreign Approval Fixture", role: "institute", evidenceReference: "test", verifiedByUserId: admin },
      { id: historyInstitute, name: "Newer History Fixture", role: "institute", evidenceReference: "test", verifiedByUserId: admin },
      ...instituteIds.map((id, i) => ({ id, name: `Approved Fixture ${i + 1}`, role: "institute" as const, evidenceReference: "test", verifiedByUserId: admin })),
    ]);
    await db.insert(memberships).values({ userId: provider, role: "provider", providerId });
    await db.insert(session).values({ userId: provider, token, expiresAt: new Date(Date.now() + 3600000) });
    const approved = {
      requestedByUserId: provider, status: "approved" as const, createdAt: old,
      instituteReviewedByUserId: admin, instituteReviewedAt: old, instituteDecisionReason: "Fixture institute approval",
      denaReviewedByUserId: admin, denaReviewedAt: old, denaDecisionReason: "Fixture Dena approval",
    };
    await db.insert(providerInstituteCollaborations).values([
      ...instituteIds.map((instituteId) => ({ ...approved, providerId, instituteId, clientRequestId: randomUUID() })),
      { ...approved, id: foreignApproval, providerId: otherProviderId, instituteId: foreignInstitute, clientRequestId: randomUUID() },
    ]);
    await db.insert(providerInstituteCollaborations).values(Array.from({ length: 101 }, () => ({
      providerId, instituteId: historyInstitute, clientRequestId: randomUUID(), requestedByUserId: provider,
      status: "requested" as const, createdAt: recent, withdrawnAt: recent,
    })));
    const signed = await serializeSignedCookie("better-auth.session_token", token, process.env.BETTER_AUTH_SECRET!);
    const cookie = signed.split(";")[0];
    await context.addCookies([{ name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1), url: "http://localhost:3000" }]);
    await page.goto("http://localhost:3000/provider");
    await expectAuthenticatedRtlLayout(page, "provider", "both");
    await page.locator('a[href="/provider/services"]').first().click();
    await expect(page.getByRole("heading", { name: "مؤسسه‌های ناظر تأییدشده" })).toBeVisible();
    const rows = page.getByText(/^Approved Fixture [0-9]+$/);
    await expect(rows).toHaveCount(20);
    await expectAuthenticatedRtlLayout(page, "provider/services", "both", [320, 390, 1440]);
    const first = await rows.allTextContents();
    await expect(page.getByText("Newer History Fixture", { exact: true })).toHaveCount(0);
    await expect(page.getByText("Foreign Approval Fixture", { exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "همکاری‌های تأییدشدهٔ قدیمی‌تر", exact: true }).click();
    await expect(rows).toHaveCount(1);
    expect(new Set([...first, ...await rows.allTextContents()]).size).toBe(21);
    await expect(page.getByRole("link", { name: "همکاری‌های تأییدشدهٔ قدیمی‌تر", exact: true })).toHaveCount(0);
    await page.getByRole("link", { name: "جزئیات تأیید همکاری", exact: true }).click();
    await expect(page.getByRole("heading", { name: "وضعیت درخواست همکاری" })).toBeVisible();
    await page.goto(`http://localhost:3000/provider/services?before=${foreignApproval}`);
    await expect(rows).toHaveCount(0);
    await expect(page.getByRole("link", { name: "بازگشت به نخستین صفحه", exact: true })).toBeVisible();
  } finally {
    await db.delete(providerInstituteCollaborations).where(inArray(providerInstituteCollaborations.providerId, [providerId, otherProviderId]));
    await db.delete(session).where(inArray(session.userId, [provider]));
    await db.delete(memberships).where(inArray(memberships.userId, [provider]));
    await db.delete(verifiedEntities).where(inArray(verifiedEntities.id, entities));
    await db.delete(user).where(inArray(user.id, [admin, provider]));
  }
});

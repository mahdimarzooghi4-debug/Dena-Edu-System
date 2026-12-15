import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, test } from "@playwright/test";
import { getDb } from "../../src/db";
import { user } from "../../src/db/schema";

test("mobile UI returns to institute application after OTP, then signs out", async ({ page }) => {
  const token = process.env.DENA_SMS_GATEWAY_TOKEN;
  if (process.env.DENA_DB_INTEGRATION !== "1" || !token) throw new Error("OTP mock is required");
  const phone = `+989${String(randomInt(1_000_000_000)).padStart(9, "0")}`;
  let userId: string | undefined;
  try {
    // The configured BETTER_AUTH_URL in CI is localhost, not 127.0.0.1.
    // Verify same-origin CSRF handling from the canonical app origin.
    await page.goto("http://localhost:3000/login?next=%2Faccount%2Frole-applications");
    await expect(page.getByRole("heading", { name: "ورود یا ثبت‌نام" })).toBeVisible();
    const local = "0" + phone.slice(3);
    const persian = local.replace(/\d/g, (digit) => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
    await page.getByLabel("شماره موبایل").fill(persian);
    await page.getByRole("button", { name: "دریافت کد تأیید" }).click();
    await expect(page.getByLabel("کد تأیید")).toBeVisible();

    const response = await fetch(
      `http://127.0.0.1:4317/__test__/code?phone=${encodeURIComponent(phone)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(response.status).toBe(200);
    const { code } = await response.json() as { code: string };
    await page.getByLabel("کد تأیید").fill(code);
    await page.getByRole("button", { name: "تأیید و ورود" }).click();
    await expect(page).toHaveURL("http://localhost:3000/account/role-applications");
    await expect(page.getByRole("heading", { name: "درخواست دسترسی جدید" })).toBeVisible();
    await expect(page.getByLabel("نوع درخواست")).toHaveValue("institute");
    

    const identity = await page.request.get("http://localhost:3000/api/access/me");
    expect(identity.status()).toBe(200);
    const access = await identity.json();
    expect(access.memberships).toEqual([{ role: "student" }]);
    userId = access.userId as string;

    await page.goto("http://localhost:3000/account");

    await page.getByRole("button", { name: "خروج از حساب" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("button", { name: "دریافت کد تأیید" })).toBeVisible();
    expect((await page.request.get("http://localhost:3000/api/access/me")).status()).toBe(401);
  } finally {
    if (userId) await getDb().delete(user).where(eq(user.id, userId));
  }
});

test("public signup verifies phone before activating a student account", async ({ page }) => {
  const token = process.env.DENA_SMS_GATEWAY_TOKEN;
  if (process.env.DENA_DB_INTEGRATION !== "1" || !token) throw new Error("OTP mock is required");
  const phone = `+989${String(randomInt(1_000_000_000)).padStart(9, "0")}`;
  try {
    await page.goto("http://localhost:3000/signup");
    await expect(page.getByRole("heading", { name: "حساب دانش‌آموزی دنا را بساز" })).toBeVisible();
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
    await page.getByLabel("شماره موبایل").fill("0" + phone.slice(3));
    await page.getByRole("button", { name: "دریافت کد تأیید" }).click();
    await expect(page.getByLabel("کد تأیید")).toBeVisible();
    expect((await page.request.get("http://localhost:3000/api/access/me")).status()).toBe(401);

    const message = await fetch(
      `http://127.0.0.1:4317/__test__/code?phone=${encodeURIComponent(phone)}`,
      { headers: { Authorization: `Bearer ${token}` } },
    );
    expect(message.status).toBe(200);
    const { code } = await message.json() as { code: string };
    await page.getByLabel("کد تأیید").fill(code);
    await page.getByRole("button", { name: "تأیید و ورود" }).click();
    await expect(page).toHaveURL("http://localhost:3000/account");
    const identity = await page.request.get("http://localhost:3000/api/access/me");
    expect(identity.status()).toBe(200);
    expect((await identity.json()).memberships).toEqual([{ role: "student" }]);
  } finally {
    await getDb().delete(user).where(eq(user.phoneNumber, phone));
  }
});

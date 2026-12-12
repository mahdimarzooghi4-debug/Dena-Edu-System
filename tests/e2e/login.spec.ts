import { expect, test } from "@playwright/test";

test.skip(process.env.DENA_DB_INTEGRATION === "1", "offline-only UI");

test("Persian login explains when SMS is not configured and never simulates an OTP", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "ورود یا ثبت‌نام" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("ورود با پیامک در این محیط هنوز فعال نشده است");
  await expect(page.getByRole("button", { name: "دریافت کد تأیید" })).toBeDisabled();
  await expect(page.getByText("کد شما", { exact: false })).toHaveCount(0);
});

test("mobile login is readable at approved widths without horizontal overflow", async ({ page }) => {
  for (const width of [375, 390, 1440]) {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "ورود یا ثبت‌نام" })).toBeVisible();
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > window.innerWidth + 1,
    );
    expect(overflow).toBe(false);
  }
});

test("signup and lost-phone help never collect obsolete credentials", async ({ page }) => {
  await page.goto("/signup");
  await expect(page.getByRole("heading", { name: "حساب دانش‌آموزی دنا را بساز" })).toBeVisible();
  await expect(page.getByLabel("شماره موبایل")).toBeDisabled();
  await expect(page.locator('input[type="password"]')).toHaveCount(0);
  await expect(page.getByRole("button", { name: "دریافت کد تأیید" })).toBeDisabled();
  await page.getByRole("link", { name: "قبلاً حساب ساخته‌ای؟ وارد شو" }).click();
  await page.getByRole("link", { name: "به شمارهٔ ثبت‌شده دسترسی نداری؟" }).click();
  await expect(page.getByRole("heading", { name: "دسترسی به حساب دنا" })).toBeVisible();
  await expect(page.getByRole("link", { name: "ورود با شمارهٔ ثبت‌شده" })).toHaveAttribute("href", "/login");
  await expect(page.getByRole("link", { name: "راهنمای پشتیبانی" })).toHaveAttribute("href", "/support");
  await expect(page.locator('input[type="tel"], input[type="password"]')).toHaveCount(0);
});

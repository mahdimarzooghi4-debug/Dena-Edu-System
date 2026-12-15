import { expect, type Page } from "@playwright/test";

/** Called after a fixture has opened its authenticated application route, not a preview. */
export async function expectAuthenticatedRtlLayout(page: Page, roleRoute: string, wordmark: "both" | "mobile" | "text", widths = [320, 1440]) {
  const original = page.viewportSize();
  try {
    await expect(page).toHaveURL(new RegExp(`/` + roleRoute + `(?:/|\\?|$)`));
    await expect(page.locator("html")).toHaveAttribute("lang", "fa");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("main").first()).toBeVisible();
    await expect(page.locator("main").first()).toHaveCSS("direction", "rtl");
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${roleRoute} at ${width}px`)
        .toBeLessThanOrEqual(2);
      if (wordmark === "both" || wordmark === "mobile" && width < 1024) {
        const logo = page.locator('img[src="/figma/dena-catalog/header-logo.svg"]:visible').first();
        await expect(logo).toBeVisible();
        await expect.poll(() => logo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
      }
    }
  } finally {
    if (original) await page.setViewportSize(original);
  }
}

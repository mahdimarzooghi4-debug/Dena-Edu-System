import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1440]) {
  test(`Dena public and student app shells stay readable and branded at ${width}px`, async ({ browser, baseURL }) => {
    test.setTimeout(60_000);
    const context = await browser.newContext({ viewport: { width, height: 900 }, deviceScaleFactor: 3, baseURL });
    try {
      const page = await context.newPage();
      for (const route of ["/", "/courses", "/login", "/student-demo"]) {
        await page.goto(route);
        await expect(page.locator("html")).toHaveAttribute("lang", "fa");
        await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
        const logos = page.getByRole("img", { name: "دنا", exact: true });
        expect(await logos.count(), route).toBeGreaterThan(0);
        for (const logo of await logos.all()) {
          await expect(logo).toHaveAttribute("src", /^\/figma\/dena-catalog\/(?:header|footer)-logo\.svg$/);
          await logo.scrollIntoViewIfNeeded();
          await expect.poll(() => logo.evaluate((node: HTMLImageElement) => node.complete && node.naturalWidth > 0)).toBe(true);
        }
        await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute("href", "/student-app-icon.svg");
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), route).toBeLessThanOrEqual(2);
      }
      await page.goto("/");
      const navigation = page.getByRole("navigation", { name: "ناوبری اصلی" });
      await expect(navigation).toHaveCSS("direction", "rtl");
      const links = navigation.getByRole("link");
      await expect(links.first()).toHaveText("خانه");
      await expect(links.last()).toHaveText("درباره دنا");
      await links.first().focus();
      await page.keyboard.press("Tab");
      await expect(links.nth(1)).toBeFocused();
      await expect(links.nth(1)).toHaveText("دوره‌ها");
    } finally {
      await context.close();
    }
  });
}

import { expect, test } from "@playwright/test";

test("student mobile home follows the approved Dena V2 shell and home screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/student-demo");

  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { name: "سلام محمد 👋" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "معلم هوشمند" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ریاضی دهم" }).first()).toBeVisible();
  await expect(page.getByText("حالت نمایش اپ دانش‌آموز")).toHaveCount(0);
  const studentNav = page.locator('nav[aria-label="منوی پایین دانش‌آموز"]');
  await expect(studentNav).toBeVisible();
  await expect(studentNav.getByRole("link", { name: "خانه" })).toHaveAttribute("href", "/student-demo");
  await expect(studentNav.getByRole("link", { name: "دوره‌ها" })).toHaveAttribute("href", "/student-demo/courses");
  const navHrefs = await studentNav.locator("a").evaluateAll(links => links.map(link => (link as HTMLAnchorElement).getAttribute("href")));
  expect(navHrefs.every(href => href?.startsWith("/student-demo"))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("student courses and course detail use compact Figma cards", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/student-demo/courses");
  await expect(page.getByRole("heading", { name: "دوره‌های من" })).toBeVisible();
  await expect(page.getByText("دوره‌هایی که در آن‌ها ثبت‌نام کرده‌ای")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "فیلتر دوره‌ها" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "ریاضی دهم" })).toBeVisible();
  await expect(page.getByText("۷۵٪ پیشرفت").first()).toBeVisible();
  await expect(page.getByText("۴۵٪ پیشرفت").first()).toBeVisible();
  await expect(page.getByText("تابع و نمودار · جلسه ۸ از ۲۴")).toBeVisible();
  await expect(page.getByText("آخرین فعالیت: امروز", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("جلسه ۸ از ۲۴").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "ادامه یادگیری" }).first()).toBeVisible();

  await page.goto("/student-demo/courses/math-7");
  await expect(page.getByText("۲۹٪ پیشرفت")).toBeVisible();
  await expect(page.getByText("جلسه ۸ از ۲۴")).toBeVisible();
  await expect(page.getByText("استاد احمدی").first()).toBeVisible();
  await expect(page.getByText("سارا کریمی")).toBeVisible();
  await expect(page.getByText("مهدی رضایی")).toBeVisible();
  await expect(page.getByRole("heading", { name: "تیم آموزشی دوره" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "محتوای دوره" })).toBeVisible();
});

test("mobile recorded learning shows the player before the session list and supports notes tab", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/student-demo/courses/math-7/lessons/3");
  const player = page.getByRole("region", { name: "پخش ویدئوی آموزشی" });
  await expect(player).toBeVisible();
  const playerBox = await player.boundingBox();
  const sessionsHeading = page.getByRole("heading", { name: "محتوای این دوره" });
  const sessionsBox = await sessionsHeading.boundingBox();
  expect(playerBox).not.toBeNull();
  expect(sessionsBox).not.toBeNull();
  expect(playerBox!.y).toBeLessThan(sessionsBox!.y);

  await page.getByRole("link", { name: "یادداشت من" }).click();
  await expect(page.getByText("هنوز یادداشتی برای این جلسه ثبت نشده است.")).toBeVisible();
});

test("student assessments, growth and profile screens remain reachable on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [path, heading] of [
    ["/student-demo/assessments", "تمرین‌ها و آزمون‌ها"],
    ["/student-demo/growth", "مسیر رشد من"],
    ["/student-demo/profile", "پروفایل کاربری"],
    ["/student-demo/elite-club", "باشگاه نخبگان"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  }
  await page.goto("/student-demo/growth");
  await expect(page.getByText("۴۲").first()).toBeVisible();
  await expect(page.getByText("+۲۶").first()).toBeVisible();
  await expect(page.getByText("۶۸").first()).toBeVisible();
  await page.goto("/student-demo/profile");
  await expect(page.getByText("محمد علوی").first()).toBeVisible();
  await expect(page.getByText("۰۹۱۲••••••••").first()).toBeVisible();
});

test("consultation video page is an isolated interactive demo without live media or payments", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const mutations: string[] = [];
  const apiRequests: string[] = [];
  page.on("request", (request) => {
    if (request.method() !== "GET") mutations.push(request.url());
    if (new URL(request.url()).pathname.startsWith("/api/")) apiRequests.push(request.url());
  });
  await page.addInitScript(() => {
    const reject = () => {
      document.documentElement.dataset.demoMediaRequested = "true";
      return Promise.reject(new Error("demo must not request media"));
    };
    if (navigator.mediaDevices) {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", { configurable: true, value: reject });
      Object.defineProperty(navigator.mediaDevices, "getDisplayMedia", { configurable: true, value: reject });
    }
  });
  await page.goto("/student-demo/services");
  await page.getByRole("link", { name: "مشاهده نمایشی تماس تصویری" }).click();
  await expect(page).toHaveURL(/\/student-demo\/video-consultation$/);
  const demo = page.getByRole("region", { name: "پیش‌نمایش تماس تصویری" });
  await expect(demo.getByRole("heading", { name: "جلسه مشاوره تصویری" })).toBeVisible();
  await expect(demo.getByText("فقط نمایش · بدون تماس واقعی")).toBeVisible();
  await expect(demo.getByRole("status")).toHaveText("آماده پیش‌نمایش");
  await demo.getByRole("button", { name: "شروع پیش‌نمایش تصویری" }).click();
  await expect(demo.getByRole("status")).toHaveText("در حال نمایش جلسه");
  await demo.getByRole("button", { name: "خاموش کردن دوربین نمایشی" }).click();
  await expect(demo.getByText("دوربین نمایشی خاموش", { exact: true })).toBeVisible();
  await demo.getByRole("button", { name: "خاموش کردن میکروفن نمایشی" }).click();
  await expect(demo.getByText("میکروفن نمادین خاموش", { exact: false })).toBeVisible();
  await demo.getByRole("button", { name: "پایان جلسه نمایشی" }).click();
  await expect(demo.getByRole("alertdialog")).toBeVisible();
  await demo.getByRole("button", { name: "بازگشت به پیش‌نمایش" }).click();
  await expect(demo.getByRole("status")).toHaveText("در حال نمایش جلسه");
  await demo.getByRole("button", { name: "پایان جلسه نمایشی" }).click();
  await demo.getByRole("button", { name: "تأیید پایان نمایشی" }).click();
  await expect(demo.getByRole("status")).toHaveText("جلسه نمایشی پایان یافت");
  await demo.getByRole("checkbox", { name: "پیش‌نمایش فقط با صدا" }).check();
  await demo.getByRole("button", { name: "شروع پیش‌نمایش صوتی" }).click();
  await expect(demo.getByText("دوربین نمایشی خاموش", { exact: true })).toBeVisible();
  await expect(demo.locator("video, audio")).toHaveCount(0);
  expect(await page.locator("html").getAttribute("data-demo-media-requested")).toBeNull();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.reload();
  await expect(demo.getByRole("status")).toHaveText("آماده پیش‌نمایش");
  expect(mutations).toEqual([]);
  expect(apiRequests).toEqual([]);
});

test("public demo PWA manifest and worker remain isolated from real student routes", async ({ page, context }) => {
  // Seed the previous owned cache namespaces and a separate unrelated cache.
  await page.goto("/");
  await page.evaluate(async () => {
    for (const name of ["dena-student-shell-v1", "dena-public-demo-offline-v1", "dena-public-demo-offline-v0", "unrelated-test-cache"]) {
      const cache = await caches.open(name);
      await cache.put("/cache-regression-sentinel", new Response("synthetic stale response"));
    }
  });
  await page.goto("/student-demo/install");
  await expect(page.getByRole("heading", { name: "دنا را روی گوشی نصب کن" })).toBeVisible();
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/student-demo-preview.webmanifest");
  const manifestResponse = await page.request.get("/student-demo-preview.webmanifest");
  expect(manifestResponse.status()).toBe(200);
  expect(await manifestResponse.json()).toMatchObject({
    id: "/student-demo", start_url: "/student-demo", scope: "/student-demo",
    icons: [
      { src: "/app-icons/dena-student-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icons/dena-student-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  });
  for (const size of [192, 512]) {
    const dimensions = await page.evaluate(async (pixels) => {
      const icon = new Image();
      icon.src = "/app-icons/dena-student-" + pixels + ".png";
      await icon.decode();
      return [icon.naturalWidth, icon.naturalHeight];
    }, size);
    expect(dimensions).toEqual([size, size]);
  }
  const realManifest = await page.request.get("/manifest.webmanifest");
  expect(await realManifest.json()).toMatchObject({ id: "/student/", scope: "/student/" });
  await expect.poll(async () => page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? "")).toContain("/student-demo-sw.js");
  const registrations = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).map(r => r.scope));
  expect(registrations).toEqual([new URL("/student-demo", page.url()).href]);
  await page.goto("/student-demo/services");
  await expect(page.getByRole("heading", { name: "مرکز خدمات", level: 2, exact: true })).toBeVisible();
  const cacheNames = await page.evaluate(() => caches.keys());
  expect(cacheNames).toEqual(["unrelated-test-cache"]);
  await context.setOffline(true);
  try {
    const offline = await page.goto("/student-demo/install", { waitUntil: "domcontentloaded" });
    expect(offline?.status()).toBe(503);
    expect(offline?.headers()["cache-control"]).toBe("no-store");
    await expect(page.getByRole("heading", { name: "اینترنت در دسترس نیست" })).toBeVisible();
    expect(await page.evaluate(() => caches.keys())).toEqual(["unrelated-test-cache"]);
  } finally { await context.setOffline(false); }
  await page.goto("/");
  expect(await page.evaluate(() => navigator.serviceWorker.controller)).toBeNull();
});


test("student demo service center retains its student navigation at tablet widths", async ({ page }) => {
  for (const width of [768, 900, 1023]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/student-demo/services");
    await expect(page.getByRole("heading", { name: "مرکز خدمات", exact: true })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "منوی پایین دانش‌آموز" });
    await expect(nav).toBeVisible();
    await expect(nav.getByRole("link", { name: "خانه", exact: true })).toHaveAttribute("href", "/student-demo");
    await expect(nav.getByRole("link", { name: "دوره‌ها", exact: true })).toHaveAttribute("href", "/student-demo/courses");
    const clearance = await page.locator("main").evaluate(node => parseFloat(getComputedStyle(node).paddingBottom));
    const navHeight = await nav.evaluate(node => node.getBoundingClientRect().height);
    expect(clearance).toBeGreaterThanOrEqual(navHeight);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("navigation", { name: "منوی پایین دانش‌آموز" })).toBeHidden();
  const desktop = page.getByRole("navigation", { name: "منوی دانش‌آموز", exact: true });
  await expect(desktop).toBeVisible();
  await expect(desktop.getByRole("link", { name: "مرکز خدمات", exact: true })).toHaveAttribute("aria-current", "page");
});

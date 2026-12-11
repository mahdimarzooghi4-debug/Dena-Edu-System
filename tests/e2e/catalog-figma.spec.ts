import { expect, test } from "@playwright/test";

test("Figma 134:37 catalog shows six RTL course cards and exact sample information", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/courses");
  await expect(page.getByRole("heading", { level: 1, name: "دوره مناسب مسیر یادگیری‌ات را پیدا کن" })).toBeVisible();
  const cards = page.locator(".dena-catalog-card");
  await expect(cards).toHaveCount(6);
  await expect(page.locator(".dena-catalog-results__label")).toHaveText("نمونه نمایشی دوره‌ها");
  await expect(cards.nth(0)).toContainText("شیمی دهم (کیهان و ساختار)");
  await expect(cards.nth(1)).toContainText("فیزیک دهم (مکانیک)");
  await expect(cards.nth(2)).toContainText("ریاضی دهم تجربی و ریاضی");
  await expect(cards.nth(3)).toContainText("زیست‌شناسی دهم (پایه و مفاهیم)");
  await expect(cards.nth(4)).toContainText("۱,۹۰۰,۰۰۰ تومان");
  await expect(cards.nth(4)).toContainText("مؤسسه ناظر: آموزشگاه اندیشه");
  await expect(cards.nth(5)).toContainText("مؤسسه فرهنگ و ادب");
  await expect(cards.nth(3).locator(".course-card__price span")).toHaveCount(0);
  await expect(cards.nth(5).locator(".course-card__price span")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "قبل از انتخاب دوره، اطلاعاتش را شفاف ببین" })).toBeVisible();
  await expect(page.locator(".dena-catalog-trust__grid article")).toHaveCount(3);
  await expect(page.getByTestId("dena-header-signup")).toBeVisible();
  await expect(page.locator("header.dena-header .dena-header__app-icon")).toBeVisible();
  await expect(page.locator(".dena-footer__brand")).toContainText("دنا، بستر آموزش، یادگیری و رشد دانش‌آموزان نوآفرین ایران.");
});


test("catalog header contains visible login, signup and download button, like the homepage", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const homeHeader = await page.locator("header.dena-header").boundingBox();
  const homeActions = await page.locator("header.dena-header .dena-header__actions").boundingBox();
  expect(homeHeader).not.toBeNull();
  expect(homeActions).not.toBeNull();
  await page.goto("/courses");
  const header = page.locator("header.dena-header");
  const actions = header.locator(".dena-header__actions");
  const login = actions.locator('a[href="/login"]');
  const signup = page.getByTestId("dena-header-signup");
  const download = actions.locator('a.dena-header__app-icon');
  await expect(login).toBeVisible();
  await expect(signup).toBeVisible();
  await expect(signup).toHaveAttribute("href", "/signup");
  await expect(download).toBeVisible();
  await expect(download).toContainText("دانلود اپلیکیشن");
  await expect(download).toHaveAttribute("href", "/download/android");
  await expect(actions.locator("a").last()).toHaveAttribute("href", "/download/android");
  const headerBox = await header.boundingBox();
  const actionsBox = await actions.boundingBox();
  expect(headerBox).not.toBeNull();
  expect(actionsBox).not.toBeNull();
  expect(headerBox!.height).toBe(homeHeader!.height);
  expect(Math.abs(actionsBox!.x - homeActions!.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(actionsBox!.width - homeActions!.width)).toBeLessThanOrEqual(1);
});

test("catalog filtering and search affect demo cards without creating real orders", async ({ page }) => {
  await page.goto("/courses");
  const subject = page.getByRole("combobox", { name: "درس" });
  await expect(subject).toBeEnabled();
  await subject.selectOption("physics");
  await expect(page).toHaveURL(/subject=physics/);
  await expect(page.locator(".dena-catalog-card")).toHaveCount(1);
  await expect(page.locator(".dena-catalog-card")).toContainText("فیزیک دهم");
  const provider = page.getByRole("combobox", { name: "وضعیت ارائه‌دهنده" });
  await expect(provider).toBeEnabled();
  await expect(subject).toHaveValue("physics");
  await provider.selectOption("licensed");
  await expect(page).toHaveURL((url) => url.searchParams.get("subject") === "physics" && url.searchParams.get("provider") === "licensed");
  await expect(page.locator(".dena-catalog-empty")).toBeVisible();
  await page.getByRole("link", { name: "پاک‌کردن فیلترها" }).click();
  await expect(page.locator(".dena-catalog-card")).toHaveCount(6);
  await expect(page.getByRole("combobox", { name: "درس" })).toHaveValue("");
  await expect(page.getByRole("combobox", { name: "وضعیت ارائه‌دهنده" })).toHaveValue("");
  await page.getByRole("searchbox", { name: "نام درس، دوره یا ارائه‌دهنده" }).fill("مبین");
  await page.getByRole("button", { name: "جست‌وجو در دوره‌های نمایشی" }).click();
  await expect(page.locator(".dena-catalog-card")).toHaveCount(1);
  await expect(page.locator(".dena-catalog-card")).toContainText("عربی دهم");
});

test("catalog retains Figma geometry while adding requested illustrated course covers", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/courses");
  for (const [selector, expected] of [
    [".dena-catalog-intro", 368],
    [".dena-catalog-filter-section", 181],
    [".dena-catalog-results", 1262],
    [".dena-catalog-trust", 352],
  ] as const) {
    const box = await page.locator(selector).boundingBox();
    expect(box).not.toBeNull();
    console.log("Figma 134:37", selector, "actual", box!.height, "target", expected);
    expect(Math.abs(box!.height - expected), selector).toBeLessThanOrEqual(16);
  }
  const cardBox = await page.locator(".dena-catalog-card").first().boundingBox();
  expect(cardBox).not.toBeNull();
  expect(Math.abs(cardBox!.height - 559)).toBeLessThanOrEqual(3);
  expect(Math.abs(cardBox!.width - 405.33)).toBeLessThanOrEqual(3);
  const cover = page.locator(".dena-catalog-card__cover").first();
  await expect(cover).toHaveCSS("background-image", /dena-course-art\.svg/);
  // Computed CSS alone does not establish that the referenced sprite loads.
  const spriteSize = await page.evaluate(async () => {
    const image = new Image();
    image.src = "/course-covers/dena-course-art.svg";
    await image.decode();
    return { width: image.naturalWidth, height: image.naturalHeight };
  });
  expect(spriteSize.width).toBeGreaterThan(0);
  expect(spriteSize.height).toBeGreaterThan(0);
  const pseudo = await cover.evaluate((node) => getComputedStyle(node, "::before").display);
  expect(pseudo).toBe("none");
  for (const asset of ["search.svg", "chevron-down.svg"]) {
    const img = page.locator('img[src*="' + asset + '"]').first();
    await expect(img).toBeAttached();
    expect(await img.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  }
});

test("catalog fits mobile widths and leaves shared public footer right-aligned", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/courses");
  await expect(page.locator(".dena-catalog-card")).toHaveCount(6);
  await expect(page.getByTestId("dena-header-signup")).toBeVisible();
  await expect(page.locator("header.dena-header .dena-header__app-icon")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "محدوده قیمت" })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(2);
  const brand = page.locator(".dena-footer__brand");
  const logo = brand.locator(".dena-brand--footer");
  const [brandBox, logoBox] = await Promise.all([brand.boundingBox(), logo.boundingBox()]);
  expect(brandBox).not.toBeNull();
  expect(logoBox).not.toBeNull();
  expect(Math.abs(logoBox!.x + logoBox!.width - brandBox!.x - brandBox!.width)).toBeLessThanOrEqual(2);
});


test("catalog footer is the exact shared homepage footer on desktop", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const reference = page.locator("footer.dena-footer");
  const referenceText = await reference.innerText();
  const referenceBox = await reference.boundingBox();
  const referenceGrid = await reference.locator(".dena-footer__main").evaluate((node) => getComputedStyle(node).gridTemplateColumns);
  const referenceColumns = await reference.locator(".dena-footer__main > div").evaluateAll(
    (nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)),
  );
  expect(referenceBox).not.toBeNull();
  await page.goto("/courses");
  const footer = page.locator("footer.dena-footer");
  const box = await footer.boundingBox();
  expect(box).not.toBeNull();
  expect(box!.height).toBe(referenceBox!.height);
  expect(await footer.innerText()).toBe(referenceText);
  expect(await footer.locator(".dena-footer__main").evaluate((node) => getComputedStyle(node).gridTemplateColumns)).toBe(referenceGrid);
  expect(await footer.locator(".dena-footer__main > div").evaluateAll(
    (nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)),
  )).toEqual(referenceColumns);
  await expect(footer.locator(".dena-footer__brand")).toContainText("دنا، بستر آموزش، یادگیری و رشد دانش‌آموزان نوآفرین ایران.");
  await expect(footer.locator('a[href="mailto:info@denaes.ir"]')).toBeVisible();
  await expect(footer.locator('a[href="tel:+982166485374"]')).toBeVisible();
  const logo = footer.locator(".dena-brand--footer img");
  await expect(logo).toHaveAttribute("src", /dena-app-logo\.png/);
  expect(await logo.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  const icons = footer.locator(".dena-footer__contact img");
  await expect(icons).toHaveCount(3);
  for (const icon of await icons.all()) {
    expect(await icon.evaluate((node) => (node as HTMLImageElement).naturalWidth)).toBe(16);
  }
});

test("Figma 134:37 trust cards preserve their distinct 151px and 130px heights", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/courses");
  const cards = page.locator(".dena-catalog-trust__grid article");
  await expect(cards).toHaveCount(3);
  for (const [index, expected] of [151, 130, 130].entries()) {
    const rect = await cards.nth(index).boundingBox();
    expect(rect).not.toBeNull();
    expect(rect!.height).toBe(expected);
  }
});

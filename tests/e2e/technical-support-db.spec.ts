import { randomUUID } from "node:crypto";
import { expectAuthenticatedRtlLayout } from "./authenticated-rtl-layout";
import { eq, inArray } from "drizzle-orm";
import { serializeSignedCookie } from "better-call";
import { expect, request, test, type APIRequestContext } from "@playwright/test";
import { getDb } from "../../src/db";
import {
  memberships, session, technicalSupportAttachments, technicalSupportMessages,
  technicalSupportNotifications, technicalSupportTickets, user, verifiedEntities,
} from "../../src/db/schema";

test.describe.configure({ mode: "serial" });

test.describe("shared technical support tickets", () => {
  const db = getDb();
  const users = {
    requester: randomUUID(),
    other: randomUUID(),
    suspended: randomUUID(),
    operator: randomUUID(),
    adminWithoutSupport: randomUUID(),
    institute: randomUUID(),
  };
  const tokens = Object.fromEntries(
    Object.keys(users).map((name) => [name, randomUUID()]),
  ) as Record<keyof typeof users, string>;
  const origin = new URL(process.env.BETTER_AUTH_URL!).origin;
  let ticketId = "";
  const instituteId = randomUUID();

  async function client(as?: keyof typeof users): Promise<APIRequestContext> {
    const cookie = as ? await serializeSignedCookie(
      "better-auth.session_token", tokens[as], process.env.BETTER_AUTH_SECRET!,
    ) : "";
    return request.newContext({
      baseURL: "http://localhost:3000",
      extraHTTPHeaders: as ? { Cookie: cookie.split(";")[0] } : {},
    });
  }

  test.beforeAll(async () => {
    await db.insert(user).values(Object.entries(users).map(([name, id]) => ({
      id,
      name,
      email: `${id}@example.test`,
    })));
    await db.insert(verifiedEntities).values({ id: instituteId, role: "institute", name: "مؤسسه آزمون پشتیبانی", evidenceReference: "integration/support-institute", verifiedByUserId: users.operator });
    await db.insert(memberships).values([
      { userId: users.institute, role: "institute", instituteId },
      { userId: users.requester, role: "student" },
      { userId: users.other, role: "student" },
      { userId: users.suspended, role: "student", status: "suspended" },
      { userId: users.operator, role: "admin", canHandleTechnicalSupport: true },
      { userId: users.adminWithoutSupport, role: "admin" },
    ]);
    const expiresAt = new Date(Date.now() + 3_600_000);
    await db.insert(session).values(Object.entries(tokens).map(([name, token]) => ({
      userId: users[name as keyof typeof users], token, expiresAt,
    })));
  });

  test.afterAll(async () => {
    const tickets = await db.select({ id: technicalSupportTickets.id })
      .from(technicalSupportTickets)
      .where(inArray(technicalSupportTickets.requesterUserId, [users.requester, users.institute, users.operator]));
    const ids = tickets.map((ticket) => ticket.id);
    if (ids.length) {
      await db.delete(technicalSupportNotifications)
        .where(inArray(technicalSupportNotifications.ticketId, ids));
      await db.delete(technicalSupportAttachments)
        .where(inArray(technicalSupportAttachments.ticketId, ids));
      await db.delete(technicalSupportMessages)
        .where(inArray(technicalSupportMessages.ticketId, ids));
      await db.delete(technicalSupportTickets)
        .where(inArray(technicalSupportTickets.id, ids));
    }
    await db.delete(memberships).where(inArray(memberships.userId, Object.values(users)));
    await db.delete(session).where(inArray(session.userId, Object.values(users)));
    await db.delete(verifiedEntities).where(eq(verifiedEntities.id, instituteId));
    await db.delete(user).where(inArray(user.id, Object.values(users)));
  });

  test("only the owner and an explicitly enabled operator can read and reply", async () => {
    const anonymous = await client();
    const requester = await client("requester");
    const other = await client("other");
    const suspended = await client("suspended");
    const operator = await client("operator");
    const adminWithoutSupport = await client("adminWithoutSupport");
    try {
      expect((await anonymous.get("/api/support/tickets")).status()).toBe(401);
      expect((await suspended.get("/api/support/tickets")).status()).toBe(401);
      expect((await suspended.get("/api/support/notifications")).status()).toBe(401);

      const deniedOrigin = await requester.post("/api/support/tickets", {
        data: { subject: "مشکل ورود", body: "توضیح کوتاه" },
        headers: { Origin: "https://attacker.invalid" },
      });
      expect(deniedOrigin.status()).toBe(403);

      const created = await requester.post("/api/support/tickets", {
        data: { subject: "مشکل ورود", body: "پس از درخواست کد، صفحه جلو نمی‌رود." },
        headers: { Origin: origin },
      });
      expect(created.status()).toBe(201);
      const createdData = await created.json();
      ticketId = createdData.ticket.id;
      expect(createdData.ticket).not.toHaveProperty("requesterUserId");
      expect(createdData.ticket).not.toHaveProperty("assignedToUserId");
      expect(createdData.ticket.status).toBe("new");
      expect(createdData.ticket.priority).toBe("normal");
      expect(new Date(createdData.ticket.firstResponseDueAt).getTime()).toBeGreaterThan(Date.now());

      expect((await requester.get("/api/support/tickets")).status()).toBe(200);
      expect((await other.get(`/api/support/tickets/${ticketId}`)).status()).toBe(404);
      expect((await other.post(`/api/support/tickets/${ticketId}`, {
        data: { body: "پیام غیرمجاز" }, headers: { Origin: origin },
      })).status()).toBe(404);

      expect((await adminWithoutSupport.get("/api/admin/support/tickets")).status()).toBe(403);
      expect((await adminWithoutSupport.get(`/api/support/tickets/${ticketId}`)).status()).toBe(404);

      const inbox = await operator.get("/api/admin/support/tickets");
      expect(inbox.status()).toBe(200);
      const inboxTicket = (await inbox.json()).tickets.find((ticket: { id: string }) => ticket.id === ticketId);
      expect(inboxTicket).toMatchObject({
        assignedToUserId: users.operator,
        status: "new",
        priority: "normal",
      });
      const operatorNotifications = await operator.get("/api/support/notifications");
      expect((await operatorNotifications.json()).notifications).toEqual(expect.arrayContaining([
        expect.objectContaining({ ticketId, kind: "ticket_created", readAt: null }),
      ]));
      expect((await requester.patch(`/api/admin/support/tickets/${ticketId}`, {
        data: { status: "closed" }, headers: { Origin: origin },
      })).status()).toBe(404);

      const waiting = await operator.patch(`/api/admin/support/tickets/${ticketId}`, {
        data: { status: "waiting_requester", priority: "urgent" },
        headers: { Origin: origin },
      });
      expect(waiting.status()).toBe(200);
      const requesterView = await requester.get(`/api/support/tickets/${ticketId}`);
      expect((await requesterView.json()).ticket).toMatchObject({
        status: "waiting_requester", priority: "urgent",
      });
      expect((await requesterView.json()).ticket).not.toHaveProperty("assignedToUserId");
      const requesterNotifications = await requester.get("/api/support/notifications");
      const statusNotice = (await requesterNotifications.json()).notifications.find(
        (item: { ticketId: string; kind: string }) => item.ticketId === ticketId && item.kind === "ticket_updated",
      );
      expect(statusNotice).toBeTruthy();
      const noticePath = `/api/support/notifications/${statusNotice.id}`;
      const firstRead = await requester.patch(noticePath, {
        data: {}, headers: { Origin: origin },
      });
      expect(firstRead.status()).toBe(200);
      const firstReadBody = await firstRead.json();
      expect(firstReadBody).toMatchObject({ marked: true, readAt: expect.any(String) });
      const [storedRead] = await db.select({ readAt: technicalSupportNotifications.readAt })
        .from(technicalSupportNotifications).where(eq(technicalSupportNotifications.id, statusNotice.id));
      expect(storedRead.readAt?.toISOString()).toBe(firstReadBody.readAt);
      const retries = await Promise.all([0, 1].map(() => requester.patch(noticePath, {
        data: {}, headers: { Origin: origin },
      })));
      for (const retry of retries) {
        expect(retry.status()).toBe(200);
        expect(await retry.json()).toEqual(firstReadBody);
      }
      expect((await other.patch(noticePath, {
        data: {}, headers: { Origin: origin },
      })).status()).toBe(404);
      expect((await requester.patch(noticePath, {
        data: {}, headers: { Origin: "https://attacker.invalid" },
      })).status()).toBe(403);
      const [afterReplay] = await db.select({ readAt: technicalSupportNotifications.readAt })
        .from(technicalSupportNotifications).where(eq(technicalSupportNotifications.id, statusNotice.id));
      expect(afterReplay.readAt?.toISOString()).toBe(firstReadBody.readAt);

      const requesterReply = await requester.post(`/api/support/tickets/${ticketId}`, {
        data: { body: "اطلاعات تکمیلی را فرستادم." }, headers: { Origin: origin },
      });
      expect(requesterReply.status()).toBe(201);
      expect((await (await requester.get(`/api/support/tickets/${ticketId}`)).json()).ticket.status)
        .toBe("in_progress");
      expect((await (await operator.get("/api/support/notifications")).json()).notifications)
        .toEqual(expect.arrayContaining([
          expect.objectContaining({ ticketId, kind: "requester_replied" }),
        ]));

      const reply = await operator.post(`/api/support/tickets/${ticketId}`, {
        data: { body: "درخواست شما دریافت شد." }, headers: { Origin: origin },
      });
      expect(reply.status()).toBe(201);
      const thread = await requester.get(`/api/support/tickets/${ticketId}`);
      expect(thread.status()).toBe(200);
      expect((await thread.json()).ticket.messages.map((message: { fromSupport: boolean }) => message.fromSupport))
        .toEqual([false, false, true]);
      expect((await (await requester.get("/api/support/notifications")).json()).notifications)
        .toEqual(expect.arrayContaining([
          expect.objectContaining({ ticketId, kind: "support_replied" }),
        ]));
      expect((await operator.patch(`/api/admin/support/tickets/${ticketId}`, {
        data: { status: "closed" }, headers: { Origin: origin },
      })).status()).toBe(200);
      const reopened = await requester.post(`/api/support/tickets/${ticketId}`, {
        data: { body: "پس از بسته‌شدن، پیگیری دیگری دارم." },
        headers: { Origin: origin },
      });
      expect(reopened.status()).toBe(201);
      const reopenedTicket = await requester.get(`/api/support/tickets/${ticketId}`);
      expect((await reopenedTicket.json()).ticket).toMatchObject({ status: "in_progress", closedAt: null });

      const pageUpdatedAt = new Date(Date.now() + 3_600_000);
      const pageTicketIds = Array.from({ length: 101 }, () => randomUUID());
      await db.insert(technicalSupportTickets).values(pageTicketIds.map((id, index) => ({
        id,
        requesterUserId: users.requester,
        subject: `صفحه‌بندی ${index}`,
        assignedToUserId: users.operator,
        firstResponseDueAt: new Date("2026-10-30T12:00:00.000Z"),
        resolutionDueAt: new Date("2026-11-02T12:00:00.000Z"),
        updatedAt: pageUpdatedAt,
      })));

      const requesterPages: string[] = [];
      let requesterCursor: string | null = null;
      for (let pageNumber = 0; pageNumber < 4; pageNumber += 1) {
        if (pageNumber > 0 && !requesterCursor) break;
        const url: string = requesterCursor
          ? `/api/support/tickets?cursor=${encodeURIComponent(requesterCursor)}`
          : "/api/support/tickets";
        const response: Awaited<ReturnType<APIRequestContext["get"]>> =
          await requester.get(url);
        expect(response.status()).toBe(200);
        const page = await response.json() as {
          tickets: Array<{ id: string }>;
          nextCursor: string | null;
        };
        requesterPages.push(...page.tickets.map((ticket) => ticket.id));
        requesterCursor = page.nextCursor;
      }
      expect(requesterCursor).toBeNull();
      expect(new Set(requesterPages).size).toBe(102);
      expect(new Set(requesterPages)).toEqual(new Set([...pageTicketIds, ticketId]));
      expect((await requester.get("/api/support/tickets?cursor=invalid")).status()).toBe(400);

      const firstInboxPage = await operator.get("/api/admin/support/tickets");
      expect(firstInboxPage.status()).toBe(200);
      const firstInbox = await firstInboxPage.json();
      expect(firstInbox.tickets).toHaveLength(100);
      expect(firstInbox.nextCursor).toEqual(expect.any(String));
      const nextInboxPage = await operator.get(
        `/api/admin/support/tickets?cursor=${encodeURIComponent(firstInbox.nextCursor)}`,
      );
      expect(nextInboxPage.status()).toBe(200);
      const nextInbox = await nextInboxPage.json();
      const adminPagedIds = [
        ...firstInbox.tickets.map((ticket: { id: string }) => ticket.id),
        ...nextInbox.tickets.map((ticket: { id: string }) => ticket.id),
      ].filter((id) => pageTicketIds.includes(id));
      expect(new Set(adminPagedIds).size).toBe(101);
      expect((await operator.get("/api/admin/support/tickets?cursor=invalid")).status())
        .toBe(400);
    } finally {
      await Promise.all([
        anonymous.dispose(), requester.dispose(), other.dispose(),
        operator.dispose(), adminWithoutSupport.dispose(),
      ]);
    }
  });

  test("support operator replying to own ticket remains the requester", async () => {
    const operator = await client("operator");
    try {
      const created = await operator.post("/api/support/tickets", {
        data: { subject: "درخواست شخصی اپراتور", body: "مشکل فنی حساب خودم" },
        headers: { Origin: origin },
      });
      expect(created.status()).toBe(201);
      const id = (await created.json()).ticket.id;
      const path = "/api/support/tickets/" + id;
      expect((await operator.post(path, {
        data: { body: "توضیح تکمیلی درخواست خودم" }, headers: { Origin: origin },
      })).status()).toBe(201);
      const [stored] = await db.select().from(technicalSupportTickets)
        .where(eq(technicalSupportTickets.id, id));
      expect(stored).toMatchObject({ status: "new", firstRespondedAt: null });
      const response = await operator.get(path);
      expect(response.status()).toBe(200);
      expect((await response.json()).ticket.messages.map(
        (message: { fromSupport: boolean }) => message.fromSupport,
      )).toEqual([false, false]);
    } finally { await operator.dispose(); }
  });

  test("requester can see and mark older delivered support notifications", async ({ page }) => {
    const ids = Array.from({ length: 12 }, () => randomUUID());
    try {
      await db.insert(technicalSupportNotifications).values(ids.map((id, index) => ({
        id, ticketId, recipientUserId: users.requester, kind: "support_replied",
        createdAt: new Date(Date.now() + (12 - index) * 1000),
      })));
      const signed = await serializeSignedCookie(
        "better-auth.session_token", tokens.requester, process.env.BETTER_AUTH_SECRET!,
      );
      const cookie = signed.split(";")[0];
      await page.context().addCookies([{
        name: "better-auth.session_token", value: cookie.slice(cookie.indexOf("=") + 1),
        url: "http://localhost:3000",
      }]);
      await page.goto("http://localhost:3000/support");
      const notices = page.getByRole("list", { name: "فهرست اعلان‌های پشتیبانی" }).getByRole("listitem");
      await expect(notices).toHaveCount(10);
      await page.getByRole("button", { name: "نمایش اعلان‌های قدیمی‌تر" }).click();
      const lastFixture = notices.nth(11);
      await expect(lastFixture.getByRole("link")).toHaveAttribute("href", "/support/" + ticketId);
      const markPath = "/api/support/notifications/" + ids[11];
      const marked = page.waitForResponse((response) =>
        response.url().endsWith(markPath) && response.request().method() === "PATCH");
      await lastFixture.getByRole("button", { name: "خواندم" }).click();
      expect((await marked).ok()).toBe(true);
      await expect(lastFixture.getByRole("button", { name: "خواندم" })).toHaveCount(0);
      const [stored] = await db.select({ readAt: technicalSupportNotifications.readAt })
        .from(technicalSupportNotifications).where(eq(technicalSupportNotifications.id, ids[11]));
      expect(stored?.readAt).toBeInstanceOf(Date);
    } finally {
      await db.delete(technicalSupportNotifications).where(inArray(technicalSupportNotifications.id, ids));
    }
  });

  test("institute support uses own tickets and persisted notification read state", async ({ page }) => {
    const institute = await client("institute");
    const operator = await client("operator");
    const other = await client("other");
    try {
      const signed = await serializeSignedCookie("better-auth.session_token", tokens.institute, process.env.BETTER_AUTH_SECRET!);
      const pair = signed.split(";")[0];
      const separator = pair.indexOf("=");
      await page.context().addCookies([{ name: pair.slice(0, separator), value: pair.slice(separator + 1), url: "http://localhost:3000", httpOnly: true, sameSite: "Lax" }]);
      const subject = "پیگیری اختصاصی مؤسسه " + randomUUID().slice(0, 8);
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("http://localhost:3000/institute/support");
      await page.getByText("بخش‌های پنل مؤسسه", { exact: false }).click();
      const mobileNav = page.getByRole("navigation", { name: "منوی موبایل مؤسسه" });
      await expect(mobileNav.getByRole("link", { name: "پشتیبانی آنلاین" })).toHaveAttribute("aria-current", "page");
      await expect(mobileNav.getByRole("link", { name: "اعلان‌ها" })).toHaveAttribute("href", "/institute/notifications");
      await page.goto("http://localhost:3000/institute/support?new=1");
      await page.getByLabel("موضوع").fill(subject);
      await page.getByLabel("شرح درخواست").fill("توضیح مشکل فنی مؤسسه");
      await page.getByRole("button", { name: "ثبت درخواست" }).click();
      await expect(page.getByRole("heading", { name: subject })).toBeVisible();
      const id = page.url().split("/").at(-1)!;
      await expect(page.getByRole("link", { name: "بازگشت به پشتیبانی", exact: true })).toHaveAttribute("href", "/institute/support");
      await page.getByText("بخش‌های پنل مؤسسه", { exact: false }).click();
      await expect(page.getByRole("navigation", { name: "منوی موبایل مؤسسه" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "رسیدگی به تیکت" })).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
      const reply = await operator.post("/api/support/tickets/" + id, { data: { body: "پاسخ پشتیبانی مؤسسه" }, headers: { Origin: origin } });
      expect(reply.status()).toBe(201);
      const own = await institute.get("/institute/support?" + new URLSearchParams({ query: subject }));
      expect(own.status()).toBe(200);
      expect(await own.text()).toContain(subject);
      expect(await (await institute.get("/institute/support?status=closed")).text()).not.toContain(subject);
      expect((await other.get("/institute/support")).status()).toBe(404);
      expect((await other.get("/institute/notifications")).status()).toBe(404);
      expect((await other.get("/support/" + id)).status()).toBe(404);
      await page.goto("http://localhost:3000/institute/notifications?tab=unread");
      await expect(page.getByRole("navigation", { name: "فیلتر اعلان‌ها" }).getByRole("link", { name: /خوانده‌نشده/ })).toHaveAttribute("aria-current", "page");
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
      await expect(page.getByRole("link", { name: subject })).toBeVisible();
      const notice = (await (await institute.get("/api/support/notifications")).json()).notifications.find((item: { ticketId: string }) => item.ticketId === id);
      expect(notice).toBeTruthy();
      expect((await other.patch("/api/support/notifications/" + notice.id, { data: {}, headers: { Origin: origin } })).status()).toBe(404);
      await page.getByRole("button", { name: "علامت‌گذاری اعلان‌های نمایش‌داده‌شده به‌عنوان خوانده‌شده" }).click();
      await expect(page.getByRole("link", { name: subject })).toHaveCount(0);
      expect((await (await institute.get("/api/support/notifications")).json()).notifications).toEqual(expect.arrayContaining([expect.objectContaining({ id: notice.id, readAt: expect.any(String) })]));
      await page.goto("http://localhost:3000/institute/notifications");
      await page.getByRole("link", { name: subject }).click();
      await expect(page.getByText("پاسخ پشتیبانی مؤسسه")).toBeVisible();
    } finally {
      await institute.dispose(); await operator.dispose(); await other.dispose();
    }
  });

  test("requester and support operator complete a ticket lifecycle in the browser", async ({ page }) => {
    async function signInAs(name: "requester" | "operator" | "adminWithoutSupport") {
      const signed = await serializeSignedCookie(
        "better-auth.session_token", tokens[name], process.env.BETTER_AUTH_SECRET!,
      );
      const cookiePair = signed.split(";")[0];
      const separator = cookiePair.indexOf("=");
      await page.context().clearCookies();
      await page.context().addCookies([{
        name: cookiePair.slice(0, separator),
        value: cookiePair.slice(separator + 1),
        url: "http://localhost:3000",
        httpOnly: true,
        sameSite: "Lax",
      }]);
    }

    await signInAs("requester");
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("http://localhost:3000/support");
    await expect(page.getByRole("navigation", { name: "منوی پایین دانش‌آموز" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    const subject = `رابط پشتیبانی ${randomUUID().slice(0, 8)}`;
    const initialMessage = "در رابط کاربری برای ورود به حساب با مشکل روبه‌رو شدم.";
    await page.getByLabel("موضوع").fill(subject);
    await page.getByLabel("شرح درخواست").fill(initialMessage);
    await page.getByRole("button", { name: "ثبت درخواست" }).click();
    await expect(page).toHaveURL(/\/support\/[0-9a-f-]+$/);
    await expect(page.getByRole("heading", { name: subject })).toBeVisible();
    await expect(page.getByText(initialMessage)).toBeVisible();
    await expect(page.getByRole("link", { name: "بازگشت به پشتیبانی", exact: true })).toHaveAttribute("href", "/support");
    await expect(page.getByRole("navigation", { name: "منوی پایین دانش‌آموز" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);
    await page.setViewportSize({ width: 1280, height: 900 });

    const ticketUrl = page.url();
    const inboxRow = page.locator(`a[href^="${new URL(ticketUrl).pathname}?inboxStatus="]`);
    await signInAs("operator");
    await page.goto("http://localhost:3000/admin/support");
    await expectAuthenticatedRtlLayout(page, "admin/support", "both", [320, 390, 1440]);
    await page.locator('form[action="/admin/support"] select[name="status"]').selectOption("new");
    await page.locator('form[action="/admin/support"] select[name="priority"]').selectOption("normal");
    await page.getByLabel("فقط تیکت‌های من").check();
    await page.getByRole("button", { name: "اعمال فیلتر" }).click();
    await expect(page).toHaveURL(/\/admin\/support\?status=new&priority=normal&assigned=me$/);
    await expect(inboxRow).toHaveCount(0);
    await page.getByRole("link", { name: "درخواست‌های قدیمی‌تر", exact: true }).click();
    await expect(page).toHaveURL(/[?&]cursor=/);
    const inboxPage = new URL(page.url());
    expect(inboxPage.searchParams.get("cursor")).toBeTruthy();
    expect(inboxPage.searchParams.get("priority")).toBe("normal");
    await inboxRow.click();
    await expect(page.getByRole("heading", { name: "رسیدگی به تیکت" })).toBeVisible();
    await expectAuthenticatedRtlLayout(page, "support", "both", [320, 390, 1440]);
    await expect(page.getByRole("navigation", { name: "منوی ادمین", exact: true })
      .getByRole("link", { name: "پشتیبانی فنی", exact: true })).toHaveAttribute("aria-current", "page");
    const back = page.getByRole("link", { name: "بازگشت به صندوق ادمین", exact: true });
    await expect(back).toHaveAttribute("href", inboxPage.pathname + inboxPage.search);
    await page.getByLabel("وضعیت").selectOption("waiting_requester");
    await page.getByLabel("اولویت").selectOption("high");
    await page.getByRole("button", { name: "ذخیرهٔ وضعیت و اولویت" }).click();
    await expect(page.getByRole("status")).toHaveText("وضعیت و اولویت ذخیره شد.");
    await expect(back).toHaveAttribute("href", inboxPage.pathname + inboxPage.search);
    const operatorReply = "درخواست شما بررسی شد؛ لطفاً دوباره تلاش کنید.";
    await page.getByRole("textbox", { name: "پاسخ" }).fill(operatorReply);
    await page.getByRole("button", { name: "ارسال پیام" }).click();
    await expect(page.getByText(operatorReply)).toBeVisible();

    await back.click();
    await expect(page).toHaveURL(inboxPage.href);
    await expect(page.locator('form[action="/admin/support"] select[name="status"]')).toHaveValue("new");
    await expect(page.locator('form[action="/admin/support"] select[name="priority"]')).toHaveValue("normal");
    await expect(page.getByLabel("فقط تیکت‌های من")).toBeChecked();
    const junk = "?inboxStatus=new&inboxStatus=closed&inboxPriority=https%3A%2F%2Fexample.test&inboxAssigned=other&inboxCursor=invalid";
    await page.goto(ticketUrl + junk);
    await expect(back).toHaveAttribute("href", "/admin/support");

    await signInAs("adminWithoutSupport");
    const denied = await page.goto(ticketUrl + "?inboxStatus=new");
    expect(denied?.status()).toBe(404);
    await expect(page.getByText(operatorReply)).toHaveCount(0);

    await signInAs("requester");
    await page.goto(ticketUrl + "?inboxStatus=new");
    await expect(page.getByRole("heading", { name: subject })).toBeVisible();
    await expect(page.getByRole("link", { name: "بازگشت به پشتیبانی", exact: true })).toHaveAttribute("href", "/support");
    await expect(page.getByText(operatorReply)).toBeVisible();
    await expect(page.getByText(/وضعیت: در حال رسیدگی/)).toBeVisible();
  });
  test("authorized users can page older persisted support messages without crossing tickets", async ({ page }) => {
    const owner = await client("requester");
    const outsider = await client("other");
    const operator = await client("operator");
    try {
      const initial = "نخستین پیام محفوظ در پرونده پشتیبانی";
      const requestTicket = (subject: string, body: string) => owner.post("/api/support/tickets", {
        data: { subject, body }, headers: { Origin: origin },
      });
      const created = await requestTicket("تاریخچهٔ طولانی پشتیبانی", initial);
      expect(created.status()).toBe(201);
      const id: string = (await created.json()).ticket.id;
      const second = await requestTicket("تیکت دیگر برای آزمون", "پیام مستقل در پرونده دیگر.");
      expect(second.status()).toBe(201);
      const secondId: string = (await second.json()).ticket.id;
      const [foreign] = await db.select({ id: technicalSupportMessages.id })
        .from(technicalSupportMessages).where(eq(technicalSupportMessages.ticketId, secondId));
      // All 103 replies share a timestamp; the UUID tie-breaker must split
      // the pages without skipping or duplicating any persisted message.
      const createdAt = new Date(Date.now() + 60_000);
      await db.insert(technicalSupportMessages).values(Array.from({ length: 103 }, (_, i) => ({
        ticketId: id, authorUserId: i % 2 ? users.operator : users.requester, body: `پیام آزمون ${i + 1}`, createdAt,
      })));
      const path = `/api/support/tickets/${id}`;
      const firstResponse = await owner.get(path);
      expect(firstResponse.status()).toBe(200);
      expect(firstResponse.headers()["cache-control"]).toContain("no-store");
      const first = (await firstResponse.json()).ticket;
      expect(first.messages).toHaveLength(100);
      expect(first.olderMessageCursor).toBe(first.messages[0].id);
      expect(first.messages).not.toContainEqual(expect.objectContaining({ body: initial }));
      const archive = path + "?before=" + first.olderMessageCursor;
      expect((await outsider.get(archive)).status()).toBe(404);
      expect((await owner.get(path + "?before=" + foreign.id)).status()).toBe(404);
      expect((await owner.get(path + "?before=invalid")).status()).toBe(404);
      const olderResponse = await operator.get(archive);
      expect(olderResponse.status()).toBe(200);
      const older = (await olderResponse.json()).ticket;
      expect(older.messages).toHaveLength(4);
      expect(older.olderMessageCursor).toBeNull();
      expect(older.messages[0].body).toBe(initial);
      for (const message of [...first.messages, ...older.messages]) expect(message).not.toHaveProperty("authorUserId");
      expect(new Set([...first.messages, ...older.messages].map(({ id: messageId }) => messageId)).size).toBe(104);
      const signed = await serializeSignedCookie(
        "better-auth.session_token", tokens.requester, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token", value: signed.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto("http://localhost:3000/support/" + id);
      await expect(page.getByText(initial, { exact: true })).toHaveCount(0);
      await page.getByRole("link", { name: "مشاهدهٔ پیام‌های قدیمی‌تر" }).click();
      await expect(page.getByText(initial, { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: "ارسال پیام" })).toHaveCount(0);
      await page.getByRole("link", { name: "بازگشت به آخرین پیام‌ها" }).click();
      await expect(page.getByRole("button", { name: "ارسال پیام" })).toBeVisible();

      const supportSigned = await serializeSignedCookie(
        "better-auth.session_token", tokens.operator, process.env.BETTER_AUTH_SECRET!,
      );
      await page.context().addCookies([{
        name: "better-auth.session_token", value: supportSigned.split(";")[0].split("=").slice(1).join("="),
        domain: "localhost", path: "/", httpOnly: true, secure: false, sameSite: "Lax",
      }]);
      await page.goto("http://localhost:3000/support/" + id + "?inboxStatus=new&inboxPriority=normal");
      await page.getByRole("link", { name: "مشاهدهٔ پیام‌های قدیمی‌تر" }).click();
      await expect(page.getByText(initial, { exact: true })).toBeVisible();
      await expect(page.getByRole("link", { name: "بازگشت به صندوق ادمین", exact: true }))
        .toHaveAttribute("href", "/admin/support?status=new&priority=normal");
      await page.getByRole("link", { name: "بازگشت به آخرین پیام‌ها" }).click();
      await expect(page).toHaveURL("http://localhost:3000/support/" + id + "?inboxStatus=new&inboxPriority=normal");
    } finally { await Promise.all([owner.dispose(), outsider.dispose(), operator.dispose()]); }
  });

});

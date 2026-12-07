import { randomInt } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, request, test } from "@playwright/test";
import { getDb } from "../../src/db";
import { auditLogs, memberships, user } from "../../src/db/schema";

const baseURL = "http://127.0.0.1:3000";
const testSms = "http://127.0.0.1:4317";
const token = process.env.DENA_SMS_GATEWAY_TOKEN;
const phone = `+989${String(randomInt(1_000_000_000)).padStart(9, "0")}`;
const replacementPhone = `+989${String(randomInt(1_000_000_000)).padStart(9, "0")}`;

test.describe("verified mobile onboarding (disposable DB + SMS mock)", () => {
  test("requires a delivered OTP, never lets applicant choose a privileged role", async () => {
    if (process.env.DENA_DB_INTEGRATION !== "1" || !token) {
      throw new Error("DB + mock SMS required");
    }
    const browser = await request.newContext({ baseURL });
    try {
      const send = await browser.post("/api/auth/phone-number/send-otp", {
        data: { phoneNumber: phone },
      });
      expect(send.status()).toBe(200);

      const codeResponse = await fetch(
        `${testSms}/__test__/code?phone=${encodeURIComponent(phone)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(codeResponse.status).toBe(200);
      const { code } = await codeResponse.json() as { code: string };
      expect(code).toMatch(/^\d{6}$/);

      const immediateResend = await browser.post("/api/auth/phone-number/send-otp", {
        data: { phoneNumber: phone },
      });
      expect(immediateResend.status()).toBe(429);
      // A rejected resend must not invalidate the already delivered OTP.

      const invalid = await browser.post("/api/auth/phone-number/verify", {
        data: { phoneNumber: phone, code: "not-an-otp" },
      });
      expect(invalid.status()).not.toBe(200);

      const verified = await browser.post("/api/auth/phone-number/verify", {
        data: { phoneNumber: phone, code },
      });
      expect(verified.status()).toBe(200);

      // Authenticating a phone number grants no admin/institute/provider scope.
      expect((await browser.get("/api/access/me")).status()).toBe(401);
      const forged = await browser.post("/api/access/onboard", {
        data: { role: "admin" }, headers: { Origin: "http://localhost:3000" },
      });
      expect(forged.status()).toBe(400);

      const csrf = await browser.post("/api/access/onboard", {
        data: {}, headers: { Origin: "https://attacker.invalid" },
      });
      expect(csrf.status()).toBe(403);

      const onboard = await browser.post("/api/access/onboard", {
        data: {}, headers: { Origin: "http://localhost:3000" },
      });
      expect(onboard.status()).toBe(200);
      expect(await onboard.json()).toEqual({ role: "student", onboarded: true });

      const identity = await browser.get("/api/access/me");
      expect(identity.status()).toBe(200);
      const data = await identity.json();
      expect(data.memberships).toEqual([{ role: "student" }]);

      // Retrying onboarding is idempotent and never creates a second role.
      expect((await browser.post("/api/access/onboard", {
        data: {}, headers: { Origin: "http://localhost:3000" },
      })).status()).toBe(200);
      const records = await getDb().select().from(memberships)
        .where(eq(memberships.userId, data.userId));
      expect(records).toHaveLength(1);

      const profilePage = await browser.get("/student/profile");
      expect(profilePage.status()).toBe(200);
      expect(await profilePage.text()).toContain("/student/profile/phone-change");
      const changePage = await browser.get("/student/profile/phone-change");
      expect(changePage.status()).toBe(200);
      expect(await changePage.text()).toContain("ارسال کد تأیید");
      const privacyPage = await browser.get("/student/privacy");
      expect(privacyPage.status()).toBe(200);
      const privacyHtml = await privacyPage.text();
      expect(privacyHtml).toContain("شماره همراه (پوشیده)");
      // The privacy view masks the number; a temporary phone-derived account
      // display name may itself contain it, so do not assert global HTML absence.
      expect(privacyHtml).toContain(phone.replace(/\D/g, "").slice(0, 3) + "••••" + phone.slice(-3));
      const changePath = "/api/student/profile/phone-change/request";
      expect((await browser.post(changePath, { data: { phoneNumber: replacementPhone },
        headers: { Origin: "https://attacker.invalid" } })).status()).toBe(403);
      expect((await browser.post(changePath, { data: { phoneNumber: phone },
        headers: { Origin: "http://localhost:3000" } })).status()).toBe(409);
      const requested = await browser.post(changePath, {
        data: { phoneNumber: replacementPhone }, headers: { Origin: "http://localhost:3000" },
      });
      expect(requested.status()).toBe(200);

      const newPhoneCodeResponse = await fetch(
        `${testSms}/__test__/code?phone=${encodeURIComponent(replacementPhone)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      expect(newPhoneCodeResponse.status).toBe(200);
      const { code: newPhoneCode } = await newPhoneCodeResponse.json() as { code: string };
      const wrongCode = newPhoneCode === "000000" ? "000001" : "000000";
      expect((await browser.post("/api/student/profile/phone-change/verify", {
        data: { code: wrongCode }, headers: { Origin: "http://localhost:3000" },
      })).status()).toBe(400);
      expect((await browser.post("/api/student/profile/phone-change/verify", {
        data: { code: newPhoneCode }, headers: { Origin: "http://localhost:3000" },
      })).status()).toBe(200);
      const [changedUser] = await getDb().select().from(user).where(eq(user.id, data.userId));
      expect(changedUser).toMatchObject({ phoneNumber: replacementPhone, phoneNumberVerified: true });

      await getDb().update(memberships).set({ status: "revoked" })
        .where(eq(memberships.userId, data.userId));
      expect((await browser.post("/api/access/onboard", {
        data: {}, headers: { Origin: "http://localhost:3000" },
      })).status()).toBe(403);
      expect((await browser.get("/api/access/me")).status()).toBe(401);
      await getDb().delete(auditLogs).where(eq(auditLogs.actorId, data.userId));
      await getDb().delete(user).where(eq(user.id, data.userId));
    } finally {
      await browser.dispose();
    }
  });
});

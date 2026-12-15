import { describe, expect, it } from "vitest";
import { safePostAuthDestination, studentExamReauthenticationUrl } from "./auth-continuation";

const exam = "11111111-1111-4111-8111-111111111111";
const attempt = "22222222-2222-4222-8222-222222222222";
const path = `/student/exams/${exam}/attempt/${attempt}`;

describe("post-OTP continuation", () => {
  it("only keeps the existing role-application destination and canonical exam attempts", () => {
    expect(safePostAuthDestination("/account/role-applications")).toBe("/account/role-applications");
    expect(safePostAuthDestination(path)).toBe(path);
    expect(studentExamReauthenticationUrl(exam, attempt)).toBe("/login?next=" + encodeURIComponent(path));
  });
  it("falls back on unknown routes, suffixes and malformed identifiers", () => {
    for (const value of [null, "/student", path + "/result", path + "?tab=1", path + "#answer", path + "\n",
      "/student/exams/not-an-id/attempt/" + attempt, "https://example.test" + path]) {
      expect(safePostAuthDestination(value)).toBe("/account");
    }
    expect(studentExamReauthenticationUrl("not-an-id", attempt)).toBe("/login");
  });
});

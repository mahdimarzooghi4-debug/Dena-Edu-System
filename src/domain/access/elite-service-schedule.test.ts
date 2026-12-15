import { expect, test } from "vitest";
import { parseEliteTehranTime } from "./elite-service-schedule";

test("proposed scheduling accepts a real Tehran-local minute with exact UTC conversion", () => {
  expect(parseEliteTehranTime("2030-02-28T15:05")?.toISOString()).toBe("2030-02-28T11:35:00.000Z");
  expect(parseEliteTehranTime("2030-02-28T00:05")?.toISOString()).toBe("2030-02-27T20:35:00.000Z");
});

test("normalization, malformed clocks and explicit overriding timezones fail closed", () => {
  for (const invalid of ["2030-02-30T15:05", "2030-01-31T24:00", "2030-02-28T15:60", "2030-02-28T15:05Z",
    "2030-02-28 15:05", "2030-02-28T15:05:00", "0000-02-28T15:05"]) expect(parseEliteTehranTime(invalid)).toBeNull();
});

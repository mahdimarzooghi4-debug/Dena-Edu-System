import { describe, expect, it } from "vitest";
import { tehranWeekStart } from "./progress-overview";

describe("Tehran activity week", () => {
  it("starts at Saturday midnight in Tehran rather than UTC", () => {
    expect(tehranWeekStart(new Date("2026-12-04T20:29:59.999Z")).toISOString())
      .toBe("2026-11-27T20:30:00.000Z");
    expect(tehranWeekStart(new Date("2026-12-04T20:30:00.000Z")).toISOString())
      .toBe("2026-12-04T20:30:00.000Z");
  });
});

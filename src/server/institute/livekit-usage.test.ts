import { describe, expect, it } from "vitest";
import { calculateConnectedOverlapSeconds, calculatePresenceSummary, shouldCloseLiveKitRoom, shouldCloseLiveKitQuotaSweep, processLiveKitQuotaPage, type PresenceEvent } from "./livekit-usage";

const instant = (seconds: number) => new Date(seconds * 1000);
const event = (
  id: string, at: number, participantRole: PresenceEvent["participantRole"],
  participantUserId: string | null, kind: PresenceEvent["kind"],
): PresenceEvent => ({ id, occurredAt: instant(at), participantRole, participantUserId, kind });

describe("LiveKit billable overlap seconds", () => {
  it("counts each second once while student and at least one institute member overlap", () => {
    const events = [
      event("e0000001", 0, "student", "student-id", "joined"),
      event("e0000002", 10, "institute", "advisor-a", "joined"),
      event("e0000003", 20, "student", "student-id", "left"),
      event("e0000004", 25, "student", "student-id", "joined"),
      event("e0000005", 25, "institute", "advisor-b", "joined"),
      event("e0000006", 30, "institute", "advisor-a", "left"),
      event("e0000007", 40, "student", "student-id", "left"),
      event("e0000008", 50, "system", null, "room_finished"),
    ];
    expect(calculateConnectedOverlapSeconds(events.reverse())).toBe(25);
  });

  it("stops at room_finished and does not count a one-sided connection", () => {
    expect(calculateConnectedOverlapSeconds([
      event("e0000011", 0, "student", "student-id", "joined"),
      event("e0000012", 10, "institute", "advisor", "joined"),
      event("e0000013", 35, "system", null, "room_finished"),
      event("e0000014", 70, "student", "student-id", "left"),
    ])).toBe(25);
    expect(calculateConnectedOverlapSeconds([
      event("e0000021", 0, "student", "student-id", "joined"),
      event("e0000022", 90, "system", null, "room_finished"),
    ])).toBe(0);
  });

  it("reports a live overlap so the quota worker can calculate its exact deadline", () => {
    const summary = calculatePresenceSummary([
      event("e0000031", 100, "student", "student-id", "joined"),
      event("e0000032", 107, "institute", "advisor", "joined"),
    ]);
    expect(summary).toEqual({
      connectedSeconds: 0, activeOverlap: true, lastEventAt: instant(107),
    });
  });
});

describe("LiveKit room shutdown decisions", () => {
  it("closes started rooms when quota is exhausted, including zero balance", () => {
    expect(shouldCloseLiveKitRoom("started", "joined", 0, 0)).toBe(true);
    expect(shouldCloseLiveKitRoom("started", "left", 60, 60)).toBe(true);
    expect(shouldCloseLiveKitRoom("started", "joined", 60, 59)).toBe(false);
  });

  it("requests closure on ended-call joins without closing on room_finished", () => {
    expect(shouldCloseLiveKitRoom("ended", "joined", 100, 0)).toBe(true);
    expect(shouldCloseLiveKitRoom("ended", "left", 100, 0)).toBe(false);
    expect(shouldCloseLiveKitRoom("ended", "room_finished", 0, 100)).toBe(false);
  });
});


describe("quota sweep without complete presence", () => {
  const base = { serviceEligible: true, remainingSeconds: 30, connectedSeconds: 0,
    activeOverlap: false, lastEventAt: null, now: 50_000 };
  it("closes invalid service or exhausted quota even without a join webhook", () => {
    expect(shouldCloseLiveKitQuotaSweep({ ...base, serviceEligible: false })).toBe(true);
    expect(shouldCloseLiveKitQuotaSweep({ ...base, remainingSeconds: 0 })).toBe(true);
    expect(shouldCloseLiveKitQuotaSweep({ ...base, connectedSeconds: 30 })).toBe(true);
    expect(shouldCloseLiveKitQuotaSweep(base)).toBe(false);
  });
  it("does not invent elapsed overlap when evidence is absent", () => {
    expect(shouldCloseLiveKitQuotaSweep({ ...base, activeOverlap: true })).toBe(false);
    expect(shouldCloseLiveKitQuotaSweep({ ...base, activeOverlap: true, lastEventAt: instant(20) })).toBe(true);
    expect(shouldCloseLiveKitQuotaSweep({ ...base, activeOverlap: true, lastEventAt: instant(21) })).toBe(false);
  });
});


describe("bounded quota sweep traversal", () => {
  it("continues after one room failure and returns the last scanned cursor", async () => {
    const visited: string[] = [];
    const result = await processLiveKitQuotaPage(
      [{ id: "a" }, { id: "b" }, { id: "c" }], 2, async row => {
        visited.push(row.id);
        if (row.id === "a") throw new Error("room service failure");
        return true;
      },
    );
    expect(visited).toEqual(["a", "b"]);
    expect(result).toEqual({ closedRooms: 1, failedRooms: 1, scannedRooms: 2, nextAfter: "b" });
  });
  it("wraps on the last page and does not count an absent room as closed", async () => {
    expect(await processLiveKitQuotaPage([{ id: "c" }], 2, async () => false))
      .toEqual({ closedRooms: 0, failedRooms: 0, scannedRooms: 1, nextAfter: null });
    expect(await processLiveKitQuotaPage([], 2, async () => true))
      .toEqual({ closedRooms: 0, failedRooms: 0, scannedRooms: 0, nextAfter: null });
  });
});

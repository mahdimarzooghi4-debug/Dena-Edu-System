import { describe, expect, it } from "vitest";
import { compareCallUsage } from "./service-call-reconciliation";
import type { PresenceEvent } from "../institute/livekit-usage";

const e = (id: string, at: number, kind: PresenceEvent["kind"], role: PresenceEvent["participantRole"], identity: string | null): PresenceEvent =>
  ({ id, occurredAt: new Date(at * 1000), kind, participantRole: role, participantUserId: identity });
const base = { status: "ended" as const, orderId: "order", connectedSeconds: 0, events: [] as PresenceEvent[], evidenceTruncated: false, consumes: [] as { serviceOrderId: string; seconds: number }[] };

describe("read-only call usage reconciliation", () => {
  it("distinguishes missing evidence from measured zero", () => {
    expect(compareCallUsage(base)).toMatchObject({ reconstructedSeconds: null, ledgerSeconds: null, issues: ["missing_terminal"] });
    expect(compareCallUsage({ ...base, events: [e("finish", 10, "room_finished", "system", null)] })).toMatchObject({
      reconstructedSeconds: 0, ledgerSeconds: null, issues: [],
    });
  });
  it("does not reconstruct truncated, multiply finished or ambiguous evidence", () => {
    const finish = e("finish", 10, "room_finished", "system", null);
    expect(compareCallUsage({ ...base, events: [finish], evidenceTruncated: true })).toMatchObject({
      reconstructedSeconds: null, terminalCount: null, issues: ["evidence_limit"],
    });
    expect(compareCallUsage({ ...base, events: [finish, e("finish2", 20, "room_finished", "system", null)] })).toMatchObject({
      reconstructedSeconds: null, issues: ["multiple_terminals"],
    });
    expect(compareCallUsage({ ...base, events: [finish, e("join", 1, "joined", "student", "s"), e("leave", 1, "left", "student", "s")] })).toMatchObject({
      reconstructedSeconds: null, issues: ["ambiguous_second"],
    });
  });
  it("flags ledger scope, multiplicity and inconsistent projection without assuming a correction", () => {
    expect(compareCallUsage({ ...base, consumes: [{ serviceOrderId: "other", seconds: 5 }] })).toMatchObject({
      ledgerSeconds: null, issues: ["missing_terminal", "ledger_order_mismatch"],
    });
    expect(compareCallUsage({ ...base, connectedSeconds: 10, consumes: [{ serviceOrderId: "order", seconds: 5 }] })).toMatchObject({
      ledgerSeconds: 5, issues: ["missing_terminal", "projection_ledger_mismatch"],
    });
    expect(compareCallUsage({ ...base, consumes: [{ serviceOrderId: "order", seconds: 5 }, { serviceOrderId: "order", seconds: 6 }] })).toMatchObject({
      ledgerSeconds: null, issues: ["missing_terminal", "multiple_consumes"],
    });
  });
});

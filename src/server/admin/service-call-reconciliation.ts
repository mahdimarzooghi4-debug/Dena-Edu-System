import { and, asc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db";
import {
  instituteServiceCalls, instituteServiceOrders, memberships,
  serviceCallMediaEvents, serviceTimeLedger,
} from "../../db/schema";
import { calculateConnectedOverlapSeconds, type PresenceEvent } from "../institute/livekit-usage";
import { observeLiveKitRoom } from "../institute/livekit";

const CALL_PAGE_SIZE = 20;
const EVIDENCE_LIMIT = 5000;
export type ReconciliationIssue =
  "evidence_limit" | "missing_terminal" | "multiple_terminals" |
  "ambiguous_second" | "multiple_consumes" | "ledger_order_mismatch" |
  "terminal_state_mismatch" | "projection_ledger_mismatch" |
  "evidence_projection_mismatch";

export function compareCallUsage(input: {
  status: "scheduled" | "started" | "ended" | "cancelled";
  orderId: string;
  connectedSeconds: number;
  events: PresenceEvent[];
  evidenceTruncated: boolean;
  consumes: { serviceOrderId: string; seconds: number }[];
}) {
  const issues: ReconciliationIssue[] = [];
  const terminalCount = input.evidenceTruncated ? null :
    input.events.filter(event => event.kind === "room_finished").length;
  if (input.evidenceTruncated) issues.push("evidence_limit");
  if (terminalCount === 0 && (input.status === "ended" || input.consumes.length > 0)) issues.push("missing_terminal");
  if (terminalCount !== null && terminalCount > 1) issues.push("multiple_terminals");
  // Opposite events for one identity in one provider second have no reliable
  // ordering. The existing calculator is deterministic, not proof of ordering.
  const seen = new Map<string, PresenceEvent["kind"]>();
  let ambiguous = false;
  for (const event of input.events) {
    if (!event.participantUserId || event.kind === "room_finished") continue;
    const key = event.participantUserId + ":" + event.occurredAt.getTime();
    const previous = seen.get(key);
    if (previous && previous !== event.kind) ambiguous = true;
    seen.set(key, event.kind);
  }
  if (ambiguous) issues.push("ambiguous_second");
  const reconstructedSeconds = terminalCount === 1 && !ambiguous
    ? calculateConnectedOverlapSeconds(input.events) : null;
  if (input.consumes.length > 1) issues.push("multiple_consumes");
  const wrongOrder = input.consumes.some(row => row.serviceOrderId !== input.orderId);
  if (wrongOrder) issues.push("ledger_order_mismatch");
  const ledgerSeconds = input.consumes.length === 1 && !wrongOrder ? input.consumes[0].seconds : null;
  if ((terminalCount !== null && terminalCount > 0 || input.consumes.length > 0) && input.status !== "ended") {
    issues.push("terminal_state_mismatch");
  }
  if ((ledgerSeconds !== null && ledgerSeconds !== input.connectedSeconds) ||
      (terminalCount === 1 && input.consumes.length === 0 && input.connectedSeconds !== 0)) {
    issues.push("projection_ledger_mismatch");
  }
  if (reconstructedSeconds !== null && reconstructedSeconds !== input.connectedSeconds) {
    issues.push("evidence_projection_mismatch");
  }
  return {
    connectedSeconds: input.connectedSeconds, reconstructedSeconds, ledgerSeconds,
    consumeRowCount: input.consumes.length, terminalCount,
    evidenceCount: input.evidenceTruncated ? null : input.events.length,
    issues,
  };
}

/** Internal read-only report for the existing admin accounting workspace.
 * The caller supplies an authenticated actor, never a request role or student.
 * No participant identities or raw event payloads are returned.
 */
export async function getAdminCallReconciliation(
  actorUserId: string, orderId: string, callId?: string, after?: string, observeRoom = false,
) {
  if (![actorUserId, orderId, ...(callId ? [callId] : []), ...(after ? [after] : [])]
      .every(value => z.uuid().safeParse(value).success)) return null;
  const snapshot = await getDb().transaction(async (tx) => {
    const [admin] = await tx.select({ id: memberships.id }).from(memberships).where(and(
      eq(memberships.userId, actorUserId), eq(memberships.role, "admin"), eq(memberships.status, "active"),
    )).limit(1);
    if (!admin) return null;
    const [order] = await tx.select({ id: instituteServiceOrders.id }).from(instituteServiceOrders)
      .where(eq(instituteServiceOrders.id, orderId)).limit(1);
    if (!order) return null;
    const rows = await tx.select({
      id: instituteServiceCalls.id, status: instituteServiceCalls.status,
      scheduledAt: instituteServiceCalls.scheduledAt,
      connectedSeconds: instituteServiceCalls.connectedSeconds,
    }).from(instituteServiceCalls).where(and(
      eq(instituteServiceCalls.serviceOrderId, order.id),
      after ? gt(instituteServiceCalls.id, after) : undefined,
    )).orderBy(asc(instituteServiceCalls.id)).limit(CALL_PAGE_SIZE + 1);
    const calls = rows.slice(0, CALL_PAGE_SIZE);
    const selected = callId ? calls.find(call => call.id === callId) : undefined;
    let report: ReturnType<typeof compareCallUsage> | null = null;
    if (selected) {
      const events = await tx.select({
        id: serviceCallMediaEvents.providerEventId,
        participantRole: serviceCallMediaEvents.participantRole,
        participantUserId: serviceCallMediaEvents.participantUserId,
        kind: serviceCallMediaEvents.kind,
        occurredAt: serviceCallMediaEvents.occurredAt,
      }).from(serviceCallMediaEvents).where(eq(serviceCallMediaEvents.serviceCallId, selected.id))
        .orderBy(asc(serviceCallMediaEvents.occurredAt), asc(serviceCallMediaEvents.providerEventId))
        .limit(EVIDENCE_LIMIT + 1);
      const consumes = await tx.select({
        serviceOrderId: serviceTimeLedger.serviceOrderId, seconds: serviceTimeLedger.seconds,
      }).from(serviceTimeLedger).where(and(
        eq(serviceTimeLedger.serviceSessionId, selected.id), eq(serviceTimeLedger.eventType, "consume"),
      )).limit(2);
      report = compareCallUsage({
        status: selected.status, orderId: order.id, connectedSeconds: selected.connectedSeconds,
        events: events.slice(0, EVIDENCE_LIMIT) as PresenceEvent[],
        evidenceTruncated: events.length > EVIDENCE_LIMIT, consumes,
      });
    }
    return {
      calls, selectedCallId: selected?.id ?? null, report,
      nextAfter: rows.length > CALL_PAGE_SIZE ? calls[calls.length - 1].id : null,
    };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
  if (!snapshot) return null;
  // Do not hold a DB transaction open over remote I/O. Only observe the exact
  // selected call from the authorized snapshot, never a caller-supplied orphan.
  const roomObservation = observeRoom && snapshot.selectedCallId
    ? await observeLiveKitRoom(snapshot.selectedCallId) : null;
  return { ...snapshot, roomObservation };
}

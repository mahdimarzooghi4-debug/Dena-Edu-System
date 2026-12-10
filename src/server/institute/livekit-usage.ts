import { and, asc, eq, gt, sql } from "drizzle-orm";
import { getDb } from "../../db";
import {
  instituteServiceCalls, instituteServiceOrders, memberships, serviceCallMediaEvents,
  serviceTimeLedger, verifiedEntities,
} from "../../db/schema";
import type { FinancialJournalTransaction } from "../finance/ledger";
import { closeLiveKitRoom, removeLiveKitParticipant } from "./livekit";
import { isQuotaSweepCursor } from "./service-call-quota-worker";

export type PresenceEvent = {
  id: string;
  participantRole: "student" | "institute" | "system";
  participantUserId: string | null;
  kind: "joined" | "left" | "room_finished";
  occurredAt: Date;
};

/** Sums only intervals during which the student and at least one institute
 * member are present together. LiveKit timestamps have whole-second precision. */
export function calculateConnectedOverlapSeconds(events: PresenceEvent[]) {
  return calculatePresenceSummary(events).connectedSeconds;
}

export function calculatePresenceSummary(events: PresenceEvent[]) {
  const timeline = [...events].sort((a, b) =>
    a.occurredAt.getTime() - b.occurredAt.getTime() || a.id.localeCompare(b.id));
  let studentConnected = false;
  const instituteParticipants = new Set<string>();
  let previousAt: number | undefined;
  let seconds = 0;
  for (const event of timeline) {
    const at = event.occurredAt.getTime();
    if (previousAt !== undefined && studentConnected && instituteParticipants.size > 0) {
      seconds += Math.max(0, (at - previousAt) / 1000);
    }
    if (event.kind === "room_finished") {
      return { connectedSeconds: seconds, activeOverlap: false, lastEventAt: event.occurredAt };
    }
    if (event.participantUserId) {
      if (event.participantRole === "student") studentConnected = event.kind === "joined";
      if (event.participantRole === "institute") {
        if (event.kind === "joined") instituteParticipants.add(event.participantUserId);
        else instituteParticipants.delete(event.participantUserId);
      }
    }
    previousAt = at;
  }
  return {
    connectedSeconds: seconds,
    activeOverlap: studentConnected && instituteParticipants.size > 0,
    lastEventAt: timeline.at(-1)?.occurredAt ?? null,
  };
}

export class LiveKitUsageEventError extends Error {
  constructor(readonly kind:
    "call_unavailable" | "participant_unverified" | "event_reused" | "event_invalid") {
    super(kind);
  }
}

/** A finished room must not remain open on a late join, and a started
 * room with no quota must be closed even before both sides overlap. */
export function shouldCloseLiveKitRoom(
  status: "started" | "ended",
  kind: PresenceEvent["kind"],
  remainingSeconds: number,
  connectedSeconds: number,
) {
  if (kind === "room_finished") return false;
  if (status === "ended") return kind === "joined";
  return connectedSeconds >= remainingSeconds;
}

export async function recordLiveKitPresenceEvent(input: {
  eventId: string;
  callId: string;
  identity: string | null;
  kind: "joined" | "left" | "room_finished";
  occurredAt: Date;
}) {
  if (!/^[A-Za-z0-9._:-]{8,100}$/.test(input.eventId) ||
      !/^[0-9a-f-]{36}$/i.test(input.callId) || !Number.isFinite(input.occurredAt.getTime()) ||
      input.occurredAt.getTime() % 1000 !== 0 ||
      (input.kind === "room_finished" ? input.identity !== null :
        !input.identity || !/^[0-9a-f-]{36}$/i.test(input.identity))) {
    throw new LiveKitUsageEventError("event_invalid");
  }

  const result = await getDb().transaction(async (tx) => {
    const [callReference] = await tx.select({
      id: instituteServiceCalls.id,
      serviceOrderId: instituteServiceCalls.serviceOrderId,
    }).from(instituteServiceCalls).where(eq(instituteServiceCalls.id, input.callId))
      .limit(1);
    if (!callReference) throw new LiveKitUsageEventError("call_unavailable");
    // Keep the established order → call lock order used by lifecycle and quota writes.
    const [order] = await tx.select({
      id: instituteServiceOrders.id,
      studentUserId: instituteServiceOrders.studentUserId,
      instituteId: instituteServiceOrders.instituteId,
      status: instituteServiceOrders.status,
      paidAt: instituteServiceOrders.paidAt,
      validityDays: instituteServiceOrders.validityDays,
      includedMinutes: instituteServiceOrders.includedMinutes,
      guardianConsentRequired: instituteServiceOrders.guardianConsentRequired,
      guardianConsentConfirmedAt: instituteServiceOrders.guardianConsentConfirmedAt,
    }).from(instituteServiceOrders).where(eq(
      instituteServiceOrders.id, callReference.serviceOrderId,
    )).limit(1).for("update");
    const [call] = await tx.select({
      id: instituteServiceCalls.id,
      status: instituteServiceCalls.status,
      endedAt: instituteServiceCalls.endedAt,
      connectedSeconds: instituteServiceCalls.connectedSeconds,
      serviceOrderId: instituteServiceCalls.serviceOrderId,
    }).from(instituteServiceCalls).where(eq(instituteServiceCalls.id, callReference.id))
      .limit(1).for("update");
    if (!order || !call) throw new LiveKitUsageEventError("call_unavailable");

    const [duplicate] = await tx.select({
      serviceCallId: serviceCallMediaEvents.serviceCallId,
      kind: serviceCallMediaEvents.kind,
      participantUserId: serviceCallMediaEvents.participantUserId,
      occurredAt: serviceCallMediaEvents.occurredAt,
    }).from(serviceCallMediaEvents).where(eq(
      serviceCallMediaEvents.providerEventId, input.eventId,
    )).limit(1);
    if (duplicate && (duplicate.serviceCallId !== call.id || duplicate.kind !== input.kind ||
        duplicate.participantUserId !== input.identity ||
        duplicate.occurredAt.getTime() !== input.occurredAt.getTime())) {
      throw new LiveKitUsageEventError("event_reused");
    }

    // A verified join in a known, no-longer-eligible room requires reactive
    // shutdown, not merely an HTTP error. Do not book the rejected event.
    const unavailable = (call.status !== "started" && call.status !== "ended") ||
      order.status !== "paid" ||
      (order.guardianConsentRequired && !order.guardianConsentConfirmedAt);
    const expiredForJoin = call.status === "started" && input.kind === "joined" &&
      (!order.paidAt || order.includedMinutes === null ||
        (order.validityDays !== null && Date.now() >
          order.paidAt.getTime() + order.validityDays * 24 * 60 * 60 * 1000));
    if (unavailable || expiredForJoin) {
      if (input.kind !== "joined") throw new LiveKitUsageEventError("call_unavailable");
      return {
        callId: call.id, connectedSeconds: call.connectedSeconds,
        duplicate: Boolean(duplicate), ignored: true, shouldEndRoom: true,
      };
    }

    // Retain historical whole-second accounting for ended calls, while
    // refusing strictly later joins even if their identity was once valid.
    if (call.status === "ended" && call.endedAt && input.kind === "joined" &&
        input.occurredAt.getTime() > call.endedAt.getTime()) {
      return {
        callId: call.id, connectedSeconds: call.connectedSeconds,
        duplicate: Boolean(duplicate), ignored: true, shouldEndRoom: true,
      };
    }

    // Recheck current membership for every join, including a replay of an
    // earlier accepted join. Booked student identity never falls back to
    // an alternate institute membership.
    let joinedRole: "student" | "institute" | undefined;
    if (input.kind === "joined" && input.identity) {
      if (order.studentUserId === input.identity) {
        const [student] = await tx.select({ id: memberships.id }).from(memberships).where(and(
          eq(memberships.userId, input.identity), eq(memberships.role, "student"),
          eq(memberships.status, "active"),
        )).limit(1);
        if (student) joinedRole = "student";
      } else {
        const [institute] = await tx.select({ id: memberships.id }).from(memberships)
          .innerJoin(verifiedEntities, and(
            eq(verifiedEntities.id, memberships.instituteId),
            eq(verifiedEntities.role, "institute"),
          )).where(and(
            eq(memberships.userId, input.identity),
            eq(memberships.instituteId, order.instituteId),
            eq(memberships.role, "institute"), eq(memberships.status, "active"),
          )).limit(1);
        if (institute) joinedRole = "institute";
      }
      if (!joinedRole) return {
        callId: call.id, connectedSeconds: call.connectedSeconds,
        duplicate: Boolean(duplicate), ignored: true,
        shouldEndRoom: call.status === "ended",
        removeParticipantIdentity: call.status === "started" ? input.identity : null,
      };
    }

    if (duplicate) {
      const remainingSeconds = await remainingServiceSeconds(tx, order.id);
      return {
        callId: call.id, connectedSeconds: call.connectedSeconds, duplicate: true,
        shouldEndRoom: shouldCloseLiveKitRoom(call.status as "started" | "ended", input.kind,
          remainingSeconds, call.connectedSeconds),
      };
    }

    // Settlement identity belongs to the appointment, not the delivery.
    // Read both terminal evidence and ledger under the existing order/call
    // locks. A zero-overlap terminal event is also a settlement boundary.
    const [finished] = await tx.select({ id: serviceCallMediaEvents.id })
      .from(serviceCallMediaEvents).where(and(
        eq(serviceCallMediaEvents.serviceCallId, call.id),
        eq(serviceCallMediaEvents.kind, "room_finished"),
      )).limit(1);
    const [settled] = await tx.select({ id: serviceTimeLedger.id })
      .from(serviceTimeLedger).where(and(
        eq(serviceTimeLedger.serviceSessionId, call.id),
        eq(serviceTimeLedger.eventType, "consume"),
      )).limit(1);
    if (input.kind === "room_finished") {
      if (finished) return {
        callId: call.id, connectedSeconds: call.connectedSeconds,
        duplicate: false, ignored: true, shouldEndRoom: false,
      };
      if (settled) throw new LiveKitUsageEventError("event_reused");
    }

    let participantRole: "student" | "institute" | "system" = "system";
    if (input.identity) {
      if (input.kind === "left") {
        const [priorJoin] = await tx.select({
          participantRole: serviceCallMediaEvents.participantRole,
        }).from(serviceCallMediaEvents).where(and(
          eq(serviceCallMediaEvents.serviceCallId, call.id),
          eq(serviceCallMediaEvents.participantUserId, input.identity),
          eq(serviceCallMediaEvents.kind, "joined"),
        )).limit(1);
        if (!priorJoin || !["student", "institute"].includes(priorJoin.participantRole)) {
          throw new LiveKitUsageEventError("participant_unverified");
        }
        participantRole = priorJoin.participantRole as "student" | "institute";
      } else {
        if (!joinedRole) throw new LiveKitUsageEventError("participant_unverified");
        participantRole = joinedRole;
      }
    }

    await tx.insert(serviceCallMediaEvents).values({
      providerEventId: input.eventId,
      serviceCallId: call.id,
      participantUserId: input.identity,
      participantRole,
      kind: input.kind,
      occurredAt: input.occurredAt,
    });
    // Preserve authenticated, eligible late evidence but never rewrite the
    // finalized call projection or ledger from an incomplete/reordered stream.
    // Reconciliation can compare the persisted evidence with the settlement;
    // a later correction requires its own authorized financial contract.
    if (finished || settled) return {
      callId: call.id, connectedSeconds: call.connectedSeconds,
      duplicate: false, ignored: false,
      shouldEndRoom: call.status === "ended" && input.kind === "joined",
    };

    const events = await tx.select({
      id: serviceCallMediaEvents.providerEventId,
      participantRole: serviceCallMediaEvents.participantRole,
      participantUserId: serviceCallMediaEvents.participantUserId,
      kind: serviceCallMediaEvents.kind,
      occurredAt: serviceCallMediaEvents.occurredAt,
    }).from(serviceCallMediaEvents).where(eq(serviceCallMediaEvents.serviceCallId, call.id));
    const connectedSeconds = calculateConnectedOverlapSeconds(events as PresenceEvent[]);
    const endedAt = input.kind === "room_finished" ? input.occurredAt : undefined;
    await tx.update(instituteServiceCalls).set({
      connectedSeconds,
      ...(endedAt && call.status === "started" ? { status: "ended", endedAt } : {}),
      updatedAt: new Date(),
    }).where(eq(instituteServiceCalls.id, call.id));
    if (input.kind === "room_finished" && connectedSeconds > 0) {
      await tx.insert(serviceTimeLedger).values({
        serviceOrderId: call.serviceOrderId,
        eventKey: `service-call-usage:livekit:${input.eventId}`,
        eventType: "consume",
        seconds: connectedSeconds,
        serviceSessionId: call.id,
      }).onConflictDoNothing();
    }
    const remainingSeconds = await remainingServiceSeconds(tx, order.id);
    return {
      callId: call.id, connectedSeconds, duplicate: false,
      shouldEndRoom: shouldCloseLiveKitRoom(call.status as "started" | "ended", input.kind, remainingSeconds, connectedSeconds),
    };
  });
  if (process.env.DENA_LIVEKIT_ENABLED === "1" &&
      process.env.DENA_LIVEKIT_ROOM_CONTROL_ENABLED !== "0") {
    if (result.shouldEndRoom) await closeLiveKitRoom(input.callId);
    else if ("removeParticipantIdentity" in result && result.removeParticipantIdentity) {
      await removeLiveKitParticipant(input.callId, result.removeParticipantIdentity);
    }
  }
  return result;
}

/** Existing eligibility and quota rules also apply when presence is missing. */
export function shouldCloseLiveKitQuotaSweep(input: {
  serviceEligible: boolean;
  remainingSeconds: number;
  connectedSeconds: number;
  activeOverlap: boolean;
  lastEventAt: Date | null;
  now: number;
}) {
  if (!input.serviceEligible || input.remainingSeconds <= input.connectedSeconds) return true;
  if (!input.activeOverlap || !input.lastEventAt) return false;
  const elapsed = Math.max(0, Math.floor((input.now - input.lastEventAt.getTime()) / 1000));
  return input.connectedSeconds + elapsed >= input.remainingSeconds;
}

/** Process a bounded page in order; an individual room failure cannot starve
 * later rooms. Failed rooms are retried on the next traversal, not acknowledged
 * as closed. Cursor is a traversal position, never authorization or settlement.
 */
export async function processLiveKitQuotaPage<T extends { id: string }>(
  rows: T[], limit: number, checkAndClose: (row: T) => Promise<boolean>,
) {
  const page = rows.slice(0, limit);
  let closedRooms = 0;
  let failedRooms = 0;
  for (const row of page) {
    try {
      if (await checkAndClose(row)) closedRooms++;
    } catch {
      failedRooms++;
    }
  }
  return {
    closedRooms, failedRooms, scannedRooms: page.length,
    nextAfter: rows.length > limit ? page[page.length - 1].id : null,
  };
}

/** Called by Dena's quota worker. No inferred financial usage is written. */
export async function enforceLiveKitServiceCallQuotas(limit = 5_000, after: string | null = null) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 5_000 ||
      (after !== null && !isQuotaSweepCursor(after))) throw new Error("invalid quota sweep input");
  if (process.env.DENA_LIVEKIT_ENABLED !== "1" ||
      process.env.DENA_LIVEKIT_ROOM_CONTROL_ENABLED === "0") {
    return { closedRooms: 0, failedRooms: 0, scannedRooms: 0, nextAfter: null };
  }
  const calls = await getDb().select({ id: instituteServiceCalls.id })
    .from(instituteServiceCalls).where(and(
      eq(instituteServiceCalls.status, "started"),
      after ? gt(instituteServiceCalls.id, after) : undefined,
    )).orderBy(asc(instituteServiceCalls.id)).limit(limit + 1);
  return processLiveKitQuotaPage(calls, limit, async ({ id }) => {
    // Each decision uses one current, consistent read snapshot rather than
    // mixing order, presence and balance from different transaction states.
    const shouldClose = await getDb().transaction(async (tx) => {
      const [call] = await tx.select({
        serviceOrderId: instituteServiceCalls.serviceOrderId,
        connectedSeconds: instituteServiceCalls.connectedSeconds,
        orderStatus: instituteServiceOrders.status,
        paidAt: instituteServiceOrders.paidAt,
        validityDays: instituteServiceOrders.validityDays,
        includedMinutes: instituteServiceOrders.includedMinutes,
        guardianConsentRequired: instituteServiceOrders.guardianConsentRequired,
        guardianConsentConfirmedAt: instituteServiceOrders.guardianConsentConfirmedAt,
      }).from(instituteServiceCalls).innerJoin(instituteServiceOrders,
        eq(instituteServiceOrders.id, instituteServiceCalls.serviceOrderId),
      ).where(and(eq(instituteServiceCalls.id, id),
        eq(instituteServiceCalls.status, "started"))).limit(1);
      if (!call) return false;
      const events = await tx.select({
        id: serviceCallMediaEvents.providerEventId,
        participantRole: serviceCallMediaEvents.participantRole,
        participantUserId: serviceCallMediaEvents.participantUserId,
        kind: serviceCallMediaEvents.kind,
        occurredAt: serviceCallMediaEvents.occurredAt,
      }).from(serviceCallMediaEvents).where(eq(serviceCallMediaEvents.serviceCallId, id));
      const presence = calculatePresenceSummary(events as PresenceEvent[]);
      const remainingSeconds = await remainingServiceSeconds(tx, call.serviceOrderId);
      const now = Date.now();
      const serviceEligible = call.orderStatus === "paid" && !!call.paidAt &&
        call.includedMinutes !== null &&
        (!call.guardianConsentRequired || !!call.guardianConsentConfirmedAt) &&
        (call.validityDays === null || now <= call.paidAt.getTime() + call.validityDays * 24 * 60 * 60 * 1000);
      return shouldCloseLiveKitQuotaSweep({
        serviceEligible, remainingSeconds,
        connectedSeconds: Math.max(call.connectedSeconds, presence.connectedSeconds),
        activeOverlap: presence.activeOverlap, lastEventAt: presence.lastEventAt, now,
      });
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    // External control is not atomic with the database observation. Never
    // hold database locks across network I/O or synthesize a terminal event.
    return shouldClose ? await closeLiveKitRoom(id) : false;
  });
}

async function remainingServiceSeconds(tx: FinancialJournalTransaction, orderId: string) {
  const [balance] = await tx.select({
    seconds: sql<number>`coalesce(sum(case when ${serviceTimeLedger.eventType} = 'grant' then ${serviceTimeLedger.seconds} else -${serviceTimeLedger.seconds} end), 0)::int`,
  }).from(serviceTimeLedger).where(eq(serviceTimeLedger.serviceOrderId, orderId));
  return Math.max(0, balance?.seconds ?? 0);
}

import { and, asc, desc, eq, inArray, lt, isNotNull, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "../../db";
import {
  auditLogs, memberships, providerInstituteCollaborationEvents,
  providerInstituteCollaborations, verifiedEntities,
} from "../../db/schema";
import { decodeCollaborationCursor, encodeCollaborationCursor } from "./collaboration-cursor";
import { auditLogRecord } from "../admin/audit";
import type { CollaborationDecision, ProviderCollaborationStatus } from "./collaboration-contracts";

export type CollaborationWorkflowFailure =
  | "provider_unavailable" | "institute_unavailable" | "request_conflict"
  | "not_found" | "reviewer_unavailable" | "conflicted_reviewer"
  | "invalid_transition";

export class CollaborationWorkflowError extends Error {
  constructor(readonly kind: CollaborationWorkflowFailure) { super(kind); }
}

export async function getProviderCollaborations(userId: string, collaborationId?: string, cursorToken?: string) {
  const db = getDb();
  const scopes = await db.select({ id: memberships.providerId }).from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.role, "provider"),
      eq(memberships.status, "active")));
  const providerIds = [...new Set(scopes.flatMap((item) => item.id ? [item.id] : []))];
  if (!providerIds.length) return { institutes: [], collaborations: [], nextCursor: null, invalidCursor: false };
  const cursor = cursorToken ? decodeCollaborationCursor(cursorToken) : null;
  if (cursorToken && !cursor) return { institutes: [], collaborations: [], nextCursor: null, invalidCursor: true };
  const activeInstituteScopes = await db.select({ id: memberships.instituteId }).from(memberships)
    .where(and(eq(memberships.role, "institute"), eq(memberships.status, "active"),
      isNotNull(memberships.instituteId)));
  const instituteIds = [...new Set(activeInstituteScopes.flatMap((item) => item.id ? [item.id] : []))];

  const [institutes, collaborationRows] = await Promise.all([
    instituteIds.length ? db.select({ id: verifiedEntities.id, name: verifiedEntities.name })
      .from(verifiedEntities).where(and(eq(verifiedEntities.role, "institute"),
        inArray(verifiedEntities.id, instituteIds)))
      .orderBy(asc(verifiedEntities.name), asc(verifiedEntities.id)).limit(200) : Promise.resolve([]),
    db.select({
      id: providerInstituteCollaborations.id,
      providerId: providerInstituteCollaborations.providerId,
      instituteId: providerInstituteCollaborations.instituteId,
      instituteName: verifiedEntities.name,
      status: sql<ProviderCollaborationStatus>`case
        when ${providerInstituteCollaborations.withdrawnAt} is not null then 'withdrawn'
        else ${providerInstituteCollaborations.status}::text
      end`,
      instituteDecisionReason: providerInstituteCollaborations.instituteDecisionReason,
      denaDecisionReason: providerInstituteCollaborations.denaDecisionReason,
      createdAt: providerInstituteCollaborations.createdAt,
      updatedAt: providerInstituteCollaborations.updatedAt,
    }).from(providerInstituteCollaborations).innerJoin(verifiedEntities, and(
      eq(verifiedEntities.id, providerInstituteCollaborations.instituteId),
      eq(verifiedEntities.role, "institute"),
    )).where(and(inArray(providerInstituteCollaborations.providerId, providerIds),
      collaborationId ? eq(providerInstituteCollaborations.id, collaborationId) : undefined,
      cursor ? or(lt(providerInstituteCollaborations.createdAt,cursor.createdAt),
        and(eq(providerInstituteCollaborations.createdAt,cursor.createdAt),lt(providerInstituteCollaborations.id,cursor.id))) : undefined))
      .orderBy(desc(providerInstituteCollaborations.createdAt), desc(providerInstituteCollaborations.id)).limit(101),
  ]);
  const collaborations = collaborationRows.slice(0,100);
  const collaborationIds = collaborations.map((item) => item.id);
  const events = collaborationIds.length ? await db.select({
    id: providerInstituteCollaborationEvents.id,
    collaborationId: providerInstituteCollaborationEvents.collaborationId,
    kind: providerInstituteCollaborationEvents.kind,
    reason: providerInstituteCollaborationEvents.reason,
    createdAt: providerInstituteCollaborationEvents.createdAt,
  }).from(providerInstituteCollaborationEvents)
    .where(inArray(providerInstituteCollaborationEvents.collaborationId, collaborationIds))
    .orderBy(asc(providerInstituteCollaborationEvents.createdAt), asc(providerInstituteCollaborationEvents.id))
    : [];
  const eventsByCollaboration = new Map<string, typeof events>();
  for (const event of events) {
    eventsByCollaboration.set(event.collaborationId, [
      ...(eventsByCollaboration.get(event.collaborationId) ?? []), event,
    ]);
  }
  return {
    institutes,
    nextCursor: collaborationRows.length > 100 ? encodeCollaborationCursor(collaborations[collaborations.length-1]) : null,
    invalidCursor: false,
    collaborations: collaborations.map((item) => ({
      ...item, events: eventsByCollaboration.get(item.id) ?? [],
    })),
  };
}

export async function getInstituteCollaborations(userId: string) {
  const scopes = await getDb().select({ id: memberships.instituteId }).from(memberships)
    .where(and(eq(memberships.userId, userId), eq(memberships.role, "institute"),
      eq(memberships.status, "active")));
  const instituteIds = [...new Set(scopes.flatMap((item) => item.id ? [item.id] : []))];
  if (!instituteIds.length) return [];
  const providerEntity = alias(verifiedEntities, "collaboration_provider_entity");
  return getDb().select({
    id: providerInstituteCollaborations.id,
    providerId: providerInstituteCollaborations.providerId,
    providerName: providerEntity.name,
    instituteId: providerInstituteCollaborations.instituteId,
    status: sql<ProviderCollaborationStatus>`case
      when ${providerInstituteCollaborations.withdrawnAt} is not null then 'withdrawn'
      else ${providerInstituteCollaborations.status}::text
    end`,
    createdAt: providerInstituteCollaborations.createdAt,
    instituteDecisionReason: providerInstituteCollaborations.instituteDecisionReason,
    denaDecisionReason: providerInstituteCollaborations.denaDecisionReason,
  }).from(providerInstituteCollaborations).innerJoin(providerEntity, and(
    eq(providerEntity.id, providerInstituteCollaborations.providerId),
    eq(providerEntity.role, "provider"),
  )).where(inArray(providerInstituteCollaborations.instituteId, instituteIds))
    .orderBy(asc(providerInstituteCollaborations.status), desc(providerInstituteCollaborations.createdAt))
    .limit(100);
}

export async function getDenaCollaborationQueue() {
  const providerEntity = alias(verifiedEntities, "collaboration_provider_entity");
  const instituteEntity = alias(verifiedEntities, "collaboration_institute_entity");
  return getDb().select({
    id: providerInstituteCollaborations.id,
    providerId: providerInstituteCollaborations.providerId,
    providerName: providerEntity.name,
    instituteId: providerInstituteCollaborations.instituteId,
    instituteName: instituteEntity.name,
    requestedAt: providerInstituteCollaborations.createdAt,
    instituteDecisionReason: providerInstituteCollaborations.instituteDecisionReason,
  }).from(providerInstituteCollaborations)
    .innerJoin(providerEntity, and(
      eq(providerEntity.id, providerInstituteCollaborations.providerId),
      eq(providerEntity.role, "provider"),
    )).innerJoin(instituteEntity, and(
      eq(instituteEntity.id, providerInstituteCollaborations.instituteId),
      eq(instituteEntity.role, "institute"),
    )).where(eq(providerInstituteCollaborations.status, "awaiting_dena"))
    .orderBy(asc(providerInstituteCollaborations.createdAt), asc(providerInstituteCollaborations.id)).limit(100);
}

export async function createProviderCollaboration(
  userId: string, input: { providerId: string; instituteId: string; clientRequestId: string },
) {
  return getDb().transaction(async (tx) => {
    const [providerMembership] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, "provider"),
        eq(memberships.providerId, input.providerId), eq(memberships.status, "active")))
      .limit(1).for("share");
    if (!providerMembership) throw new CollaborationWorkflowError("provider_unavailable");

    const [providerEntity] = await tx.select({ id: verifiedEntities.id })
      .from(verifiedEntities).where(and(eq(verifiedEntities.id, input.providerId),
        eq(verifiedEntities.role, "provider"))).limit(1);
    if (!providerEntity) throw new CollaborationWorkflowError("provider_unavailable");
    const [instituteEntity] = await tx.select({ id: verifiedEntities.id })
      .from(verifiedEntities).where(and(eq(verifiedEntities.id, input.instituteId),
        eq(verifiedEntities.role, "institute"))).limit(1);
    if (!instituteEntity) throw new CollaborationWorkflowError("institute_unavailable");
    const providerRole = alias(memberships, "provider_collaboration_institute_overlap");
    const [independentInstitute] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.role, "institute"),
        eq(memberships.instituteId, input.instituteId), eq(memberships.status, "active"),
        ne(memberships.userId, userId),
        notExists(tx.select({ id: providerRole.id }).from(providerRole).where(and(
          eq(providerRole.userId, memberships.userId),
          eq(providerRole.role, "provider"),
          eq(providerRole.providerId, input.providerId),
        ))))).limit(1).for("share");
    if (!independentInstitute) throw new CollaborationWorkflowError("institute_unavailable");

    const [existingRequest] = await tx.select({
      id: providerInstituteCollaborations.id,
      instituteId: providerInstituteCollaborations.instituteId,
      requestedByUserId: providerInstituteCollaborations.requestedByUserId,
      status: providerInstituteCollaborations.status,
      withdrawnAt: providerInstituteCollaborations.withdrawnAt,
    }).from(providerInstituteCollaborations).where(and(
      eq(providerInstituteCollaborations.providerId, input.providerId),
      eq(providerInstituteCollaborations.clientRequestId, input.clientRequestId),
    )).limit(1).for("update");
    if (existingRequest) {
      if (existingRequest.instituteId !== input.instituteId ||
        existingRequest.requestedByUserId !== userId) {
        throw new CollaborationWorkflowError("request_conflict");
      }
      return { id: existingRequest.id,
        status: existingRequest.withdrawnAt ? "withdrawn" as const : existingRequest.status,
        replayed: true };
    }

    const [created] = await tx.insert(providerInstituteCollaborations).values({
      providerId: input.providerId,
      instituteId: input.instituteId,
      requestedByUserId: userId,
      clientRequestId: input.clientRequestId,
    }).onConflictDoNothing().returning({
      id: providerInstituteCollaborations.id,
      status: providerInstituteCollaborations.status,
    });
    if (!created) throw new CollaborationWorkflowError("request_conflict");
    await tx.insert(providerInstituteCollaborationEvents).values({
      collaborationId: created.id, actorUserId: userId, kind: "requested",
    });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: userId, actorRole: "provider", action: "provider.collaboration.requested",
      entityType: "PROVIDER_COLLABORATION", entityId: created.id,
    }));
    return { ...created, replayed: false };
  });
}

/** A provider may withdraw its own request only before the institute decides.
 * Ending an approved affiliation needs a separate policy and review flow. */
export async function withdrawProviderCollaboration(userId: string, collaborationId: string) {
  return getDb().transaction(async (tx) => {
    const [record] = await tx.select().from(providerInstituteCollaborations)
      .where(eq(providerInstituteCollaborations.id, collaborationId)).limit(1).for("update");
    if (!record) throw new CollaborationWorkflowError("not_found");
    const [providerMembership] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, "provider"),
        eq(memberships.providerId, record.providerId), eq(memberships.status, "active")))
      .limit(1).for("share");
    if (!providerMembership || record.requestedByUserId !== userId) {
      throw new CollaborationWorkflowError("reviewer_unavailable");
    }
    if (record.status !== "requested") {
      throw new CollaborationWorkflowError("invalid_transition");
    }
    if (record.withdrawnAt) {
      return { id: record.id, status: "withdrawn" as const, duplicate: true };
    }

    await tx.update(providerInstituteCollaborations).set({
      withdrawnAt: new Date(), updatedAt: new Date(),
    }).where(eq(providerInstituteCollaborations.id, record.id));
    await tx.insert(providerInstituteCollaborationEvents).values({
      collaborationId: record.id, actorUserId: userId, kind: "provider_withdrew",
      reason: "درخواست همکاری توسط ارائه‌دهنده پس گرفته شد",
    });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: userId, actorRole: "provider", action: "provider.collaboration.withdrawn",
      entityType: "PROVIDER_COLLABORATION", entityId: record.id,
    }));
    return { id: record.id, status: "withdrawn" as const, duplicate: false };
  });
}

export async function decideInstituteCollaboration(
  userId: string, collaborationId: string, decision: CollaborationDecision,
) {
  return getDb().transaction(async (tx) => {
    const [record] = await tx.select().from(providerInstituteCollaborations)
      .where(eq(providerInstituteCollaborations.id, collaborationId)).limit(1).for("update");
    if (!record) throw new CollaborationWorkflowError("not_found");
    const [reviewer] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, "institute"),
        eq(memberships.instituteId, record.instituteId), eq(memberships.status, "active")))
      .limit(1).for("share");
    if (!reviewer) throw new CollaborationWorkflowError("reviewer_unavailable");
    const [conflictingProvider] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, "provider"),
        eq(memberships.providerId, record.providerId)));
    if (conflictingProvider || record.requestedByUserId === userId) {
      throw new CollaborationWorkflowError("conflicted_reviewer");
    }
    if (record.status !== "requested" || record.withdrawnAt) {
      throw new CollaborationWorkflowError("invalid_transition");
    }

    const status = decision.action === "approve" ? "awaiting_dena" as const : "institute_rejected" as const;
    const eventKind = decision.action === "approve" ? "institute_approved" as const : "institute_rejected" as const;
    await tx.update(providerInstituteCollaborations).set({
      status,
      instituteReviewedByUserId: userId,
      instituteReviewedAt: new Date(),
      instituteDecisionReason: decision.reason,
      updatedAt: new Date(),
    }).where(eq(providerInstituteCollaborations.id, record.id));
    await tx.insert(providerInstituteCollaborationEvents).values({
      collaborationId: record.id, actorUserId: userId, kind: eventKind, reason: decision.reason,
    });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: userId, actorRole: "institute",
      action: decision.action === "approve" ? "institute.provider_collaboration.accepted"
        : "institute.provider_collaboration.rejected",
      entityType: "PROVIDER_COLLABORATION", entityId: record.id,
    }));
    return { id: record.id, status };
  });
}

export async function decideDenaCollaboration(
  userId: string, collaborationId: string, decision: CollaborationDecision,
) {
  return getDb().transaction(async (tx) => {
    const [record] = await tx.select().from(providerInstituteCollaborations)
      .where(eq(providerInstituteCollaborations.id, collaborationId)).limit(1).for("update");
    if (!record) throw new CollaborationWorkflowError("not_found");
    const [admin] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, userId), eq(memberships.role, "admin"),
        eq(memberships.status, "active"))).limit(1).for("share");
    if (!admin) throw new CollaborationWorkflowError("reviewer_unavailable");
    const [conflictingMembership] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, userId), or(
        and(eq(memberships.role, "provider"), eq(memberships.providerId, record.providerId)),
        and(eq(memberships.role, "institute"), eq(memberships.instituteId, record.instituteId)),
      )));
    if (record.requestedByUserId === userId || record.instituteReviewedByUserId === userId ||
      conflictingMembership) throw new CollaborationWorkflowError("conflicted_reviewer");
    if (record.status !== "awaiting_dena") throw new CollaborationWorkflowError("invalid_transition");

    const status = decision.action === "approve" ? "approved" as const : "dena_rejected" as const;
    const eventKind = decision.action === "approve" ? "dena_approved" as const : "dena_rejected" as const;
    await tx.update(providerInstituteCollaborations).set({
      status,
      denaReviewedByUserId: userId,
      denaReviewedAt: new Date(),
      denaDecisionReason: decision.reason,
      updatedAt: new Date(),
    }).where(eq(providerInstituteCollaborations.id, record.id));
    await tx.insert(providerInstituteCollaborationEvents).values({
      collaborationId: record.id, actorUserId: userId, kind: eventKind, reason: decision.reason,
    });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: userId, actorRole: "admin",
      action: decision.action === "approve" ? "admin.provider_collaboration.approved"
        : "admin.provider_collaboration.rejected",
      entityType: "PROVIDER_COLLABORATION", entityId: record.id,
    }));
    return { id: record.id, status };
  });
}

/** Approved-only provider services projection: limit applies after tenant and
 * state filters. The scoped pivot keeps exact PostgreSQL timestamp precision
 * and never grants another provider's visibility or discloses review notes. */
export async function getProviderApprovedInstitutes(userId: string, before?: string) {
  const pageSize = 20;
  const rows = await getDb().execute<{ id: string; institute_name: string }>(sql`
    WITH scoped AS NOT MATERIALIZED (
      SELECT c.id, c.created_at, i.name AS institute_name
      FROM dena_provider_institute_collaborations c
      JOIN dena_verified_entities i ON i.id = c.institute_id AND i.role = 'institute'
      JOIN dena_verified_entities p ON p.id = c.provider_id AND p.role = 'provider'
      WHERE c.status = 'approved' AND c.withdrawn_at IS NULL
        AND EXISTS (SELECT 1 FROM ${memberships} m WHERE m.user_id = ${userId}
          AND m.provider_id = c.provider_id AND m.role = 'provider' AND m.status = 'active')
    )
    SELECT s.id, s.institute_name FROM scoped s
    ${before ? sql`JOIN scoped pivot ON pivot.id = ${before} AND
      (s.created_at, s.id) < (pivot.created_at, pivot.id)` : sql``}
    ORDER BY s.created_at DESC, s.id DESC LIMIT ${pageSize + 1}
  `);
  const institutes = rows.slice(0, pageSize);
  return { institutes, next: rows.length > pageSize ? institutes.at(-1)?.id : undefined };
}

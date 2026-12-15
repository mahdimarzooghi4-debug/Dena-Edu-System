import { and, asc, desc, eq, exists, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { auditLogs, denaEliteIntake, eliteServiceOffers as offers, eliteServiceRequests as requests, memberships } from "@/db/schema";
import { eliteServiceCategories, type EliteServiceCategory } from "@/domain/access/elite-services";
import { auditLogRecord } from "@/server/admin/audit";
import { eliteIntakeEnabled } from "@/server/elite/intake";

export const eliteServicesEnabled = () => eliteIntakeEnabled() && process.env.DENA_ELITE_SERVICES_ENABLED === "1";
const uuid = z.uuid();
export const adminServiceCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create"), category: z.enum(eliteServiceCategories),
    title: z.string().trim().min(1).max(100), description: z.string().trim().min(1).max(800) }).strict(),
  z.object({ action: z.enum(["publish", "close"]), offerId: uuid }).strict(),
  z.object({ action: z.literal("review"), requestId: uuid, decision: z.enum(["reviewed", "declined"]) }).strict(),
]);
export const memberServiceCommand = z.object({ offerId: uuid }).strict();
export class EliteServiceError extends Error {
  constructor(readonly status: 403 | 404 | 409) { super("Elite service unavailable"); }
}

export type EliteServiceTx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
function requireEnabled() {
  if (!eliteServicesEnabled()) throw new EliteServiceError(404);
}
export function activeEliteRole(tx: EliteServiceTx, userId: string, role: "student" | "admin") {
  return tx.select({ id: memberships.id }).from(memberships).where(and(
    eq(memberships.userId, userId), eq(memberships.role, role), eq(memberships.status, "active"),
  )).limit(1).for("share");
}
export async function approvedEliteMember(tx: EliteServiceTx, userId: string) {
  const [active] = await activeEliteRole(tx, userId, "student");
  if (!active) return null;
  const [application] = await tx.select({ id: denaEliteIntake.id }).from(denaEliteIntake).where(and(
    eq(denaEliteIntake.studentUserId, userId), eq(denaEliteIntake.status, "approved"),
  )).limit(1).for("share");
  return application ?? null;
}
const pageSize = 20;
const knownCursor = (cursor: string | undefined) => cursor && uuid.safeParse(cursor).success ? cursor : null;
function pageOf<T extends { id: string }>(rows: T[]) {
  const items = rows.slice(0, pageSize);
  return { items, next: rows.length > pageSize ? items[pageSize - 1].id : null };
}

export async function listMemberEliteServices(userId: string, category: EliteServiceCategory, cursor?: string) {
  requireEnabled();
  return getDb().transaction(async (tx) => {
    const member = await approvedEliteMember(tx, userId);
    if (!member) return null;
    const before = knownCursor(cursor);
    const rows = await tx.select({
      id: offers.id, title: offers.title, description: offers.description, published: offers.published,
      requestId: requests.id, status: requests.status,
    }).from(offers).leftJoin(requests, and(eq(requests.offerId, offers.id), eq(requests.applicationId, member.id)))
      .where(and(eq(offers.category, category), or(eq(offers.published, true), eq(requests.applicationId, member.id)),
        before ? lt(offers.id, before) : undefined)).orderBy(desc(offers.id)).limit(pageSize + 1);
    return pageOf(rows);
  });
}

export async function requestEliteService(userId: string, offerId: string) {
  requireEnabled();
  return getDb().transaction(async (tx) => {
    const member = await approvedEliteMember(tx, userId);
    if (!member) throw new EliteServiceError(403);
    const [offer] = await tx.select({ id: offers.id }).from(offers)
      .where(and(eq(offers.id, offerId), eq(offers.published, true))).limit(1).for("share");
    if (!offer) throw new EliteServiceError(404);
    const projection = { id: requests.id, status: requests.status };
    const [created] = await tx.insert(requests).values({ offerId: offer.id, applicationId: member.id })
      .onConflictDoNothing({ target: [requests.applicationId, requests.offerId] }).returning(projection);
    if (created) return { request: created, created: true };
    const [existing] = await tx.select(projection).from(requests).where(and(
      eq(requests.offerId, offer.id), eq(requests.applicationId, member.id),
    )).limit(1);
    if (!existing) throw new EliteServiceError(409);
    return { request: existing, created: false };
  });
}

export async function listAdminEliteServices(userId: string, cursor?: string) {
  requireEnabled();
  return getDb().transaction(async (tx) => {
    const [admin] = await activeEliteRole(tx, userId, "admin");
    if (!admin) return null;
    const before = knownCursor(cursor);
    const catalogue = await tx.select({ id: offers.id, category: offers.category, title: offers.title,
      description: offers.description, published: offers.published }).from(offers)
      .where(before ? lt(offers.id, before) : undefined).orderBy(desc(offers.id)).limit(pageSize + 1);
    const eligible = tx.select({ id: memberships.id }).from(memberships).where(and(
      eq(memberships.userId, denaEliteIntake.studentUserId), eq(memberships.role, "student"), eq(memberships.status, "active"),
    ));
    const queue = await tx.select({ id: requests.id, title: offers.title, category: offers.category,
      submittedAt: requests.submittedAt }).from(requests)
      .innerJoin(offers, eq(offers.id, requests.offerId))
      .innerJoin(denaEliteIntake, eq(denaEliteIntake.id, requests.applicationId))
      .where(and(eq(requests.status, "submitted"), eq(denaEliteIntake.status, "approved"),
        ne(denaEliteIntake.studentUserId, userId), exists(eligible)))
      .orderBy(asc(requests.submittedAt), asc(requests.id)).limit(50);
    return { ...pageOf(catalogue), queue };
  });
}

export async function administerEliteServices(userId: string, command: z.infer<typeof adminServiceCommand>) {
  requireEnabled();
  return getDb().transaction(async (tx) => {
    const [admin] = await activeEliteRole(tx, userId, "admin");
    if (!admin) throw new EliteServiceError(403);
    if (command.action === "create") {
      const [offer] = await tx.insert(offers).values({
        category: command.category, title: command.title, description: command.description, createdBy: userId,
      }).returning({ id: offers.id });
      await tx.insert(auditLogs).values(auditLogRecord({ actorId: userId, actorRole: "admin",
        entityId: offer.id, entityType: "ELITE_CLUB_SERVICE", action: "elite.service.created" }));
      return { id: offer.id, created: true };
    }
    if (command.action === "review") {
      const [request] = await tx.select({ id: requests.id, studentId: denaEliteIntake.studentUserId,
        applicationId: requests.applicationId }).from(requests)
        .innerJoin(denaEliteIntake, eq(denaEliteIntake.id, requests.applicationId))
        .where(eq(requests.id, command.requestId)).limit(1);
      if (!request) throw new EliteServiceError(404);
      if (request.studentId === userId) throw new EliteServiceError(403);
      const member = await approvedEliteMember(tx, request.studentId);
      if (!member || member.id !== request.applicationId) throw new EliteServiceError(409);
      const [reviewed] = await tx.update(requests).set({ status: command.decision, reviewedBy: userId,
        reviewedAt: sql`greatest(now(), ${requests.submittedAt})` })
        .where(and(eq(requests.id, request.id), eq(requests.status, "submitted"))).returning({ id: requests.id });
      if (!reviewed) throw new EliteServiceError(409);
      await tx.insert(auditLogs).values(auditLogRecord({ actorId: userId, actorRole: "admin",
        entityId: reviewed.id, entityType: "ELITE_CLUB_SERVICE_REQUEST",
        action: command.decision === "reviewed" ? "elite.service.request_reviewed" : "elite.service.request_declined" }));
      return reviewed;
    }
    const published = command.action === "publish";
    const [offer] = await tx.update(offers).set({ published })
      .where(and(eq(offers.id, command.offerId), ne(offers.published, published))).returning({ id: offers.id });
    if (!offer) throw new EliteServiceError(409);
    await tx.insert(auditLogs).values(auditLogRecord({ actorId: userId, actorRole: "admin",
      entityId: offer.id, entityType: "ELITE_CLUB_SERVICE", action: published ? "elite.service.published" : "elite.service.closed" }));
    return offer;
  });
}

import { and, asc, desc, eq, exists, inArray, isNotNull, isNull, ne, notExists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDb } from "@/db";
import {
  auditLogs, counselingCaseAssignments as assignments, educatorInstituteAffiliations as affiliations,
  independentEducatorProfiles as profiles, instituteServiceCalls as calls, instituteServiceOrders as orders,
  memberships, roleApplications, user, verifiedEntities,
} from "@/db/schema";
import { auditLogRecord } from "@/server/admin/audit";

type Db = Pick<ReturnType<typeof getDb>, "select">;
export const counselingCasesEnabled = () => process.env.DENA_COUNSELING_CASES_ENABLED === "1";
export const changeCounselingCaseAssignment = z.object({
  affiliationId: z.uuid().nullable(), expectedAssignmentId: z.uuid().nullable(),
}).strict();
type AssignmentChange = z.infer<typeof changeCounselingCaseAssignment>;

const counselingCategories = ["consultation", "career_guidance"];
const activeCase = and(inArray(orders.categorySnapshot, counselingCategories), ne(orders.status, "cancelled"));
export class CounselingCaseError extends Error {
  constructor(readonly status: 404 | 409) { super("Counseling case unavailable"); }
}

/** Existing approved institute applications create the verified office and
 * its original active manager account. Ordinary institute membership does
 * not authorize case grants; historical offices without provenance fail closed. */
function managerScope(db: Db, actor: string) {
  return db.select({ id: verifiedEntities.id }).from(roleApplications)
    .innerJoin(verifiedEntities, and(eq(verifiedEntities.id, roleApplications.assignedScopeId),
      eq(verifiedEntities.role, "institute")))
    .innerJoin(memberships, and(eq(memberships.instituteId, verifiedEntities.id),
      eq(memberships.userId, actor), eq(memberships.role, "institute"), eq(memberships.status, "active")))
    .where(and(eq(roleApplications.userId, actor), eq(roleApplications.requestedRole, "institute"),
      eq(roleApplications.status, "approved"))).limit(1);
}

export async function counselingManagerPageScope(actor: string, orderIds: readonly string[]) {
  const db = getDb();
  const [office] = await managerScope(db, actor);
  if (!office) return null;
  if (!orderIds.length) return new Set<string>();
  const rows = await db.select({ id: orders.id }).from(orders).where(and(
    inArray(orders.id, orderIds), eq(orders.instituteId, office.id), activeCase,
  ));
  return new Set(rows.map(({ id }) => id));
}

// A scope-limited counselor is an approved independent collaborator, not an
// already broad operator for the same office. Revoked or suspended rows must
// never remain selectable or readable just because a historical grant exists.
function noBroadInstituteAccess(db: Db) {
  const officeStaff = alias(memberships, "counseling_office_staff");
  return notExists(db.select({ id: officeStaff.id }).from(officeStaff).where(and(
    eq(officeStaff.userId, profiles.userId), eq(officeStaff.instituteId, affiliations.instituteId),
    eq(officeStaff.role, "institute"), eq(officeStaff.status, "active"),
  )));
}
const activeAffiliation = and(eq(affiliations.status, "approved"), isNull(affiliations.endedAt));
const activeEducator = and(eq(memberships.userId, profiles.userId), eq(memberships.role, "student"),
  eq(memberships.status, "active"));
const verifiedAccount = and(eq(user.id, profiles.userId), eq(user.phoneNumberVerified, true), isNotNull(user.phoneNumber));
function eligibleAffiliates(db: Db, instituteId: string, managerUserId: string, affiliationId?: string) {
  return db.select({ id: affiliations.id, name: profiles.displayName }).from(affiliations)
    .innerJoin(profiles, eq(profiles.id, affiliations.educatorProfileId))
    .innerJoin(user, verifiedAccount).innerJoin(memberships, activeEducator)
    .where(and(eq(affiliations.instituteId, instituteId), activeAffiliation, ne(profiles.userId, managerUserId),
      noBroadInstituteAccess(db), affiliationId ? eq(affiliations.id, affiliationId) : undefined));
}

export async function getCounselingCaseForManager(manager: string, orderId: string) {
  return getDb().transaction(async (tx) => {
    const [office] = await managerScope(tx, manager).for("share");
    if (!office) return null;
    const [order] = await tx.select({ id: orders.id, title: orders.serviceTitleSnapshot }).from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.instituteId, office.id), activeCase)).limit(1).for("share");
    if (!order) return null;
    const current = await tx.select({ id: assignments.id, affiliationId: assignments.affiliationId }).from(assignments)
      .where(and(eq(assignments.orderId, order.id), eq(assignments.instituteId, office.id),
        isNull(assignments.endedAt))).limit(1);
    const candidates = await eligibleAffiliates(tx, office.id, manager)
      .orderBy(asc(profiles.displayName), asc(affiliations.id)).limit(100);
    return { order, assignment: current[0] ?? null, candidates };
  });
}

export async function changeCounselingCase(manager: string, orderId: string,
  { affiliationId, expectedAssignmentId }: AssignmentChange) {
  return getDb().transaction(async (tx) => {
    const [office] = await managerScope(tx, manager).for("share");
    if (!office) throw new CounselingCaseError(404);
    const [order] = await tx.select({ id: orders.id }).from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.instituteId, office.id), activeCase)).limit(1).for("update");
    if (!order) throw new CounselingCaseError(404);
    const [current] = await tx.select({ id: assignments.id, affiliationId: assignments.affiliationId })
      .from(assignments).where(and(eq(assignments.orderId, order.id), eq(assignments.instituteId, office.id),
        isNull(assignments.endedAt))).limit(1).for("update");
    if ((current?.id ?? null) !== expectedAssignmentId) throw new CounselingCaseError(409);
    if (affiliationId) {
      const [eligible] = await eligibleAffiliates(tx, office.id, manager, affiliationId).limit(1).for("share");
      if (!eligible) throw new CounselingCaseError(404);
      if (current?.affiliationId === affiliationId) return { assignmentId: current.id };
    }
    if (current) {
      await tx.update(assignments).set({ endedByUserId: manager,
        endedAt: sql`greatest(now(), ${assignments.assignedAt})` }).where(eq(assignments.id, current.id));
      await tx.insert(auditLogs).values(auditLogRecord({
        actorId: manager, actorRole: "institute", action: "institute.counseling_case.assignment_ended",
        entityType: "SERVICE_ORDER", entityId: order.id,
      }));
    }
    if (!affiliationId) return { assignmentId: null };
    const [created] = await tx.insert(assignments).values({
      orderId: order.id, instituteId: office.id, affiliationId, assignedByUserId: manager,
    }).returning({ id: assignments.id });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: manager, actorRole: "institute", action: "institute.counseling_case.assigned",
      entityType: "SERVICE_ORDER", entityId: order.id,
    }));
    return { assignmentId: created.id };
  });
}

function ownDeskCases(db: Db, actor: string) {
  return db.select({
    id: assignments.id, orderId: sql<string>`${orders.id}`.as("counseling_order_id"), instituteName: verifiedEntities.name,
    title: orders.serviceTitleSnapshot, assignedAt: assignments.assignedAt,
    scheduledAt: calls.scheduledAt,
  }).from(assignments)
    .innerJoin(orders, and(eq(orders.id, assignments.orderId), eq(orders.instituteId, assignments.instituteId), activeCase))
    .innerJoin(affiliations, and(eq(affiliations.id, assignments.affiliationId),
      eq(affiliations.instituteId, assignments.instituteId), activeAffiliation))
    .innerJoin(verifiedEntities, and(eq(verifiedEntities.id, assignments.instituteId), eq(verifiedEntities.role, "institute")))
    .innerJoin(profiles, and(eq(profiles.id, affiliations.educatorProfileId), eq(profiles.userId, actor)))
    .innerJoin(user, verifiedAccount).innerJoin(memberships, activeEducator)
    // Show an existing appointment only when recorded payment and consent gates
    // are met; this is not admission to a call and no token is issued.
    .leftJoin(calls, and(eq(calls.serviceOrderId, orders.id), inArray(calls.status, ["scheduled", "started"]),
      eq(orders.status, "paid"), isNotNull(orders.paidAt),
      or(eq(orders.guardianConsentRequired, false), isNotNull(orders.guardianConsentConfirmedAt))))
    .where(and(isNull(assignments.endedAt), noBroadInstituteAccess(db)));
}

export async function listOwnCounselingCases(actor: string, before?: string) {
  const db = getDb();
  const own = ownDeskCases(db, actor).as("authorized_counseling_cases");
  const anchor = ownDeskCases(db, actor).as("authorized_counseling_cursor");
  const condition = before ? exists(db.select({ id: anchor.id }).from(anchor).where(and(
    eq(anchor.id, before), sql`(${own.assignedAt}, ${own.id}) < (${anchor.assignedAt}, ${anchor.id})`,
  ))) : undefined;
  const rows = await db.select().from(own).where(condition).orderBy(desc(own.assignedAt), desc(own.id)).limit(51);
  const items = rows.slice(0, 50);
  return { items, next: rows.length > 50 ? items.at(-1)?.id ?? null : null };
}

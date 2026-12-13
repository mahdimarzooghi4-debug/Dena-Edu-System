import { and, count, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { getDb } from "../../db";
import { auditLogs, instituteServiceOrders, memberships, verifiedEntities } from "../../db/schema";
import { auditLogRecord } from "../admin/audit";
import { getInstituteScopes } from "./scopes";
import { addRecordedServiceTimeBalances } from "./service-time-quota";
import { addInstituteServiceCallSchedules } from "./service-calls";

export const instituteServiceOrderStatuses = [
  "awaiting_guardian_consent", "awaiting_payment", "paid", "cancelled",
] as const;
export type InstituteServiceOrderStatus = typeof instituteServiceOrderStatuses[number];

export const instituteServiceOrderCategories = [
  "consultation", "career_guidance", "assessment", "support", "other", "private_tutoring",
] as const;
export type InstituteServiceOrderCategory = typeof instituteServiceOrderCategories[number];
export const instituteServiceOrderPageSize = 30;

export const instituteServiceOrderPageSchema = z.object({
  status: z.enum(instituteServiceOrderStatuses).optional(),
  category: z.enum(instituteServiceOrderCategories).optional(),
  before: z.string().uuid().optional(),
}).strict();
type InstituteServiceOrderPage = z.infer<typeof instituteServiceOrderPageSchema>;

export function summarizeInstituteServiceOrderStatuses(
  rows: readonly { status: InstituteServiceOrderStatus; total: number }[],
) {
  return Object.fromEntries(instituteServiceOrderStatuses.map((status) => [
    status, rows.find((row) => row.status === status)?.total ?? 0,
  ])) as Record<InstituteServiceOrderStatus, number>;
}

export class InstituteServiceOrderError extends Error {
  constructor(readonly kind: "reviewer_unavailable" | "order_unavailable" | "consent_not_required") {
    super(kind);
  }
}

/** Institute-facing order inbox. It deliberately excludes student identity and
 * only returns immutable order snapshots for institutes the actor belongs to. */
export async function getInstituteServiceOrders(userId: string, page?: InstituteServiceOrderPage) {
  const scopes = await getInstituteScopes(userId);
  if (!scopes.length) return {
    institutes: [], orders: [], nextCursor: null,
    summary: { total: 0, statuses: summarizeInstituteServiceOrderStatuses([]) },
  };
  const instituteIds = scopes.map((scope) => scope.id);
  const db = getDb();
  const scopeFilter = inArray(instituteServiceOrders.instituteId, instituteIds);
  const anchor = alias(instituteServiceOrders, "order_cursor");
  const afterAnchor = page?.before ? exists(db.select({ id: anchor.id }).from(anchor).where(and(
    eq(anchor.id, page.before),
    inArray(anchor.instituteId, instituteIds),
    sql`(${instituteServiceOrders.createdAt}, ${instituteServiceOrders.id}) < (${anchor.createdAt}, ${anchor.id})`,
  ))) : undefined;
  const [orders, statusRows] = await Promise.all([
    db.select({
      id: instituteServiceOrders.id,
      title: instituteServiceOrders.serviceTitleSnapshot,
      category: instituteServiceOrders.categorySnapshot,
      priceToman: instituteServiceOrders.priceToman,
      includedMinutes: instituteServiceOrders.includedMinutes,
      validityDays: instituteServiceOrders.validityDays,
      guardianConsentRequired: instituteServiceOrders.guardianConsentRequired,
      guardianConsentConfirmedAt: instituteServiceOrders.guardianConsentConfirmedAt,
      status: instituteServiceOrders.status,
      createdAt: instituteServiceOrders.createdAt,
    }).from(instituteServiceOrders)
      .where(and(
        scopeFilter,
        page?.status ? eq(instituteServiceOrders.status, page.status) : undefined,
        page?.category ? eq(instituteServiceOrders.categorySnapshot, page.category) : undefined,
        // Compare in PostgreSQL at full timestamp precision; out-of-scope
        // or missing anchor yields no rows, not a cursor into another tenant.
        afterAnchor,
      ))
      .orderBy(desc(instituteServiceOrders.createdAt), desc(instituteServiceOrders.id))
      .limit(page ? instituteServiceOrderPageSize + 1 : 200),
    db.select({
      status: instituteServiceOrders.status,
      total: count(),
    }).from(instituteServiceOrders)
      .where(scopeFilter)
      .groupBy(instituteServiceOrders.status),
  ]);
  const statuses = summarizeInstituteServiceOrderStatuses(statusRows);
  const visibleOrders = page ? orders.slice(0, instituteServiceOrderPageSize) : orders;
  const nextCursor = page && orders.length > instituteServiceOrderPageSize ? visibleOrders.at(-1)!.id : null;
  const ordersWithBalances = await addRecordedServiceTimeBalances(visibleOrders);
  return {
    institutes: scopes, orders: await addInstituteServiceCallSchedules(ordersWithBalances), nextCursor,
    summary: {
      total: Object.values(statuses).reduce((total, value) => total + value, 0),
      statuses,
    },
  };
}

/** Records the institute's attestation that consent was obtained for this
 * specific service order. It never marks payment as captured. */
export async function confirmInstituteServiceOrderGuardianConsent(
  userId: string, orderId: string,
) {
  return getDb().transaction(async (tx) => {
    const scopes = await tx.select({ instituteId: memberships.instituteId })
      .from(memberships).innerJoin(verifiedEntities, and(
        eq(verifiedEntities.id, memberships.instituteId),
        eq(verifiedEntities.role, "institute"),
      )).where(and(
        eq(memberships.userId, userId),
        eq(memberships.role, "institute"),
        eq(memberships.status, "active"),
      ));
    const instituteIds = scopes.flatMap((scope) => scope.instituteId ? [scope.instituteId] : []);
    if (!instituteIds.length) throw new InstituteServiceOrderError("reviewer_unavailable");

    const [order] = await tx.select({
      id: instituteServiceOrders.id,
      instituteId: instituteServiceOrders.instituteId,
      guardianConsentRequired: instituteServiceOrders.guardianConsentRequired,
      guardianConsentConfirmedAt: instituteServiceOrders.guardianConsentConfirmedAt,
      guardianConsentConfirmedByUserId: instituteServiceOrders.guardianConsentConfirmedByUserId,
      status: instituteServiceOrders.status,
    }).from(instituteServiceOrders).where(and(
      eq(instituteServiceOrders.id, orderId),
      inArray(instituteServiceOrders.instituteId, instituteIds),
    )).limit(1).for("update");
    if (!order) throw new InstituteServiceOrderError("order_unavailable");
    if (!order.guardianConsentRequired) {
      throw new InstituteServiceOrderError("consent_not_required");
    }
    if (order.guardianConsentConfirmedAt && order.guardianConsentConfirmedByUserId) {
      return { id: order.id, status: order.status, duplicate: true };
    }
    if (order.status !== "awaiting_guardian_consent") {
      throw new InstituteServiceOrderError("order_unavailable");
    }

    const confirmedAt = new Date();
    await tx.update(instituteServiceOrders).set({
      guardianConsentConfirmedAt: confirmedAt,
      guardianConsentConfirmedByUserId: userId,
      status: "awaiting_payment",
      updatedAt: confirmedAt,
    }).where(eq(instituteServiceOrders.id, order.id));
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: userId,
      actorRole: "institute",
      action: "institute.service_order.guardian_consent_confirmed",
      entityType: "SERVICE_ORDER",
      entityId: order.id,
    }));
    return { id: order.id, status: "awaiting_payment" as const, duplicate: false };
  });
}

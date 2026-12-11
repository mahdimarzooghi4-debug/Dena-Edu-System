import { and, desc, eq, inArray,sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../../db";
import {
  auditLogs, instituteServiceCatalog, instituteServiceOrders, memberships, verifiedEntities,
} from "../../db/schema";
import { auditLogRecord } from "../admin/audit";
import { calculateInstituteServiceGrossSplit } from "../institute/services";
import { addRecordedServiceTimeBalances } from "../institute/service-time-quota";
import { addInstituteServiceCallSchedules } from "../institute/service-calls";

export const createServiceOrderInput = z.object({
  serviceId: z.uuid(),
  idempotencyKey: z.uuid(),
}).strict();

export class StudentServiceOrderError extends Error {
  constructor(readonly kind:
    "student_unavailable" | "service_unavailable" | "order_unavailable" |
    "order_pending_exists" | "idempotency_conflict") { super(kind); }
}

export async function getStudentServiceOrders(studentUserId: string, orderId?: string, serviceId?: string) {
  const db = getDb();
  const [activeStudent] = await db.select({ id: memberships.id }).from(memberships)
    .where(and(eq(memberships.userId, studentUserId), eq(memberships.role, "student"),
      eq(memberships.status, "active"))).limit(1);
  if (!activeStudent) return [];
  const orders = await db.select({
    id: instituteServiceOrders.id,
    serviceId: instituteServiceOrders.serviceId,
    instituteName: verifiedEntities.name,
    title: instituteServiceOrders.serviceTitleSnapshot,
    priceToman: instituteServiceOrders.priceToman,
    includedMinutes: instituteServiceOrders.includedMinutes,
    validityDays: instituteServiceOrders.validityDays,
    status: instituteServiceOrders.status,
    guardianConsentRequired: instituteServiceOrders.guardianConsentRequired,
    guardianConsentConfirmedAt: instituteServiceOrders.guardianConsentConfirmedAt,
    createdAt: instituteServiceOrders.createdAt,
  }).from(instituteServiceOrders).innerJoin(verifiedEntities, and(
    eq(verifiedEntities.id, instituteServiceOrders.instituteId),
    eq(verifiedEntities.role, "institute"),
  )).where(and(eq(instituteServiceOrders.studentUserId, studentUserId),
    orderId ? eq(instituteServiceOrders.id, orderId) : undefined,
    serviceId ? eq(instituteServiceOrders.serviceId, serviceId) : undefined,
    sql<boolean>`exists (select 1 from ${memberships}
      where ${memberships.userId} = ${studentUserId}
        and ${memberships.role} = 'student' and ${memberships.status} = 'active')`,
  )).orderBy(desc(instituteServiceOrders.createdAt), desc(instituteServiceOrders.id)).limit(orderId || serviceId ? 1 : 100);
  const result = await addInstituteServiceCallSchedules(await addRecordedServiceTimeBalances(orders));
  const [stillActive] = await db.select({ id: memberships.id }).from(memberships)
    .where(and(eq(memberships.userId, studentUserId), eq(memberships.role, "student"),
      eq(memberships.status, "active"))).limit(1);
  return stillActive ? result : [];
}

export async function getStudentServiceOrder(studentUserId: string, orderId: string) {
  const [order] = await getStudentServiceOrders(studentUserId, orderId);
  return order ?? null;
}

export async function getLatestStudentServiceOrder(studentUserId: string, serviceId: string) {
  const [order] = await getStudentServiceOrders(studentUserId, undefined, serviceId);
  return order ?? null;
}

export async function createStudentServiceOrder(
  studentUserId: string, input: z.infer<typeof createServiceOrderInput>,
) {
  const parsed = createServiceOrderInput.parse(input);
  return getDb().transaction(async (tx) => {
    const [activeStudent] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, studentUserId), eq(memberships.role, "student"),
        eq(memberships.status, "active"))).limit(1).for("update");
    if (!activeStudent) throw new StudentServiceOrderError("student_unavailable");

    const [existingByKey] = await tx.select({ id: instituteServiceOrders.id,
      serviceId: instituteServiceOrders.serviceId, status: instituteServiceOrders.status,
    }).from(instituteServiceOrders).where(and(
      eq(instituteServiceOrders.studentUserId, studentUserId),
      eq(instituteServiceOrders.idempotencyKey, parsed.idempotencyKey),
    )).limit(1).for("update");
    if (existingByKey) {
      if (existingByKey.serviceId !== parsed.serviceId) throw new StudentServiceOrderError("idempotency_conflict");
      return { id: existingByKey.id, status: existingByKey.status, duplicate: true };
    }

    const [service] = await tx.select({
      id: instituteServiceCatalog.id,
      instituteId: instituteServiceCatalog.instituteId,
      title: instituteServiceCatalog.title,
      category: instituteServiceCatalog.category,
      priceToman: instituteServiceCatalog.priceToman,
      includedMinutes: instituteServiceCatalog.includedMinutes,
      validityDays: instituteServiceCatalog.validityDays,
      guardianConsentRequired: instituteServiceCatalog.guardianConsentRequired,
    }).from(instituteServiceCatalog).innerJoin(verifiedEntities, and(
      eq(verifiedEntities.id, instituteServiceCatalog.instituteId),
      eq(verifiedEntities.role, "institute"),
    )).where(and(
      eq(instituteServiceCatalog.id, parsed.serviceId),
      eq(instituteServiceCatalog.status, "active"),
    )).limit(1).for("update");
    if (!service) throw new StudentServiceOrderError("service_unavailable");

    const [pendingOrder] = await tx.select({ id: instituteServiceOrders.id })
      .from(instituteServiceOrders).where(and(
        eq(instituteServiceOrders.studentUserId, studentUserId),
        eq(instituteServiceOrders.serviceId, service.id),
        inArray(instituteServiceOrders.status, ["awaiting_guardian_consent", "awaiting_payment"]),
      )).limit(1).for("update");
    if (pendingOrder) throw new StudentServiceOrderError("order_pending_exists");

    const bindings=await tx.execute(sql`SELECT b.contract_id,
      (c.institute_id=${service.instituteId}::uuid AND c.status='approved' AND c.withdrawn_at IS NULL
        AND d.status='active' AND d.activated_at<=now()
        AND d.proposed_start<=(now() AT TIME ZONE 'Asia/Tehran')::date
        AND (d.proposed_end IS NULL OR d.proposed_end>=(now() AT TIME ZONE 'Asia/Tehran')::date)) AS usable
      FROM dena_provider_service_contracts b JOIN dena_provider_compensation_drafts d ON d.id=b.contract_id
      JOIN dena_provider_institute_collaborations c ON c.id=d.collaboration_id
      WHERE b.service_id=${service.id}::uuid FOR SHARE OF b,d,c`);
    const binding=bindings[0] as {contract_id:string;usable:boolean}|undefined;
    if(binding&&!binding.usable) throw new StudentServiceOrderError("service_unavailable");
    const split = calculateInstituteServiceGrossSplit(service.priceToman);
    const status = service.guardianConsentRequired
      ? "awaiting_guardian_consent" as const
      : "awaiting_payment" as const;
    const [order] = await tx.insert(instituteServiceOrders).values({
      idempotencyKey: parsed.idempotencyKey,
      studentUserId,
      serviceId: service.id,
      providerContractId: binding?.contract_id??null,
      instituteId: service.instituteId,
      serviceTitleSnapshot: service.title,
      categorySnapshot: service.category,
      priceToman: service.priceToman,
      grossRials: split.grossRials,
      denaShareRials: split.denaShareRials,
      instituteShareRials: split.instituteShareBeforeGatewayFeeRials,
      includedMinutes: service.includedMinutes,
      validityDays: service.validityDays,
      guardianConsentRequired: service.guardianConsentRequired,
      status,
    }).returning({ id: instituteServiceOrders.id, status: instituteServiceOrders.status });
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: studentUserId, actorRole: "student", action: "student.service_order.created",
      entityType: "SERVICE_ORDER", entityId: order!.id,
    }));
    return { ...order!, duplicate: false };
  });
}

export async function cancelStudentServiceOrder(studentUserId: string, orderId: string) {
  return getDb().transaction(async (tx) => {
    const [activeStudent] = await tx.select({ id: memberships.id }).from(memberships)
      .where(and(eq(memberships.userId, studentUserId), eq(memberships.role, "student"),
        eq(memberships.status, "active"))).limit(1).for("share");
    if (!activeStudent) throw new StudentServiceOrderError("student_unavailable");
    const [order] = await tx.select({
      id: instituteServiceOrders.id,
      status: instituteServiceOrders.status,
    }).from(instituteServiceOrders).where(and(
      eq(instituteServiceOrders.id, orderId),
      eq(instituteServiceOrders.studentUserId, studentUserId),
    )).limit(1).for("update");
    if (!order) throw new StudentServiceOrderError("order_unavailable");
    if (order.status === "cancelled") return { id: order.id, status: order.status, duplicate: true };
    if (order.status !== "awaiting_guardian_consent" && order.status !== "awaiting_payment") {
      throw new StudentServiceOrderError("order_unavailable");
    }
    await tx.update(instituteServiceOrders).set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(instituteServiceOrders.id, order.id));
    await tx.insert(auditLogs).values(auditLogRecord({
      actorId: studentUserId, actorRole: "student", action: "student.service_order.cancelled",
      entityType: "SERVICE_ORDER", entityId: order.id,
    }));
    return { id: order.id, status: "cancelled" as const, duplicate: false };
  });
}

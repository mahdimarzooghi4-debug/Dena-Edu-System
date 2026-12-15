import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs, memberships, organizationCourseReportAssignments as assignments } from "@/db/schema";

type AssignmentAction = { action: "assign"; organizationId: string; courseId: string }
  | { action: "revoke"; assignmentId: string };

export async function changeOrganizationCourseReportAssignment(actorId: string, command: AssignmentAction) {
  return getDb().transaction(async (tx) => {
    const [admin] = await tx.execute(sql`
      SELECT id FROM ${memberships}
      WHERE user_id = ${actorId} AND role = 'admin' AND status = 'active' LIMIT 1 FOR SHARE
    `);
    if (!admin) return null;
    const record = command.action === "assign"
      ? await (async () => {
        const [scope] = await tx.execute(sql`
          SELECT org.id FROM dena_verified_entities org CROSS JOIN dena_courses c
          WHERE org.id = ${command.organizationId} AND org.role = 'organization'
            AND c.id = ${command.courseId} AND c.publication_status = 'published'
          FOR SHARE OF org, c
        `);
        if (!scope) return null;
        const [created] = await tx.execute<{ id: string }>(sql`
          INSERT INTO ${assignments} (organization_id, course_id, assigned_by_user_id)
          VALUES (${command.organizationId}, ${command.courseId}, ${actorId})
          ON CONFLICT (organization_id, course_id) WHERE revoked_at IS NULL DO NOTHING RETURNING id
        `);
        if (created) return { id: created.id, changed: true };
        const [existing] = await tx.execute<{ id: string }>(sql`
          SELECT id FROM ${assignments}
          WHERE organization_id = ${command.organizationId} AND course_id = ${command.courseId}
            AND revoked_at IS NULL FOR SHARE
        `);
        return existing ? { id: existing.id, changed: false } : null;
      })()
      : await (async () => {
        const [revoked] = await tx.execute<{ id: string }>(sql`
          UPDATE ${assignments} SET revoked_at = clock_timestamp(), revoked_by_user_id = ${actorId}
          WHERE id = ${command.assignmentId} AND revoked_at IS NULL RETURNING id
        `);
        if (revoked) return { id: revoked.id, changed: true };
        const [existing] = await tx.execute<{ id: string }>(sql`
          SELECT id FROM ${assignments} WHERE id = ${command.assignmentId} AND revoked_at IS NOT NULL
        `);
        return existing ? { id: existing.id, changed: false } : null;
      })();
    if (record?.changed) {
      await tx.insert(auditLogs).values({
        actorId, actorRole: "admin", entityType: "SYSTEM", entityId: record.id,
        action: command.action === "assign" ? "organization.course_report.assigned" : "organization.course_report.revoked",
      });
    }
    return record ? { id: record.id } : null;
  });
}

/** No learner tables or grades are read here. */
export function getOrganizationAssignedCourseTitles(actorId: string) {
  return getDb().execute<{ title: string }>(sql`
    SELECT c.title FROM ${assignments} a
    JOIN dena_courses c ON c.id = a.course_id AND c.publication_status = 'published'
    JOIN dena_verified_entities org ON org.id = a.organization_id AND org.role = 'organization'
    WHERE a.revoked_at IS NULL AND EXISTS (
      SELECT 1 FROM ${memberships} m WHERE m.user_id = ${actorId}
      AND m.role = 'organization' AND m.status = 'active' AND m.organization_id = a.organization_id
    )
    GROUP BY c.id ORDER BY c.title, c.id LIMIT 100
  `);
}

export function listOrganizationCourseReportAssignments(actorId: string) {
  return getDb().execute<{ id: string; organization_name: string; course_title: string; revoked: boolean }>(sql`
    SELECT a.id, org.name AS organization_name, c.title AS course_title, a.revoked_at IS NOT NULL AS revoked
    FROM ${assignments} a
    JOIN dena_verified_entities org ON org.id = a.organization_id AND org.role = 'organization'
    JOIN dena_courses c ON c.id = a.course_id
    WHERE EXISTS (SELECT 1 FROM ${memberships} m
      WHERE m.user_id = ${actorId} AND m.role = 'admin' AND m.status = 'active')
    ORDER BY a.assigned_at DESC, a.id DESC LIMIT 50
  `);
}

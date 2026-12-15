import { sql } from "drizzle-orm";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { memberships } from "@/db/schema";
import { getServerAccessContext } from "@/server/access/actor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };
const input = z.object({
  status: z.enum(["requested", "approved", "revoked"]).optional(),
  before: z.uuid().optional(),
});

export async function GET(request: NextRequest) {
  const actor = await getServerAccessContext();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: noStore });
  if (!actor.memberships.some((membership) => membership.role === "institute")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: noStore });
  }
  const query = request.nextUrl.searchParams;
  const parsed = input.safeParse({
    status: query.get("status") ?? undefined, before: query.get("before") ?? undefined,
  });
  if (!parsed.success || query.getAll("status").length > 1 || query.getAll("before").length > 1) {
    return NextResponse.json({ error: "Invalid queue filters" }, { status: 400, headers: noStore });
  }
  const { status, before } = parsed.data;
  const rows = await getDb().execute<{
    courseId: string; title: string; providerId: string | null; responsibleInstituteId: string;
    supervisionStatus: "requested" | "approved" | "revoked"; requestedAt: Date;
  }>(sql`
    WITH scoped AS NOT MATERIALIZED (
      SELECT c.id, c.title, c.provider_id, c.responsible_institute_id, g.status, g.requested_at
      FROM dena_supervision_grants g
      JOIN dena_courses c ON c.id = g.course_id AND c.responsible_institute_id = g.institute_id
        AND c.owner_type = g.owner_type
        AND c.provider_id IS NOT DISTINCT FROM g.provider_id
        AND c.independent_educator_profile_id IS NOT DISTINCT FROM g.independent_educator_profile_id
      JOIN dena_verified_entities i ON i.id = g.institute_id AND i.role = 'institute'
      WHERE EXISTS (SELECT 1 FROM ${memberships} m WHERE m.user_id = ${actor.userId}
        AND m.institute_id = i.id AND m.role = 'institute' AND m.status = 'active')
        ${status ? sql`AND g.status = ${status}` : sql``}
    )
    SELECT q.id AS "courseId", q.title, q.provider_id AS "providerId",
      q.responsible_institute_id AS "responsibleInstituteId", q.status AS "supervisionStatus",
      q.requested_at AS "requestedAt"
    FROM scoped q
    ${before ? sql`JOIN scoped pivot ON pivot.id = ${before}
      AND (q.status, q.requested_at, q.id) > (pivot.status, pivot.requested_at, pivot.id)` : sql``}
    ORDER BY q.status, q.requested_at, q.id LIMIT 51
  `);
  const courses = rows.slice(0, 50);
  return NextResponse.json({ courses, next: rows.length > 50 ? courses.at(-1)?.courseId : null }, { headers: noStore });
}

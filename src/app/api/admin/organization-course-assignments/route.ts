import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { validSameOrigin } from "@/server/access/role-application-contracts";
import { changeOrganizationCourseReportAssignment } from "@/server/organization/course-report-assignments";

export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store" };
const input = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("assign"), organizationId: z.uuid(), courseId: z.uuid() }),
  z.strictObject({ action: z.literal("revoke"), assignmentId: z.uuid() }),
]);

export async function POST(request: NextRequest) {
  const error = (status: number) => NextResponse.json({ error: "Assignment unavailable" }, { status, headers });
  if (!validSameOrigin(request.headers.get("origin"))) return error(403);
  const actor = await getServerAccessContext();
  if (!actor) return error(401);
  if (!actor.memberships.some((membership) => membership.role === "admin")) return error(403);
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(400);
  const result = await changeOrganizationCourseReportAssignment(actor.userId, parsed.data);
  return result ? NextResponse.json(result, { headers }) : error(409);
}

import { NextResponse, type NextRequest } from "next/server";
import { getServerAccessContext } from "@/server/access/actor";
import { validSameOrigin } from "@/server/access/role-application-contracts";
import { eliteScheduleResponseCommand, eliteScheduleResponsesEnabled, respondToEliteSchedule } from "@/server/elite/schedules";
import { EliteServiceError } from "@/server/elite/services";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const error = (status: number) => NextResponse.json({ error: "Request unavailable" }, { status, headers });

export async function POST(request: NextRequest) {
  if (!eliteScheduleResponsesEnabled()) return error(404);
  if (!validSameOrigin(request.headers.get("origin"))) return error(403);
  const actor = await getServerAccessContext();
  if (!actor) return error(401);
  if (!actor.memberships.some((membership) => membership.role === "student")) return error(403);
  const parsed = eliteScheduleResponseCommand.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(400);
  try {
    const event = await respondToEliteSchedule(actor.userId, parsed.data);
    return NextResponse.json({ decision: event.decision }, { headers });
  } catch (failure) {
    if (failure instanceof EliteServiceError) return error(failure.status);
    throw failure;
  }
}

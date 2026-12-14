import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { validSameOrigin } from "@/server/access/role-application-contracts";
import { eliteIntakeEnabled, EliteIntakeError, submitEliteIntake } from "@/server/elite/intake";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const error = (status: number) => NextResponse.json({ error: "Request unavailable" }, { status, headers });

export async function POST(request: NextRequest) {
  if (!eliteIntakeEnabled()) return error(404);
  if (!validSameOrigin(request.headers.get("origin"))) return error(403);
  const actor = await getServerAccessContext();
  if (!actor) return error(401);
  if (!actor.memberships.some((membership) => membership.role === "student")) return error(403);
  const parsed = z.object({}).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(400);
  try {
    const { application, created } = await submitEliteIntake(actor.userId);
    return NextResponse.json({ application }, { status: created ? 201 : 200, headers });
  } catch (failure) {
    if (failure instanceof EliteIntakeError) return error(failure.status);
    throw failure;
  }
}

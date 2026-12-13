import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { validSameOrigin } from "@/server/access/role-application-contracts";
import { eliteIntakeEnabled, EliteIntakeError, decideEliteMembership } from "@/server/elite/intake";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const error = (status: number) => NextResponse.json({ error: "Request unavailable" }, { status, headers });

export async function POST(request: NextRequest, { params }: { params: Promise<{ applicationId: string }> }) {
  if (!eliteIntakeEnabled()) return error(404);
  if (!validSameOrigin(request.headers.get("origin"))) return error(403);
  const actor = await getServerAccessContext();
  if (!actor) return error(401);
  if (!actor.memberships.some((membership) => membership.role === "admin")) return error(403);
  const { applicationId } = await params;
  if (!z.uuid().safeParse(applicationId).success) return error(404);
  const parsed = z.object({ decision: z.enum(["approved", "rejected"]) }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return error(400);
  try {
    await decideEliteMembership(actor.userId, applicationId, parsed.data.decision);
    return NextResponse.json({ status: parsed.data.decision }, { headers });
  } catch (failure) {
    if (failure instanceof EliteIntakeError) return error(failure.status);
    throw failure;
  }
}

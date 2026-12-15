import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getServerAccessContext } from "@/server/access/actor";
import { validSameOrigin } from "@/server/access/role-application-contracts";
import { readRequestTextAtMost, RequestBodyLimitError } from "@/server/http/bounded-request-body";
import {
  changeCounselingCase, changeCounselingCaseAssignment, counselingCasesEnabled, CounselingCaseError,
} from "@/server/institute/counseling-cases";

export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store, max-age=0" };
const error = (status: number) => NextResponse.json({ error: "Counseling case unavailable" }, { status, headers });

export async function POST(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  if (!counselingCasesEnabled()) return error(404);
  if (!validSameOrigin(request.headers.get("origin"))) return error(403);
  const actor = await getServerAccessContext();
  if (!actor) return error(401);
  if (!actor.memberships.some((m) => m.role === "institute")) return error(404);
  const { orderId } = await params;
  if (!z.uuid().safeParse(orderId).success) return error(404);
  let body: unknown;
  try { body = JSON.parse(await readRequestTextAtMost(request, 512)); } catch (failure) {
    return error(failure instanceof RequestBodyLimitError ? 413 : 400);
  }
  const parsed = changeCounselingCaseAssignment.safeParse(body);
  if (!parsed.success) return error(400);
  try {
    return NextResponse.json(await changeCounselingCase(actor.userId, orderId, parsed.data), { headers });
  } catch (failure) {
    if (failure instanceof CounselingCaseError) return error(failure.status);
    throw failure;
  }
}

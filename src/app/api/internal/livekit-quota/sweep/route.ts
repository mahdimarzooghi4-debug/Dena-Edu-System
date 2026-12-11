import { NextResponse } from "next/server";
import { enforceLiveKitServiceCallQuotas } from "../../../../../server/institute/livekit-usage";
import { isQuotaSweepCursor, secureServiceCallQuotaWorkerToken } from "../../../../../server/institute/service-call-quota-worker";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const noStore = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!secureServiceCallQuotaWorkerToken(request.headers.get("authorization"))) {
    return NextResponse.json({ error: "Not found" }, { status: 404, headers: noStore });
  }
  const after = request.headers.get("x-dena-quota-after");
  if (after !== null && !isQuotaSweepCursor(after)) {
    return NextResponse.json({ error: "Invalid cursor" }, { status: 400, headers: noStore });
  }
  try {
    const result = await enforceLiveKitServiceCallQuotas(undefined, after);
    // A partial page remains usable for forward progress, but is never
    // represented as a successful full sweep. The worker retries next cycle.
    return NextResponse.json(result, { status: result.failedRooms > 0 ? 503 : 200, headers: noStore });
  } catch {
    return NextResponse.json({ error: "Unavailable" }, { status: 503, headers: noStore });
  }
}

import { NextResponse } from "next/server";
import { getServerAccessContext } from "../../../../server/access/actor";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const responseHeaders = { "Cache-Control": "private, no-store" };

export async function GET() {
  let actor;
  try {
    actor = await getServerAccessContext();
  } catch {
    // When the identity store or its credentials are unavailable, fail closed.
    // Avoid returning underlying configuration or database exceptions to clients.
    return NextResponse.json({ error: "Authentication unavailable" }, {
      status: 503,
      headers: responseHeaders,
    });
  }
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, {
    status: 401, headers: responseHeaders,
  });
  return NextResponse.json({
    // Only expose the caller's own server-verified scopes; never session token.
    userId: actor.userId, memberships: actor.memberships,
  }, { headers: responseHeaders });
}

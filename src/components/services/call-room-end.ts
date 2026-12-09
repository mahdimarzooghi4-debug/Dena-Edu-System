export type CallRoomRole = "student" | "institute";

export function serviceCallEndRequest(callId: string, role: CallRoomRole) {
  const id = encodeURIComponent(callId);
  return role === "institute"
    ? { url: `/api/institute/service-calls/${id}`, body: JSON.stringify({ action: "end" }) }
    : { url: `/api/student/service-calls/${id}/end`, body: "{}" };
}

/** A local disconnect is not proof of server-side end. A generic gateway 503
 * must not be interpreted as a committed database transition. */
export function classifyCallEnd(status: number, body: unknown, callId: string):
  "confirmed" | "media_shutdown_failed" | "unconfirmed" {
  if (!body || typeof body !== "object") return "unconfirmed";
  if (status === 503 && "error" in body && body.error === "media_shutdown_failed") {
    return "media_shutdown_failed";
  }
  if (status >= 200 && status < 300 && "call" in body && body.call &&
      typeof body.call === "object" && "id" in body.call && body.call.id === callId &&
      "status" in body.call && body.call.status === "ended") return "confirmed";
  return "unconfirmed";
}

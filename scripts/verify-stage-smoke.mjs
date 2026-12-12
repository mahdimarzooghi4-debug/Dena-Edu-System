/** Read-only, anonymous smoke checks. They do not prove authenticated journeys. */
import { pathToFileURL } from "node:url";

const checks = [
  { id: "web", path: "/", status: 200, type: "text/html" },
  { id: "login", path: "/login", status: 200, type: "text/html" },
  { id: "process", path: "/api/health/live", status: 200, type: "application/json", shape: { status: "ok" } },
  { id: "database", path: "/api/health/ready", status: 200, type: "application/json", shape: { status: "ready" } },
  { id: "anonymous-access", path: "/api/access/me", status: 401, type: "application/json", shape: { error: "Unauthorized" } },
];

export function stageOrigin(value) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/" || url.hostname === "localhost" || url.hostname.endsWith(".localhost")) {
    throw new TypeError("Pass one HTTPS origin without a path, credentials or parameters.");
  }
  return url.origin;
}

export async function verifyStage(value, request = fetch) {
  const origin = stageOrigin(value);
  return Promise.all(checks.map(async ({ id, path, status, type, shape }) => {
    try {
      const result = await request(new URL(path, origin), {
        method: "GET", redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(12000),
      });
      if (result.status !== status) {
        await result.body?.cancel();
        return { id, ok: false, code: "unexpected_http_status", status: result.status };
      }
      if (!result.headers.get("content-type")?.toLowerCase().startsWith(type)) {
        await result.body?.cancel();
        return { id, ok: false, code: "unexpected_content_type" };
      }
      if (!shape) {
        await result.body?.cancel();
        return { id, ok: true };
      }
      if (!/\bno-store\b/i.test(result.headers.get("cache-control") ?? "")) {
        await result.body?.cancel();
        return { id, ok: false, code: "non_private_response_cache" };
      }
      const body = await result.json().catch(() => null);
      const keys = Object.keys(shape);
      if (!body || Object.keys(body).length !== keys.length || !keys.every(key => body[key] === shape[key])) {
        return { id, ok: false, code: "unexpected_response_shape" };
      }
      return { id, ok: true };
    } catch (error) {
      return { id, ok: false, code: error?.name === "TimeoutError" ? "timeout" : "request_failed" };
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const results = await verifyStage(process.argv[2] ?? "");
    for (const result of results) console.log(
      result.ok ? `PASS ${result.id}` : `FAIL ${result.id}: ${result.code}${result.status ? ` (${result.status})` : ""}`,
    );
    console.log("Anonymous smoke only; does not certify sign-in, course access, or deployment identity.");
    process.exitCode = results.every(result => result.ok) ? 0 : 1;
  } catch {
    console.error("Usage: node scripts/verify-stage-smoke.mjs https://<dena-stage-host>");
    process.exitCode = 2;
  }
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { stageOrigin, verifyStage } from "./verify-stage-smoke.mjs";

const domain = "https://stage.example.test";
const fixture = {
  "/api/health/live": [200, { status: "ok" }],
  "/api/health/ready": [200, { status: "ready" }],
  "/api/access/me": [401, { error: "Unauthorized" }],
};
const json = ([status, body]) => Response.json(body, { status, headers: { "cache-control": "no-store" } });
const okay = ({ pathname }) => fixture[pathname] ? json(fixture[pathname]) : new Response("<!doctype html>", { headers: { "content-type": "text/html" } });

test("origin-only HTTPS target, without credentials or callback parameters", () => {
  assert.equal(stageOrigin(domain), domain);
  for (const final of ["/login", "?key=secret", "#anchor"]) assert.throws(() => stageOrigin(domain + final));
  assert.throws(() => stageOrigin("https://user:password@stage.example.test"));
  assert.throws(() => stageOrigin("http://stage.example.test"));
});

test("anonymous smoke covers the five actual paths, never follows redirects or sends credentials", async () => {
  const seen = new Set();
  const results = await verifyStage(domain, async (url, opts) => {
    assert.equal(url.origin, domain);
    assert.deepEqual([opts.method, opts.redirect, opts.headers], ["GET", "manual", undefined]);
    seen.add(url.pathname);
    return okay(url);
  });
  assert.equal(seen.size, 5);
  assert(results.every(result => result.ok));
});

test("live demo with unavailable DB fails even if the web page and process respond", async () => {
  const results = await verifyStage(domain, async url => url.pathname === "/api/health/ready"
    ? json([503, { status: "unavailable" }]) : okay(url));
  assert.deepEqual(results.filter(result => !result.ok), [{
    id: "database", ok: false, code: "unexpected_http_status", status: 503,
  }]);
});

test("anonymous user information or unexpected body is never reproduced in result", async () => {
  const results = await verifyStage(domain, async url => url.pathname === "/api/access/me"
    ? json([401, { error: "Unauthorized", leak: "private token" }]) : okay(url));
  assert.equal(results.at(-1).code, "unexpected_response_shape");
  assert(!JSON.stringify(results).includes("private token"));
});

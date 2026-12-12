import { afterEach, describe, expect, it, vi } from "vitest";
import { getServerAccessContext } from "../../../../server/access/actor";
import { GET } from "./route";

vi.mock("../../../../server/access/actor", () => ({ getServerAccessContext: vi.fn() }));

describe("GET /api/access/me", () => {
  afterEach(() => vi.resetAllMocks());

  it("reports 503 without leaking configuration when the identity store is unavailable", async () => {
    vi.mocked(getServerAccessContext).mockRejectedValue(new Error("synthetic database credential"));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({ error: "Authentication unavailable" });
  });

  it("distinguishes anonymous users from an unavailable service", async () => {
    vi.mocked(getServerAccessContext).mockResolvedValue(null);
    const response = await GET();
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  });

  it("returns only server-derived identity and membership", async () => {
    const actor = { userId: "test-subject", memberships: [{ role: "student" as const }] };
    vi.mocked(getServerAccessContext).mockResolvedValue(actor);
    const response = await GET();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(actor);
  });
});

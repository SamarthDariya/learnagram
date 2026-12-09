import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The route's own logic only: who may call it, what it accepts, and what it passes on.
const admin = vi.hoisted(() => ({ ok: true }));
const publishMany = vi.hoisted(() => vi.fn());
const forgetContent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/admin", () => ({
  NO_STORE: {},
  requireAdmin: async () => (admin.ok ? { admin: { id: "a1", email: "owner@example.com" } } : { error: NextResponse.json({ error: "not-admin" }, { status: 403 }) }),
}));
vi.mock("@/lib/server/studioStore", () => ({ MAX_BULK_PUBLISH: 100, publishMany }));
vi.mock("@/lib/server/content", () => ({ forgetContent }));
vi.mock("@/db", () => ({ getDb: () => ({}) }));

const { POST } = await import("./route");
const call = (body: unknown) => POST(new Request("https://app.test/api/studio/publish", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const base = "2026-12-09T10:00:00.000Z";

describe("POST /api/studio/publish", () => {
  beforeEach(() => {
    admin.ok = true;
    publishMany.mockReset();
    forgetContent.mockReset();
  });

  it("refuses non-admins before doing anything", async () => {
    admin.ok = false;
    expect((await call({ posts: [{ id: "a", base }] })).status).toBe(403);
    expect(publishMany).not.toHaveBeenCalled();
  });

  it("refuses empty, malformed and oversized requests", async () => {
    for (const body of [{}, { posts: [] }, { posts: "a" }, { posts: [{ id: "a" }] }, { posts: [{ id: "a", base }, { id: 5, base }] }])
      expect((await call(body)).status, JSON.stringify(body)).toBe(400);
    const tooMany = Array.from({ length: 101 }, (_, i) => ({ id: `p${i}`, base }));
    expect((await call({ posts: tooMany })).status).toBe(400);
    expect(publishMany).not.toHaveBeenCalled();
  });

  it("publishes each post once, and refreshes the feed only if something went live", async () => {
    publishMany.mockResolvedValueOnce([
      { id: "a", ok: true, version: 1 },
      { id: "b", ok: false, problems: ["hook is empty"] },
    ]);
    const r = await call({ posts: [{ id: "a", base }, { id: "b", base }, { id: "a", base }] });
    expect(r.status).toBe(200);
    expect(publishMany).toHaveBeenCalledWith({}, [{ id: "a", base }, { id: "b", base }], "a1");
    expect((await r.json()).results).toHaveLength(2);
    expect(forgetContent).toHaveBeenCalledTimes(1);

    publishMany.mockResolvedValueOnce([{ id: "b", ok: false, problems: ["hook is empty"] }]);
    await call({ posts: [{ id: "b", base }] });
    expect(forgetContent).toHaveBeenCalledTimes(1);
  });
});

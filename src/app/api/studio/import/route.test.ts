import { readFileSync } from "node:fs";
import { NextResponse } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// The route's own logic only: who may call it, and what it passes on to the store.
const admin = vi.hoisted(() => ({ ok: true }));
const importBatch = vi.hoisted(() => vi.fn());
const forgetContent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/server/admin", () => ({
  NO_STORE: {},
  requireAdmin: async () => (admin.ok ? { admin: { id: "a1", email: "owner@example.com" } } : { error: NextResponse.json({ error: "not-admin" }, { status: 403 }) }),
}));
vi.mock("@/lib/server/importStore", () => ({ importBatch, isIdClash: () => false }));
vi.mock("@/lib/server/content", () => ({ forgetContent }));
vi.mock("@/db", () => ({ getDb: () => ({}) }));

const { POST } = await import("./route");
const example = JSON.parse(readFileSync("content-drafts/example-batch.json", "utf8"));
const call = (body: unknown) => POST(new Request("https://app.test/api/studio/import", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }));
const report = { series: "examples", concepts: [], posts: [], paths: [], problems: [], joins: { posts: [], concepts: [], paths: [] }, warnings: [] };

describe("POST /api/studio/import", () => {
  beforeEach(() => {
    admin.ok = true;
    importBatch.mockReset().mockResolvedValue(report);
    forgetContent.mockReset();
  });

  it("refuses non-admins before doing anything", async () => {
    admin.ok = false;
    expect((await call({ batch: example })).status).toBe(403);
    expect(importBatch).not.toHaveBeenCalled();
  });

  it("refuses a malformed batch without touching the store", async () => {
    expect((await call({ batch: { posts: "nope" } })).status).toBe(400);
    expect(importBatch).not.toHaveBeenCalled();
  });

  it("replaces edited drafts and writes only when the flags are exactly true", async () => {
    const flags = async (body: Record<string, unknown>) => {
      importBatch.mockClear();
      expect((await call({ batch: example, ...body })).status).toBe(200);
      const opts = importBatch.mock.calls[0][2];
      return { write: opts.write, replaceEdited: opts.replaceEdited };
    };
    expect(await flags({ write: true, replaceEdited: true })).toEqual({ write: true, replaceEdited: true });
    for (const v of ["true", 1, null, {}, undefined]) expect(await flags({ write: v, replaceEdited: v }), String(v)).toEqual({ write: false, replaceEdited: false });
  });

  it("clears the content cache only after writing paths", async () => {
    const withPaths = { ...report, paths: [{ id: "p", action: "create", posts: 1, published: 0 }] };
    // a check with paths, and a write without them, leave the cache alone
    importBatch.mockResolvedValueOnce(withPaths);
    expect((await call({ batch: example })).status).toBe(200);
    expect((await call({ batch: example, write: true })).status).toBe(200);
    expect(forgetContent).not.toHaveBeenCalled();
    // a write that saved paths serves them at once
    importBatch.mockResolvedValueOnce(withPaths);
    expect((await call({ batch: example, write: true })).status).toBe(200);
    expect(forgetContent).toHaveBeenCalledTimes(1);
  });

  it("doesn't clear the cache when the import reports problems", async () => {
    importBatch.mockResolvedValueOnce({ ...report, paths: [{ id: "p", action: "create", posts: 1, published: 0 }], problems: ["path p: post x doesn't exist"] });
    expect((await call({ batch: example, write: true })).status).toBe(400);
    expect(forgetContent).not.toHaveBeenCalled();
  });
});

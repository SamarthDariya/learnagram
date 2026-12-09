import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OFFICIAL_CREATOR_ID } from "@/content/catalog";
import type { PostDraft } from "@/content/parsePost";
import { getDb } from "@/db";
import { events, users } from "@/db/schema";
import { overlaySeed, seedCatalog } from "./content";
import { deleteContent, loadCatalog, seedContent } from "./contentStore";
import { createConcept, createDraft, listConcepts, publishMany, getStudioPost, listStudioPosts, publishPost, saveDraft, setPostStatus } from "./studioStore";

// Integration test: needs a migrated Postgres in DATABASE_URL (CI provides one). Skipped otherwise.
const run = process.env.DATABASE_URL ? describe : describe.skip;

run("Creator Studio storage", () => {
  const tag = randomUUID().slice(0, 8);
  const adminId = `admin-${tag}`;
  const concept = { id: `c-${tag}`, title: "Studio test", topic: "backend" as const };
  const id = `s-${tag}`;
  const ready: PostDraft = {
    id,
    conceptId: concept.id,
    templateId: "concept",
    difficulty: 1,
    hook: "Why does this happen?",
    summary: "Because of a reason explained here.",
    takeaway: "Remember the reason.",
    blocks: [{ type: "summary", label: "How it works" }, { type: "code", label: "Example", language: "text", code: "1 + 1 = 2" }, { type: "takeaway" }],
  };
  const unfinished: PostDraft = { ...ready, hook: "", blocks: [] };
  let base = "";

  beforeAll(async () => {
    // templates and the official creator come from the seed
    await seedContent(getDb(), { ...seedCatalog(), concepts: [], posts: [] });
    await getDb().insert(users).values({ id: adminId, email: `${adminId}@test.local` });
  });
  afterAll(async () => {
    await getDb().delete(events).where(eq(events.anonId, `t-${tag}`));
    await deleteContent(getDb(), { posts: [id], concepts: [concept.id, `c2-${tag}`] });
    await getDb().delete(users).where(eq(users.id, adminId));
  });

  it("creates concepts once, and only with links to concepts that exist", async () => {
    expect((await createConcept(getDb(), concept)).ok).toBe(true);
    expect(await createConcept(getDb(), concept)).toMatchObject({ ok: false, status: 409 });
    expect(await createConcept(getDb(), { id: `c2-${tag}`, title: "x", topic: "backend", related: ["no-such-concept"] })).toMatchObject({ ok: false, error: "bad_refs" });
  });

  it("creates an unfinished draft, once per id", async () => {
    const r = await createDraft(getDb(), unfinished, OFFICIAL_CREATOR_ID);
    expect(r.ok).toBe(true);
    if (r.ok) base = r.value.updatedAt;
    expect(await createDraft(getDb(), unfinished, OFFICIAL_CREATOR_ID)).toMatchObject({ ok: false, status: 409, error: "id_taken" });
    expect(await createDraft(getDb(), { ...unfinished, id: `x-${tag}`, conceptId: "no-such-concept" }, OFFICIAL_CREATOR_ID)).toMatchObject({ ok: false, error: "bad_refs" });
    const s = await getStudioPost(getDb(), id);
    expect(s?.post).toMatchObject({ status: "draft", version: 1, hook: "" });
  });

  it("refuses a save based on an old copy", async () => {
    expect(await saveDraft(getDb(), ready, "2000-01-01T00:00:00.000Z")).toMatchObject({ ok: false, status: 409, error: "changed" });
    const r = await saveDraft(getDb(), ready, base);
    expect(r.ok).toBe(true);
    if (r.ok) base = r.value.updatedAt;
  });

  it("won't publish a post that breaks the post rules", async () => {
    const r = await publishPost(getDb(), unfinished, base, adminId);
    expect(r).toMatchObject({ ok: false, error: "not_ready" });
    if (!r.ok) expect(r.problems).toEqual(expect.arrayContaining(["hook is empty"]));
  });

  it("publishes as version 1 with a snapshot, and serves it", async () => {
    const r = await publishPost(getDb(), ready, base, adminId);
    expect(r).toMatchObject({ ok: true, value: { version: 1 } });
    if (r.ok) base = r.value.updatedAt;
    const s = await getStudioPost(getDb(), id);
    expect(s?.versions).toEqual([expect.objectContaining({ version: 1, publishedBy: `${adminId}@test.local` })]);
    expect((await loadCatalog(getDb())).posts.find((p) => p.id === id)).toMatchObject({ status: "published", version: 1, hook: ready.hook });
  });

  it("changes a published post only by publishing again, with the next version", async () => {
    const edited = { ...ready, hook: "A better hook?" };
    expect(await saveDraft(getDb(), edited, base)).toMatchObject({ ok: false, error: "published" });
    const r = await publishPost(getDb(), edited, base, adminId);
    expect(r).toMatchObject({ ok: true, value: { version: 2 } });
    if (r.ok) base = r.value.updatedAt;
    expect((await getStudioPost(getDb(), id))?.versions.map((v) => v.version)).toEqual([2, 1]);
  });

  it("refuses to publish a published post again with nothing changed (key order doesn't count)", async () => {
    const edited = { ...ready, hook: "A better hook?" };
    // the same content with every object's keys in another order, as jsonb might hand it back
    const reordered = JSON.parse(JSON.stringify(edited), (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).reverse()) : v)) as PostDraft;
    const r = await publishPost(getDb(), reordered, base, adminId);
    expect(r).toMatchObject({ ok: false, status: 409, error: "unchanged", problems: ["nothing changed since the published version"] });
    const s = await getStudioPost(getDb(), id);
    expect(s?.versions.map((v) => v.version)).toEqual([2, 1]);
    expect(s?.post).toMatchObject({ status: "published", version: 2 });
    expect(s?.updatedAt).toBe(base);
  });

  it("unpublishes back to draft; neither the feed nor the content files bring it back", async () => {
    expect(await setPostStatus(getDb(), id, "rejected", base)).toMatchObject({ ok: false, error: "bad_move" });
    const r = await setPostStatus(getDb(), id, "draft", base);
    expect(r.ok).toBe(true);
    if (r.ok) base = r.value.updatedAt;
    const stored = await loadCatalog(getDb());
    expect(stored.posts.some((p) => p.id === id)).toBe(false);
    // a content file with the same id and an older version must not resurrect it
    const files = { ...seedCatalog(), concepts: [...seedCatalog().concepts, concept], posts: [{ ...ready, creatorId: OFFICIAL_CREATOR_ID, status: "published" as const, version: 1 }] };
    expect(overlaySeed(stored, files).posts.some((p) => p.id === id)).toBe(false);
  });

  it("is never changed by the content files once edited in the Studio, and says so", async () => {
    const file = { ...ready, hook: "From the files", creatorId: OFFICIAL_CREATOR_ID, status: "published" as const, version: 9 };
    const r = await seedContent(getDb(), { ...seedCatalog(), concepts: [], posts: [file] });
    expect(r.studioKept).toEqual([id]);
    expect(r.posts).toBe(0);
    expect((await getStudioPost(getDb(), id))?.post).toMatchObject({ status: "draft", version: 2, hook: "A better hook?" });
  });

  it("warns only when the file changed after the Studio took the post over", async () => {
    const seeded = `f-${tag}`;
    const file = { ...ready, id: seeded, creatorId: OFFICIAL_CREATOR_ID, status: "published" as const, version: 1 };
    const seedWith = (p: typeof file) => seedContent(getDb(), { ...seedCatalog(), concepts: [], posts: [p] });
    expect((await seedWith(file)).studioKept).toEqual([]);
    const loaded = await getStudioPost(getDb(), seeded);
    const r = await publishPost(getDb(), { ...ready, id: seeded, hook: "Edited in the Studio?" }, loaded!.updatedAt, adminId);
    expect(r).toMatchObject({ ok: true, value: { version: 2 } });
    expect((await seedWith(file)).studioKept).toEqual([]); // file untouched: no warning on every deploy
    expect((await seedWith({ ...file, hook: "Fixed in the file" })).studioKept).toEqual([seeded]);
    await deleteContent(getDb(), { posts: [seeded] });
  });

  it("doesn't warn on every deploy about a post that was a draft in the files (#37)", async () => {
    const seeded = `fd-${tag}`;
    const file = { ...ready, id: seeded, creatorId: OFFICIAL_CREATOR_ID, status: "draft" as const, version: 1 };
    const seedWith = (p: typeof file | (Omit<typeof file, "status"> & { status: "published" })) => seedContent(getDb(), { ...seedCatalog(), concepts: [], posts: [p] });
    try {
      expect((await seedWith(file)).studioKept).toEqual([]);
      // edited in the Studio, then published there (no file snapshot: the files only had a draft)
      const loaded = await getStudioPost(getDb(), seeded);
      const saved = await saveDraft(getDb(), { ...ready, id: seeded, hook: "Edited in the Studio?" }, loaded!.updatedAt);
      if (!saved.ok) throw new Error("not saved");
      expect((await seedWith(file)).studioKept).toEqual([]);
      expect(await publishPost(getDb(), { ...ready, id: seeded, hook: "Edited in the Studio?" }, saved.value.updatedAt, adminId)).toMatchObject({ ok: true, value: { version: 1 } });
      expect((await seedWith(file)).studioKept).toEqual([]);
      // a changed file at the same version isn't a fix (the seed wouldn't apply it either): no warning
      expect((await seedWith({ ...file, hook: "Reworded in the file" })).studioKept).toEqual([]);
      // a fix in the file (higher version) that the Studio copy didn't take: warn, and keep the Studio's
      expect((await seedWith({ ...file, status: "published", hook: "Fixed in the file", version: 2 })).studioKept).toEqual([seeded]);
      expect((await getStudioPost(getDb(), seeded))?.post).toMatchObject({ version: 1, hook: "Edited in the Studio?" });
    } finally {
      await deleteContent(getDb(), { posts: [seeded] });
    }
  });

  it("stops the seed when a content file reuses the id of a concept made in the Studio", async () => {
    await expect(seedContent(getDb(), { ...seedCatalog(), concepts: [{ ...concept, title: "From the files" }], posts: [] })).rejects.toThrow(/made in the Studio/);
    expect((await listConcepts(getDb())).find((k) => k.id === concept.id)?.title).toBe("Studio test");
  });

  it("won't publish a rejected post until it's back in draft", async () => {
    const other = `r-${tag}`;
    const made = await createDraft(getDb(), { ...ready, id: other }, OFFICIAL_CREATOR_ID);
    if (!made.ok) throw new Error("draft not created");
    const rejected = await setPostStatus(getDb(), other, "rejected", made.value.updatedAt);
    if (!rejected.ok) throw new Error("not rejected");
    expect(await publishPost(getDb(), { ...ready, id: other }, rejected.value.updatedAt, adminId)).toMatchObject({ ok: false, error: "rejected" });
    await deleteContent(getDb(), { posts: [other] });
  });

  it("publishes several posts as saved, skipping ones that aren't ready or changed", async () => {
    const [ok, unfinished, stale] = [`m1-${tag}`, `m2-${tag}`, `m3-${tag}`];
    const bases: Record<string, string> = {};
    for (const [id, d] of [[ok, ready], [unfinished, { ...ready, hook: "" }], [stale, ready]] as const) {
      const r = await createDraft(getDb(), { ...d, id }, OFFICIAL_CREATOR_ID);
      if (!r.ok) throw new Error(r.error);
      bases[id] = r.value.updatedAt;
    }
    const results = await publishMany(getDb(), [
      { id: ok, base: bases[ok] },
      { id: unfinished, base: bases[unfinished] },
      { id: stale, base: "2000-01-01T00:00:00.000Z" },
      { id: `missing-${tag}`, base: bases[ok] },
    ], adminId);
    expect(results).toEqual([
      { id: ok, ok: true, version: 1 },
      { id: unfinished, ok: false, problems: expect.arrayContaining(["hook is empty"]) },
      { id: stale, ok: false, problems: [expect.stringContaining("changed since you opened it")] },
      { id: `missing-${tag}`, ok: false, problems: ["no post with this id"] },
    ]);
    expect((await loadCatalog(getDb())).posts.some((p) => p.id === ok)).toBe(true);
    expect((await getStudioPost(getDb(), unfinished))?.post.status).toBe("draft");
    expect(await publishMany(getDb(), [{ id: ok, base: bases[ok] }], adminId)).toEqual([{ id: ok, ok: false, problems: ["already published"] }]);
    await deleteContent(getDb(), { posts: [ok, unfinished, stale] });
  });

  it("lists posts of every status with their recent mistake reports", async () => {
    await getDb().insert(events).values([
      { eventId: `e1-${tag}`, anonId: `t-${tag}`, sessionId: "s", type: "report", conceptId: concept.id, props: { post: id, v: 1, reason: "typo", slide: "summary" }, clientTs: new Date() },
      { eventId: `e2-${tag}`, anonId: `t-${tag}`, sessionId: "s", type: "report", conceptId: concept.id, props: { post: id, v: 2, reason: "wrong", slide: "cover" }, clientTs: new Date() },
    ]);
    const item = (await listStudioPosts(getDb())).find((p) => p.id === id);
    expect(item).toMatchObject({ status: "draft", version: 2, title: "Studio test", reports: 2 });
    const s = await getStudioPost(getDb(), id);
    expect(s?.reports.map((r) => r.reason).sort()).toEqual(["typo", "wrong"]);
  });

  it("republishes an unpublished post unchanged as the same version, and a changed one as the next", async () => {
    const edited = { ...ready, hook: "A better hook?" };
    const loaded = await getStudioPost(getDb(), id);
    expect(loaded?.post).toMatchObject({ status: "draft", version: 2 });
    const again = await publishPost(getDb(), edited, loaded!.updatedAt, adminId);
    expect(again).toMatchObject({ ok: true, value: { version: 2 } });
    if (!again.ok) return;
    let s = await getStudioPost(getDb(), id);
    expect(s?.post).toMatchObject({ status: "published", version: 2 });
    expect(s?.versions.map((v) => v.version)).toEqual([2, 1]);
    const changed = await publishPost(getDb(), { ...edited, takeaway: "Remember the better reason." }, again.value.updatedAt, adminId);
    expect(changed).toMatchObject({ ok: true, value: { version: 3 } });
    s = await getStudioPost(getDb(), id);
    expect(s?.versions.map((v) => v.version)).toEqual([3, 2, 1]);
  });
});

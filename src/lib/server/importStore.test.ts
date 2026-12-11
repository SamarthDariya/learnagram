import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { OFFICIAL_CREATOR_ID } from "@/content/catalog";
import type { Batch } from "@/content/importBatch";
import { getDb } from "@/db";
import { concepts, paths, posts, users } from "@/db/schema";
import { seedCatalog } from "./content";
import { deleteContent, loadCatalog, seedContent } from "./contentStore";
import { importBatch } from "./importStore";
import { getStudioPost, publishPost, saveDraft, setPostStatus } from "./studioStore";

// Integration test: needs a migrated Postgres in DATABASE_URL (CI provides one). Skipped otherwise.
const run = process.env.DATABASE_URL ? describe : describe.skip;

run("bulk import", () => {
  const tag = randomUUID().slice(0, 8);
  const adminId = `admin-${tag}`;
  const concept = { id: `ic-${tag}`, title: "Imported concept", topic: "backend" as const };
  const post = (id: string, hook = "Why does this happen?") => ({
    id,
    conceptId: concept.id,
    templateId: "concept",
    difficulty: 1 as const,
    hook,
    summary: "Because of a reason explained here.",
    takeaway: "Remember the reason.",
    blocks: [{ type: "summary" as const, label: "How it works" }, { type: "code" as const, label: "Example", language: "text", code: "1 + 1 = 2" }, { type: "takeaway" as const }],
  });
  const [a, b, c] = [`ia-${tag}`, `ib-${tag}`, `ic-${tag}`];
  const series = `s-${tag}`;
  const batch = (hook?: string): Batch => ({ series, concepts: [concept], posts: [post(a, hook), post(b, hook), post(c, hook)] });
  // the batch's series defaults to this test's own
  const go = (x: Omit<Batch, "series"> & { series?: string }, write = true) => importBatch(getDb(), { series, ...x }, { write, creatorId: OFFICIAL_CREATOR_ID });

  beforeAll(async () => {
    await seedContent(getDb(), { ...seedCatalog(), concepts: [], posts: [] });
    await getDb().insert(users).values({ id: adminId, email: `${adminId}@test.local` });
  });
  afterAll(async () => {
    await deleteContent(getDb(), { posts: [a, b, c], concepts: [concept.id] });
    await getDb().delete(users).where(eq(users.id, adminId));
  });

  it("checks without writing", async () => {
    const r = await go(batch(), false);
    expect(r.problems).toEqual([]);
    expect(r.posts.map((p) => p.action)).toEqual(["create", "create", "create"]);
    expect(r.concepts).toEqual([{ id: concept.id, action: "create" }]);
    expect(await getStudioPost(getDb(), a)).toBeFalsy();
  });

  it("imports drafts that nothing serves until they're published", async () => {
    const r = await go(batch());
    expect(r.posts.map((p) => p.action)).toEqual(["create", "create", "create"]);
    expect((await getStudioPost(getDb(), a))?.post).toMatchObject({ status: "draft", version: 1, creatorId: OFFICIAL_CREATOR_ID });
    expect((await loadCatalog(getDb())).posts.some((p) => p.id === a)).toBe(false);
  });

  it("re-imports into untouched drafts, never over a published or Studio-edited post", async () => {
    const pa = await getStudioPost(getDb(), a);
    const published = await publishPost(getDb(), post(a), pa!.updatedAt, adminId);
    expect(published.ok).toBe(true);
    const pb = await getStudioPost(getDb(), b);
    expect((await saveDraft(getDb(), post(b, "Edited in the Studio?"), pb!.updatedAt)).ok).toBe(true);

    const r = await go({ ...batch("A fixed hook?"), concepts: [{ ...concept, title: "Renamed in the batch" }] });
    // an existing concept isn't changed, but the report says how the batch's copy differs
    expect(r.concepts).toEqual([{ id: concept.id, action: "exists", differs: ["title"] }]);
    expect(r.posts).toEqual([
      expect.objectContaining({ id: a, action: "skip", reason: "already published: change it in the Studio" }),
      expect.objectContaining({ id: b, action: "skip", reason: "edited in the Studio since it was imported" }),
      expect.objectContaining({ id: c, action: "update" }),
    ]);
    expect((await getStudioPost(getDb(), a))?.post.hook).toBe("Why does this happen?");
    expect((await getStudioPost(getDb(), b))?.post.hook).toBe("Edited in the Studio?");
    expect((await getStudioPost(getDb(), c))?.post).toMatchObject({ hook: "A fixed hook?", status: "draft" });
  });

  it("replaces drafts changed in the Studio only when asked, and still never a published post", async () => {
    // b was edited in the Studio above; a is published
    const checked = await go(batch("Replaced from the batch?"), false);
    expect(checked.posts.find((p) => p.id === b)).toMatchObject({ action: "skip", reason: "edited in the Studio since it was imported" });
    const r = await importBatch(getDb(), batch("Replaced from the batch?"), { write: true, creatorId: OFFICIAL_CREATOR_ID, replaceEdited: true });
    expect(r.posts).toEqual([
      expect.objectContaining({ id: a, action: "skip", reason: "already published: change it in the Studio" }),
      expect.objectContaining({ id: b, action: "update", reason: "replaces the changes made in the Studio" }),
      expect.objectContaining({ id: c, action: "update" }),
    ]);
    expect((await getStudioPost(getDb(), a))?.post.hook).toBe("Why does this happen?");
    expect((await getStudioPost(getDb(), b))?.post).toMatchObject({ hook: "Replaced from the batch?", status: "draft" });
    // published, then unpublished: a Studio change, so replaced only when asked
    const pa = await getStudioPost(getDb(), a);
    expect((await setPostStatus(getDb(), a, "draft", pa!.updatedAt)).ok).toBe(true);
    expect((await go(batch("Again?"), false)).posts.find((p) => p.id === a)).toMatchObject({ action: "skip", reason: "edited in the Studio since it was imported" });
    await importBatch(getDb(), batch("Again?"), { write: true, creatorId: OFFICIAL_CREATOR_ID, replaceEdited: true });
    expect((await getStudioPost(getDb(), a))?.post).toMatchObject({ hook: "Again?", status: "draft" });
  });

  it("never replaces an edited post that is in review or rejected, even when asked", async () => {
    for (const status of ["in_review", "rejected"] as const) {
      const pb = await getStudioPost(getDb(), b);
      expect((await saveDraft(getDb(), post(b, `Edited, then ${status}?`), pb!.updatedAt)).ok).toBe(true);
      const edited = await getStudioPost(getDb(), b);
      expect((await setPostStatus(getDb(), b, status, edited!.updatedAt)).ok).toBe(true);
      const r = await importBatch(getDb(), batch("Should not land?"), { write: true, creatorId: OFFICIAL_CREATOR_ID, replaceEdited: true });
      expect(r.posts.find((p) => p.id === b)).toMatchObject({ action: "skip", reason: expect.stringContaining("move it back to draft") });
      expect((await getStudioPost(getDb(), b))?.post).toMatchObject({ hook: `Edited, then ${status}?`, status });
      const back = await getStudioPost(getDb(), b);
      expect((await setPostStatus(getDb(), b, "draft", back!.updatedAt)).ok).toBe(true);
    }
  });

  it("puts a rejected import back in draft when the batch is imported again", async () => {
    const pc = await getStudioPost(getDb(), c);
    expect((await setPostStatus(getDb(), c, "rejected", pc!.updatedAt)).ok).toBe(true);
    const r = await go({ concepts: [], posts: [post(c, "Fixed after rejection?")] });
    expect(r.posts[0]).toMatchObject({ id: c, action: "update" });
    expect((await getStudioPost(getDb(), c))?.post).toMatchObject({ status: "draft", hook: "Fixed after rejection?" });
  });

  it("compares an existing concept's links as sets, not in order", async () => {
    const [k1, k2] = [{ id: `k1-${tag}`, title: "One", topic: "backend" as const }, { id: `k2-${tag}`, title: "Two", topic: "backend" as const }];
    const k3 = { id: `k3-${tag}`, title: "Three", topic: "backend" as const, related: [k1.id, k2.id], prerequisites: [k1.id, k2.id] };
    try {
      expect((await go({ concepts: [k1, k2, k3], posts: [] })).problems).toEqual([]);
      const swapped = await go({ concepts: [{ ...k3, related: [k2.id, k1.id], prerequisites: [k2.id, k1.id] }], posts: [] }, false);
      expect(swapped.concepts).toEqual([{ id: k3.id, action: "exists" }]);
      const fewer = await go({ concepts: [{ ...k3, related: [k2.id], prerequisites: [k1.id] }], posts: [] }, false);
      expect(fewer.concepts).toEqual([{ id: k3.id, action: "exists", differs: ["related", "learn first"] }]);
    } finally {
      await deleteContent(getDb(), { concepts: [k3.id, k1.id, k2.id] });
    }
  });

  it("refuses to create a concept whose id a content file uses (before the seed adds it)", async () => {
    const fileConcept = { id: `fc-${tag}`, title: "From a content file", topic: "backend" as const };
    const files = { ...seedCatalog(), concepts: [...seedCatalog().concepts, fileConcept] };
    const r = await importBatch(getDb(), { series, concepts: [{ ...fileConcept, title: "Imported" }], posts: [] }, { write: true, creatorId: OFFICIAL_CREATOR_ID, files });
    expect(r.problems).toEqual([`concept ${fileConcept.id}: this id belongs to a content file`]);
    expect(await getDb().select().from(concepts).where(eq(concepts.id, fileConcept.id))).toEqual([]);
  });

  it("never touches posts that weren't imported, or content-file ids", async () => {
    const file = seedCatalog().posts[0];
    await getDb().update(posts).set({ importedAt: null }).where(eq(posts.id, c));
    const r = await go({ concepts: [], posts: [post(c)] });
    expect(r.posts[0]).toMatchObject({ action: "skip", reason: "a post with this id already exists and wasn't imported" });
    // a file id that isn't in this database yet (e.g. the seed hasn't run) is refused, not created
    const free = await go({ concepts: [], posts: [{ ...post(file.id), conceptId: concept.id }] }, false);
    const inDb = !!(await getStudioPost(getDb(), file.id));
    if (!inDb) expect(free.problems).toEqual([`post ${file.id}: this id belongs to a content file`]);
  });

  it("saves a batch's paths, counts their published posts, and replaces them on the next import", async () => {
    const id = `ip-${tag}`;
    try {
      // a is published, b and c are drafts
      const pa = await getStudioPost(getDb(), a);
      if (pa?.post.status !== "published") expect((await publishPost(getDb(), { ...pa!.post }, pa!.updatedAt, adminId)).ok).toBe(true);
      const series = { id, name: "Imported series", topic: "backend" as const, description: "In reading order", postIds: [b, a] };
      const checked = await go({ concepts: [], posts: [], paths: [{ ...series, postIds: [a, "no-such-post"] }] }, false);
      expect(checked.problems).toEqual([`path ${id}: unknown post "no-such-post"`]);
      const r = await go({ concepts: [], posts: [], paths: [series] });
      expect(r.problems).toEqual([]);
      expect(r.paths).toEqual([{ id, name: "Imported series", action: "create", posts: 2, published: 1 }]);
      const saved = (await loadCatalog(getDb())).paths?.find((p) => p.id === id);
      expect(saved).toMatchObject({ name: "Imported series", topic: "backend", postIds: [b, a], creatorId: OFFICIAL_CREATOR_ID });

      const again = await go({ concepts: [], posts: [], paths: [{ ...series, name: "Renamed", postIds: [a, b, c] }] });
      expect(again.paths).toEqual([{ id, name: "Renamed", action: "update", posts: 3, published: 1 }]);
      expect((await loadCatalog(getDb())).paths?.find((p) => p.id === id)).toMatchObject({ name: "Renamed", postIds: [a, b, c] });
      // an older batch listing fewer posts: allowed, with a warning
      expect((await go({ concepts: [], posts: [], paths: [{ ...series, postIds: [a] }] }, false)).warnings).toEqual([
        `path ${id} would lose 2 of its posts (${b}, ${c}): is this an older batch?`,
      ]);
      // ids in the saved path that no longer exist aren't counted as lost
      await getDb().update(paths).set({ postIds: [a, b, c, "gone-post"] }).where(eq(paths.id, id));
      expect((await go({ concepts: [], posts: [], paths: [{ ...series, postIds: [a, b, c] }] }, false)).warnings).toEqual([]);

      // a code path's id can't be taken
      const code = seedCatalog().paths![0];
      expect((await go({ concepts: [], posts: [], paths: [{ ...series, id: code.id }] }, false)).problems).toEqual([`path ${code.id}: this id belongs to a path in the code`]);
    } finally {
      await getDb().delete(paths).where(eq(paths.id, id));
    }
  });

  it("runs two imports of the same new ids one after the other", async () => {
    const id = `ix-${tag}`;
    const both = await Promise.all([go({ concepts: [], posts: [post(id)] }), go({ concepts: [], posts: [post(id)] })]);
    expect(both.map((r) => r.posts[0].action).sort()).toEqual(["create", "update"]);
    await deleteContent(getDb(), { posts: [id] });
  });

  it("refuses ids that another series imported, and lets rows from before series join", async () => {
    const own = { id: `own-${tag}`, title: "Owned", topic: "backend" as const };
    const ownPost = { ...post(`op-${tag}`), conceptId: own.id };
    const ownPath = { id: `opath-${tag}`, name: "Owned path", topic: "backend" as const, description: "Owned by the first series", postIds: [ownPost.id] };
    try {
      expect((await go({ concepts: [own], posts: [ownPost], paths: [ownPath] })).problems).toEqual([]);
      // another series reusing every kind of id: nothing is written
      const other = await go({ series: `x-${tag}`, concepts: [own], posts: [{ ...ownPost, hook: "Hijacked?" }], paths: [{ ...ownPath, name: "Hijacked", postIds: [a] }] });
      expect(other.problems).toEqual([
        `post ${ownPost.id}: this id is already used by series "${series}": pick another id`,
        `concept ${own.id}: this id is already used by series "${series}": pick another id`,
        `path ${ownPath.id}: this id is already used by series "${series}": pick another id`,
      ]);
      // the clash is the whole story: no "would lose posts" warning on top
      expect(other.warnings).toEqual([]);
      expect((await getStudioPost(getDb(), ownPost.id))?.post.hook).toBe("Why does this happen?");
      expect((await getDb().select().from(paths).where(eq(paths.id, ownPath.id)))[0]).toMatchObject({ name: "Owned path", importSeries: series });
      // the same series can still fix its own draft
      expect((await go({ concepts: [own], posts: [{ ...ownPost, hook: "Fixed by its own series?" }] })).posts[0]).toMatchObject({ action: "update" });

      // rows imported before series existed: the next series to import them takes them over
      await getDb().update(posts).set({ importSeries: null }).where(eq(posts.id, ownPost.id));
      await getDb().update(concepts).set({ importSeries: null }).where(eq(concepts.id, own.id));
      await getDb().update(paths).set({ importSeries: null }).where(eq(paths.id, ownPath.id));
      const legacy = await go({ series: `x-${tag}`, concepts: [own], posts: [{ ...ownPost, hook: "Joined?" }], paths: [ownPath] });
      expect(legacy.problems).toEqual([]);
      expect(legacy.posts[0]).toMatchObject({ action: "update" });
      // every takeover is listed, so Check shows it before anything is written
      expect(legacy.joins).toEqual({ posts: [ownPost.id], concepts: [own.id], paths: [ownPath.id] });
      expect((await getDb().select({ s: posts.importSeries }).from(posts).where(eq(posts.id, ownPost.id)))[0].s).toBe(`x-${tag}`);
      expect((await getDb().select({ s: concepts.importSeries }).from(concepts).where(eq(concepts.id, own.id)))[0].s).toBe(`x-${tag}`);
      expect((await getDb().select({ s: paths.importSeries }).from(paths).where(eq(paths.id, ownPath.id)))[0].s).toBe(`x-${tag}`);

      // a published post from before series joins too, without its content changing
      const pp = await getStudioPost(getDb(), ownPost.id);
      expect((await publishPost(getDb(), pp!.post, pp!.updatedAt, adminId)).ok).toBe(true);
      await getDb().update(posts).set({ importSeries: null }).where(eq(posts.id, ownPost.id));
      const pub = await go({ series: `x-${tag}`, concepts: [], posts: [{ ...ownPost, hook: "Not applied?" }] });
      expect(pub.posts[0]).toMatchObject({ action: "skip", reason: "already published: change it in the Studio" });
      expect(pub.joins.posts).toEqual([ownPost.id]);
      expect((await getDb().select({ s: posts.importSeries, hook: posts.hook }).from(posts).where(eq(posts.id, ownPost.id)))[0]).toEqual({ s: `x-${tag}`, hook: "Joined?" });

      // a post of another series linked to this concept: allowed, with a warning
      const linked = await go({ concepts: [], posts: [{ ...post(`lp-${tag}`), conceptId: own.id }] }, false);
      expect(linked.problems).toEqual([]);
      expect(linked.warnings).toEqual([`post lp-${tag} is about concept ${own.id} of series "x-${tag}": it shares that concept's progress and reviews`]);
    } finally {
      await getDb().delete(paths).where(eq(paths.id, ownPath.id));
      await deleteContent(getDb(), { posts: [ownPost.id], concepts: [own.id] });
    }
  });

  it("imports nothing when anything is wrong", async () => {
    const id = `iz-${tag}`;
    const r = await go({ concepts: [], posts: [post(id), { ...post(`iy-${tag}`), conceptId: "no-such-concept" }] });
    expect(r.problems).toEqual([`post iy-${tag}: unknown concept "no-such-concept" (add it to the batch's concepts)`]);
    expect(await getStudioPost(getDb(), id)).toBeFalsy();
  });
});

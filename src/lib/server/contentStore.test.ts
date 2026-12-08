import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { TEMPLATES } from "@/content/catalog";
import type { Catalog } from "./contentStore";
import { getDb } from "@/db";
import { posts, postVersions } from "@/db/schema";
import { deleteContent, loadCatalog, seedContent } from "./contentStore";

// Integration test: needs a migrated Postgres in DATABASE_URL (CI provides one). Skipped otherwise.
const run = process.env.DATABASE_URL ? describe : describe.skip;

run("content in Postgres", () => {
  const tag = randomUUID().slice(0, 8);
  const creator = { id: `t-${tag}`, handle: `t-${tag}`, name: "Test", bio: "", kind: "creator" as const, verified: false };
  const concept = { id: `c-${tag}`, title: "Test concept", topic: "backend" as const, related: ["caching"] };
  const base = {
    conceptId: concept.id,
    creatorId: creator.id,
    templateId: "concept",
    version: 1,
    difficulty: 1 as const,
    hook: "Why?",
    summary: "Because.",
    takeaway: "So.",
    blocks: [{ type: "summary" as const, label: "How it works" }, { type: "takeaway" as const }],
  };
  const seed: Catalog = {
    creators: [creator],
    templates: TEMPLATES,
    concepts: [concept],
    posts: [
      { ...base, id: `p-${tag}`, status: "published", question: { prompt: "?", options: ["a", "b"], answer: 1, why: "." } },
      { ...base, id: `d-${tag}`, status: "draft" },
    ],
  };
  const ids = { posts: seed.posts.map((p) => p.id), concepts: [concept.id], creators: [creator.id] };

  afterAll(() => deleteContent(getDb(), ids));

  it("inserts the seed once, then only what's missing", async () => {
    expect(await seedContent(getDb(), seed)).toMatchObject({ creators: 1, concepts: 1, posts: 2 });
    expect(await seedContent(getDb(), seed)).toMatchObject({ creators: 0, concepts: 0, posts: 0 });
  });

  it("serves published posts only, exactly as seeded", async () => {
    const c = await loadCatalog(getDb());
    expect(c.posts.find((p) => p.id === `p-${tag}`)).toEqual(seed.posts[0]);
    expect(c.posts.some((p) => p.id === `d-${tag}`)).toBe(false);
    // …but knows every post's version, so a draft isn't brought back from the files
    expect(c.versions.get(`d-${tag}`)).toBe(1);
    expect(c.concepts.find((k) => k.id === concept.id)).toEqual(concept);
    expect(c.templates.map((t) => t.id)).toEqual(expect.arrayContaining(TEMPLATES.map((t) => t.id)));
  });

  it("keeps a version snapshot of each published post", async () => {
    const v = await getDb().select().from(postVersions).where(eq(postVersions.postId, `p-${tag}`));
    expect(v.map((r) => r.version)).toEqual([1]);
    expect(await getDb().select().from(postVersions).where(eq(postVersions.postId, `d-${tag}`))).toEqual([]);
  });

  it("never overwrites an edit made after seeding", async () => {
    await getDb().update(posts).set({ hook: "Edited in the Studio", version: 2 }).where(eq(posts.id, `p-${tag}`));
    await seedContent(getDb(), seed);
    const c = await loadCatalog(getDb());
    expect(c.posts.find((p) => p.id === `p-${tag}`)).toMatchObject({ hook: "Edited in the Studio", version: 2 });
  });

  it("updates concepts from the files", async () => {
    const renamed = { ...seed, concepts: [{ ...concept, title: "Renamed", related: [] }] };
    expect(await seedContent(getDb(), renamed)).toMatchObject({ concepts: 1 });
    expect((await loadCatalog(getDb())).concepts.find((k) => k.id === concept.id)).toEqual({ ...concept, title: "Renamed", related: undefined });
    expect(await seedContent(getDb(), renamed)).toMatchObject({ concepts: 0 });
  });

  it("applies a fix from the files when their version is higher, and snapshots it", async () => {
    const fixed = { ...seed, posts: [{ ...seed.posts[0], hook: "Fixed in the files", version: 3 }, seed.posts[1]] };
    expect(await seedContent(getDb(), fixed)).toMatchObject({ posts: 1 });
    const c = await loadCatalog(getDb());
    expect(c.posts.find((p) => p.id === `p-${tag}`)).toMatchObject({ hook: "Fixed in the files", version: 3 });
    const v = await getDb().select().from(postVersions).where(eq(postVersions.postId, `p-${tag}`));
    expect(v.map((r) => r.version).sort()).toEqual([1, 3]);
  });
});

import "server-only";
import { eq, inArray, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  concepts,
  creators,
  posts,
  postTemplates,
  postVersions,
} from "@/db/schema";
import type {
  Concept,
  Creator,
  Post,
  PostTemplate,
  TopicId,
} from "@/content/types";

/** Everything the feed needs: what the database holds, or the seed files without a database. */
export interface Catalog {
  creators: Creator[];
  templates: PostTemplate[];
  concepts: Concept[];
  posts: Post[];
}

/** What the database holds: published posts, plus the version of every post whatever its status. */
export interface StoredCatalog extends Catalog {
  versions: Map<string, number>;
}

const opt = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

/** Reads published posts and what they refer to, and the version of every post. */
export async function loadCatalog(db: DB): Promise<StoredCatalog> {
  const [c, t, k, p, v] = await Promise.all([
    db.select().from(creators),
    db.select().from(postTemplates),
    db.select().from(concepts),
    db.select().from(posts).where(eq(posts.status, "published")),
    db.select({ id: posts.id, version: posts.version }).from(posts),
  ]);
  return {
    versions: new Map(v.map((r) => [r.id, r.version])),
    creators: c.map((r) => ({
      id: r.id,
      handle: r.handle,
      name: r.name,
      bio: r.bio,
      kind: r.kind,
      verified: r.verified,
      avatar: opt(r.avatarUrl),
    })),
    templates: t.map((r) => ({
      id: r.id,
      name: r.name,
      plural: r.plural,
      emoji: r.emoji,
      coverHint: r.coverHint,
      slots: r.slots,
      requiresSource: r.requiresSource,
      builtIn: r.builtIn,
    })),
    concepts: k.map((r) => ({
      id: r.id,
      title: r.title,
      topic: r.topic as TopicId,
      prerequisites: r.prerequisites.length ? r.prerequisites : undefined,
      related: r.related.length ? r.related : undefined,
    })),
    posts: p.map((r) => ({
      id: r.id,
      conceptId: r.conceptId,
      creatorId: r.creatorId,
      templateId: r.templateId,
      status: r.status,
      version: r.version,
      difficulty: r.difficulty as Post["difficulty"],
      hook: r.hook,
      summary: r.summary,
      takeaway: r.takeaway,
      question: opt(r.question),
      deeper: opt(r.deeper),
      blocks: r.blocks,
      source: opt(r.source),
    })),
  };
}

export interface SeedResult {
  templates: number;
  creators: number;
  concepts: number;
  posts: number;
}

/**
 * Copies the seed catalog into the database. Safe to run on every deploy.
 * - Built-in templates and concepts follow the files (concepts are only edited there for now;
 *   once the Studio edits concepts, gate this like posts).
 * - Creators are inserted when missing.
 * - A post is inserted when missing, and updated only when the file's version is higher than the
 *   database's (a fix made in the files), so edits made in the Studio are never overwritten.
 * The same rules decide what the server shows before the seed has run (see overlaySeed).
 */
export async function seedContent(db: DB, seed: Catalog): Promise<SeedResult> {
  return db.transaction(async (tx) => {
    const now = new Date();
    for (const t of seed.templates.filter((x) => x.builtIn)) {
      const row = {
        name: t.name,
        plural: t.plural,
        emoji: t.emoji,
        coverHint: t.coverHint,
        slots: t.slots,
        requiresSource: t.requiresSource,
        builtIn: true,
        updatedAt: now,
      };
      await tx
        .insert(postTemplates)
        .values({ id: t.id, ...row })
        .onConflictDoUpdate({ target: postTemplates.id, set: row });
    }
    const c = !seed.creators.length
      ? []
      : await tx
          .insert(creators)
          .values(
            seed.creators.map((x) => ({
              id: x.id,
              handle: x.handle,
              name: x.name,
              bio: x.bio,
              kind: x.kind,
              verified: x.verified,
              avatarUrl: x.avatar ?? null,
            })),
          )
          .onConflictDoNothing()
          .returning({ id: creators.id });
    const k = !seed.concepts.length
      ? []
      : await tx
          .insert(concepts)
          .values(
            seed.concepts.map((x) => ({
              id: x.id,
              title: x.title,
              topic: x.topic,
              prerequisites: x.prerequisites ?? [],
              related: x.related ?? [],
            })),
          )
          .onConflictDoUpdate({
            target: concepts.id,
            set: {
              title: sql`excluded.title`,
              topic: sql`excluded.topic`,
              prerequisites: sql`excluded.prerequisites`,
              related: sql`excluded.related`,
              updatedAt: now,
            },
            // only rows that actually changed, so the count means something
            setWhere: sql`(${concepts.title}, ${concepts.topic}, ${concepts.prerequisites}, ${concepts.related}) is distinct from (excluded.title, excluded.topic, excluded.prerequisites, excluded.related)`,
          })
          .returning({ id: concepts.id });
    const p = !seed.posts.length
      ? []
      : await tx
          .insert(posts)
          .values(
            seed.posts.map((x) => ({
              id: x.id,
              conceptId: x.conceptId,
              creatorId: x.creatorId,
              templateId: x.templateId,
              status: x.status,
              version: x.version,
              difficulty: x.difficulty,
              hook: x.hook,
              summary: x.summary,
              takeaway: x.takeaway,
              question: x.question ?? null,
              deeper: x.deeper ?? null,
              blocks: x.blocks,
              source: x.source ?? null,
              publishedAt: x.status === "published" ? now : null,
            })),
          )
          // a file whose version is higher than the database's is a fix: apply it. Anything else
          // (same or lower version) keeps what the database has, e.g. edits made in the Studio.
          .onConflictDoUpdate({
            target: posts.id,
            set: {
              conceptId: sql`excluded.concept_id`,
              templateId: sql`excluded.template_id`,
              status: sql`excluded.status`,
              version: sql`excluded.version`,
              difficulty: sql`excluded.difficulty`,
              hook: sql`excluded.hook`,
              summary: sql`excluded.summary`,
              takeaway: sql`excluded.takeaway`,
              question: sql`excluded.question`,
              deeper: sql`excluded.deeper`,
              blocks: sql`excluded.blocks`,
              source: sql`excluded.source`,
              updatedAt: now,
            },
            setWhere: sql`excluded.version > ${posts.version}`,
          })
          .returning({ id: posts.id });
    // a version snapshot for each published post inserted or updated
    const inserted = new Set(p.map((r) => r.id));
    const snapshots = seed.posts.filter(
      (x) => inserted.has(x.id) && x.status === "published",
    );
    if (snapshots.length) {
      await tx
        .insert(postVersions)
        .values(
          snapshots.map((x) => ({
            postId: x.id,
            version: x.version,
            snapshot: x,
          })),
        )
        .onConflictDoNothing();
    }
    return {
      templates: seed.templates.filter((x) => x.builtIn).length,
      creators: c.length,
      concepts: k.length,
      posts: p.length,
    };
  });
}

/** For tests: removes rows whose ids are given (posts first, then what they refer to). */
export async function deleteContent(
  db: DB,
  ids: { posts?: string[]; concepts?: string[]; creators?: string[] },
) {
  if (ids.posts?.length)
    await db.delete(posts).where(inArray(posts.id, ids.posts));
  if (ids.concepts?.length)
    await db.delete(concepts).where(inArray(concepts.id, ids.concepts));
  if (ids.creators?.length)
    await db.delete(creators).where(inArray(creators.id, ids.creators));
}

export const contentCounts = (db: DB) =>
  db
    .select({ status: posts.status, n: sql<number>`count(*)::int` })
    .from(posts)
    .groupBy(posts.status);

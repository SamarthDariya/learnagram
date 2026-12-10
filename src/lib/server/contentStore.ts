import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { DB } from "@/db";
import {
  concepts,
  creators,
  paths,
  posts,
  postTemplates,
  postVersions,
} from "@/db/schema";
import type {
  Concept,
  Creator,
  LearningPath,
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
  /** learning paths: the code's (src/content/topics.ts) and, from the database, those made by import */
  paths?: LearningPath[];
}

/** What the database holds: published posts, plus the version of every post whatever its status. */
export interface StoredCatalog extends Catalog {
  versions: Map<string, number>;
  /** posts edited in the Studio: the content files no longer change them */
  studioEdited: Set<string>;
  /** concepts made in the Studio: the content files never replace them */
  studioConcepts: Set<string>;
}

const opt = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

/** Reads published posts and what they refer to, and the version of every post. */
export async function loadCatalog(db: DB): Promise<StoredCatalog> {
  const [c, t, k, p, v, l] = await Promise.all([
    db.select().from(creators),
    db.select().from(postTemplates),
    db.select().from(concepts),
    db.select().from(posts).where(eq(posts.status, "published")),
    db.select({ id: posts.id, version: posts.version, studioEditedAt: posts.studioEditedAt }).from(posts),
    db.select().from(paths).orderBy(paths.createdAt, paths.id),
  ]);
  return {
    versions: new Map(v.map((r) => [r.id, r.version])),
    studioEdited: new Set(v.filter((r) => r.studioEditedAt).map((r) => r.id)),
    studioConcepts: new Set(k.filter((r) => r.studioCreatedAt).map((r) => r.id)),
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
    paths: l.map((r) => ({ id: r.id, creatorId: r.creatorId, name: r.name, topic: r.topic as TopicId, description: r.description, postIds: r.postIds })),
  };
}

export interface SeedResult {
  templates: number;
  creators: number;
  concepts: number;
  posts: number;
  /** posts edited in the Studio whose file changed since: the change was ignored */
  studioKept: string[];
}

/** JSON with object keys sorted, so a file post and a database row compare by content. */
function canon(v: unknown): string {
  return JSON.stringify(v, (_k, x) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x,
  );
}

const postContent = (p: Omit<Post, "id" | "creatorId" | "version">) =>
  canon({
    conceptId: p.conceptId,
    templateId: p.templateId,
    status: p.status,
    difficulty: p.difficulty,
    hook: p.hook,
    summary: p.summary,
    takeaway: p.takeaway,
    question: p.question ?? null,
    deeper: p.deeper ?? null,
    blocks: p.blocks,
    source: p.source ?? null,
  });

/**
 * Copies the seed catalog into the database. Safe to run on every deploy.
 * - Built-in templates and concepts follow the files (concepts are only edited there for now;
 *   once the Studio edits concepts, gate this like posts).
 * - Creators are inserted when missing.
 * - A post is inserted when missing, and updated only when the file's version is higher than the
 *   database's (a fix made in the files).
 * - A post edited in the Studio (studio_edited_at) is never changed by the files; when its file
 *   copy changed since, it's listed in `studioKept` so the person who changed the file finds out.
 * - A concept made in the Studio is never changed by the files; a file concept with its id stops the seed.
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
    // a concept made in the Studio is never replaced by a file; a file concept with the same id is a
    // different idea under a taken id, so stop rather than attach the file's posts to it
    const clashes = !seed.concepts.length
      ? []
      : await tx
          .select({ id: concepts.id })
          .from(concepts)
          .where(and(inArray(concepts.id, seed.concepts.map((x) => x.id)), isNotNull(concepts.studioCreatedAt)));
    if (clashes.length)
      throw new Error(`These concept ids were already made in the Studio; give the content file's concept another id: ${clashes.map((r) => r.id).join(", ")}`);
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
            setWhere: sql`${concepts.studioCreatedAt} is null and (${concepts.title}, ${concepts.topic}, ${concepts.prerequisites}, ${concepts.related}) is distinct from (excluded.title, excluded.topic, excluded.prerequisites, excluded.related)`,
          })
          .returning({ id: concepts.id });
    const ids = seed.posts.map((x) => x.id);
    const owned = !ids.length
      ? []
      : await tx
          .select()
          .from(posts)
          .where(and(inArray(posts.id, ids), isNotNull(posts.studioEditedAt)));
    // Warn only when the file changed since the Studio took the post over: compare it with the last
    // copy the files themselves supplied (a seed snapshot, published_by null), so an untouched file
    // doesn't warn on every deploy. Snapshots are only taken of published posts (post_versions is the
    // publish history), so a post that was a draft in the files, or was made in the Studio, has none:
    // comparing the file with the database row would then warn on every deploy once the Studio edits
    // it. Instead the version decides: a file whose version is higher than the database's carries a
    // fix the Studio copy didn't take (the same test the seed uses to apply a fix).
    const fileSnapshots = !owned.length
      ? []
      : await tx
          .select({ postId: postVersions.postId, snapshot: postVersions.snapshot })
          .from(postVersions)
          .where(and(inArray(postVersions.postId, owned.map((r) => r.id)), isNull(postVersions.publishedBy)))
          .orderBy(desc(postVersions.version));
    const lastFromFiles = new Map<string, Post>();
    for (const v of fileSnapshots) if (!lastFromFiles.has(v.postId)) lastFromFiles.set(v.postId, v.snapshot as Post);
    const fileById = new Map(seed.posts.map((x) => [x.id, x]));
    const studioKept = owned
      .filter((r) => {
        const file = fileById.get(r.id)!;
        const before = lastFromFiles.get(r.id);
        return before ? postContent(file) !== postContent(before) : file.version > r.version;
      })
      .map((r) => r.id);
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
            setWhere: sql`excluded.version > ${posts.version} and ${posts.studioEditedAt} is null`,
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
      studioKept,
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

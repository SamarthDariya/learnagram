import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import type { PostDraft } from "@/content/parsePost";
import { postProblems } from "@/content/postRules";
import type { Concept, Post, PostStatus, PostTemplate, TopicId } from "@/content/types";
import type { DB } from "@/db";
import { concepts, events, posts, postTemplates, postVersions, users } from "@/db/schema";
import { ID_PATTERN, RESERVED_IDS } from "@/content/importBatch";

/**
 * What the Creator Studio reads and writes (#25). Rules:
 * - Drafts can be saved unfinished. Publishing runs postProblems, the same check as the tests,
 *   the seed and the import.
 * - Every publish gets a new version and a snapshot in post_versions. A published post changes
 *   only by publishing again, so readers never see half-finished edits.
 * - Post ids never change and posts are never deleted (saves and progress point at them):
 *   retire a post by unpublishing or rejecting it.
 * - Each write names the updatedAt it started from; if the post changed since, it's refused,
 *   so two open tabs can't overwrite each other.
 */

export type StudioResult<T> = { ok: true; value: T } | { ok: false; status: number; error: string; problems?: string[] };

const fail = (status: number, error: string, problems?: string[]): { ok: false; status: number; error: string; problems?: string[] } => ({ ok: false, status, error, problems });

export interface StudioListItem {
  id: string;
  title: string;
  topic: TopicId;
  templateId: string;
  creatorId: string;
  status: PostStatus;
  version: number;
  hook: string;
  updatedAt: string;
  /** "Report a mistake" events in the last 30 days */
  reports: number;
}

export async function listStudioPosts(db: DB): Promise<StudioListItem[]> {
  const reports = db
    .select({ post: sql<string>`${events.props}->>'post'`.as("post"), n: sql<number>`count(*)::int`.as("n") })
    .from(events)
    .where(and(eq(events.type, "report"), sql`${events.clientTs} > now() - interval '30 days'`))
    .groupBy(sql`1`)
    .as("r");
  const rows = await db
    .select({
      id: posts.id,
      title: concepts.title,
      topic: concepts.topic,
      templateId: posts.templateId,
      creatorId: posts.creatorId,
      status: posts.status,
      version: posts.version,
      hook: posts.hook,
      updatedAt: posts.updatedAt,
      reports: sql<number>`coalesce(${reports.n}, 0)`,
    })
    .from(posts)
    .innerJoin(concepts, eq(concepts.id, posts.conceptId))
    .leftJoin(reports, eq(reports.post, posts.id))
    .orderBy(desc(posts.updatedAt));
  return rows.map((r) => ({ ...r, topic: r.topic as TopicId, updatedAt: r.updatedAt.toISOString() }));
}

export interface StudioPost {
  post: Post;
  updatedAt: string;
  versions: { version: number; createdAt: string; publishedBy: string | null }[];
  reports: { v: number | null; reason: string; slide: string | null; at: string }[];
}

type PostRow = typeof posts.$inferSelect;

const opt = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

function toPost(r: PostRow): Post {
  const p: Post = {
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
  };
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined)) as Post;
}

export async function getStudioPost(db: DB, id: string): Promise<StudioPost | undefined> {
  const [row] = await db.select().from(posts).where(eq(posts.id, id));
  if (!row) return undefined;
  const [versions, reports] = await Promise.all([
    db
      .select({ version: postVersions.version, createdAt: postVersions.createdAt, publishedBy: users.email })
      .from(postVersions)
      .leftJoin(users, eq(users.id, postVersions.publishedBy))
      .where(eq(postVersions.postId, id))
      .orderBy(desc(postVersions.version)),
    db
      .select({ props: events.props, at: events.clientTs })
      .from(events)
      .where(and(eq(events.type, "report"), sql`${events.props}->>'post' = ${id}`))
      .orderBy(desc(events.clientTs))
      .limit(50),
  ]);
  return {
    post: toPost(row),
    updatedAt: row.updatedAt.toISOString(),
    versions: versions.map((v) => ({ version: v.version, createdAt: v.createdAt.toISOString(), publishedBy: v.publishedBy })),
    reports: reports.map((r) => ({
      v: typeof r.props?.v === "number" ? r.props.v : null,
      reason: typeof r.props?.reason === "string" ? r.props.reason : "unknown",
      slide: typeof r.props?.slide === "string" ? r.props.slide : null,
      at: r.at.toISOString(),
    })),
  };
}

const draftColumns = (d: PostDraft) => ({
  conceptId: d.conceptId,
  templateId: d.templateId,
  difficulty: d.difficulty,
  hook: d.hook,
  summary: d.summary,
  takeaway: d.takeaway,
  question: d.question ?? null,
  deeper: d.deeper ?? null,
  blocks: d.blocks,
  source: d.source ?? null,
});

async function refsProblems(db: Pick<DB, "select">, d: PostDraft): Promise<string[]> {
  const [c] = await db.select({ id: concepts.id }).from(concepts).where(eq(concepts.id, d.conceptId));
  const [t] = await db.select({ id: postTemplates.id }).from(postTemplates).where(eq(postTemplates.id, d.templateId));
  return [...(c ? [] : [`unknown concept "${d.conceptId}"`]), ...(t ? [] : [`unknown format "${d.templateId}"`])];
}

/** A new draft. The id is chosen once, here, and never changes. */
export async function createDraft(db: DB, d: PostDraft, creatorId: string): Promise<StudioResult<{ updatedAt: string }>> {
  if (!ID_PATTERN.test(d.id)) return fail(400, "bad_id", ["id must be lowercase letters, digits and dashes"]);
  if (RESERVED_IDS.has(d.id)) return fail(400, "bad_id", [`"${d.id}" can't be used as an id`]);
  const refs = await refsProblems(db, d);
  if (refs.length) return fail(400, "bad_refs", refs);
  const now = new Date();
  const rows = await db
    .insert(posts)
    .values({ id: d.id, creatorId, status: "draft", version: 1, ...draftColumns(d), updatedAt: now, studioEditedAt: now })
    .onConflictDoNothing()
    .returning({ id: posts.id });
  if (!rows.length) return fail(409, "id_taken", [`a post with id "${d.id}" already exists`]);
  return { ok: true, value: { updatedAt: now.toISOString() } };
}

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

/** Locks the post and checks nobody changed it since `base` (the updatedAt the editor loaded). */
async function lockFresh(tx: Tx, id: string, base: string): Promise<StudioResult<PostRow>> {
  const [row] = await tx.select().from(posts).where(eq(posts.id, id)).for("update");
  if (!row) return fail(404, "not_found");
  if (row.updatedAt.getTime() !== new Date(base).getTime()) return fail(409, "changed", ["this post changed since you opened it: reload to see the latest"]);
  return { ok: true, value: row };
}

/** Saves an unfinished draft. Published posts change only by publishing again. */
export async function saveDraft(db: DB, d: PostDraft, base: string): Promise<StudioResult<{ updatedAt: string }>> {
  return db.transaction(async (tx) => {
    const cur = await lockFresh(tx, d.id, base);
    if (!cur.ok) return cur;
    if (cur.value.status === "published") return fail(409, "published", ["published posts change by publishing an update"]);
    const refs = await refsProblems(tx, d);
    if (refs.length) return fail(400, "bad_refs", refs);
    const now = new Date();
    await tx.update(posts).set({ ...draftColumns(d), updatedAt: now, studioEditedAt: now }).where(eq(posts.id, d.id));
    return { ok: true, value: { updatedAt: now.toISOString() } };
  });
}

/** JSON with object keys sorted (jsonb doesn't keep key order), so equal content compares equal. */
const canonical = (v: unknown): string =>
  JSON.stringify(v, (_k, x: unknown) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : x,
  );

/** Whether two posts say the same thing: content fields only (not id, status, version or creator). */
export const sameContent = (a: PostDraft, b: PostDraft): boolean => canonical(draftColumns(a)) === canonical(draftColumns(b));

/**
 * Publishes the given content: checks it, gives it the next version, stores a snapshot and makes
 * it live. Used both for a first publish and for updating a published post.
 * Content equal to the latest snapshot never gets a new version (#35): a published post refuses it
 * ("unchanged"); a post unpublished back to draft and published again unchanged goes live again as
 * that same version, with no new snapshot (it's the very text readers already had).
 */
export async function publishPost(db: DB, d: PostDraft, base: string, adminId: string): Promise<StudioResult<{ updatedAt: string; version: number }>> {
  return db.transaction(async (tx) => {
    const cur = await lockFresh(tx, d.id, base);
    if (!cur.ok) return cur;
    if (cur.value.status === "rejected") return fail(409, "rejected", ["a rejected post goes back to draft before it can be published"]);
    const [latest] = await tx
      .select({ version: postVersions.version, snapshot: postVersions.snapshot })
      .from(postVersions)
      .where(eq(postVersions.postId, d.id))
      .orderBy(desc(postVersions.version))
      .limit(1);
    const unchanged = !!latest && sameContent(d, latest.snapshot);
    if (unchanged && cur.value.status === "published") return fail(409, "unchanged", ["nothing changed since the published version"]);
    const [template] = await tx.select().from(postTemplates).where(eq(postTemplates.id, d.templateId));
    // never published: keep its version (1 for a new draft); unchanged: the snapshot's version;
    // otherwise one past the highest seen
    const version = !latest ? cur.value.version : unchanged ? latest.version : Math.max(latest.version, cur.value.version) + 1;
    const post: Post = { ...d, creatorId: cur.value.creatorId, status: "published", version };
    const problems = [...(await refsProblems(tx, d)), ...postProblems(post, template)];
    if (problems.length) return fail(400, "not_ready", problems);
    const now = new Date();
    await tx
      .update(posts)
      .set({ ...draftColumns(d), status: "published", version, updatedAt: now, studioEditedAt: now, publishedAt: cur.value.publishedAt ?? now })
      .where(eq(posts.id, d.id));
    if (!unchanged) await tx.insert(postVersions).values({ postId: d.id, version, snapshot: post, publishedBy: adminId });
    return { ok: true, value: { updatedAt: now.toISOString(), version } };
  });
}

/** Status changes other than publishing. A published post can only be taken back to draft. */
const MOVES: Record<PostStatus, PostStatus[]> = {
  draft: ["in_review", "rejected"],
  in_review: ["draft", "rejected"],
  rejected: ["draft"],
  published: ["draft"],
};

export async function setPostStatus(db: DB, id: string, to: PostStatus, base: string): Promise<StudioResult<{ updatedAt: string }>> {
  return db.transaction(async (tx) => {
    const cur = await lockFresh(tx, id, base);
    if (!cur.ok) return cur;
    if (!MOVES[cur.value.status].includes(to)) return fail(400, "bad_move", [`can't go from ${cur.value.status} to ${to}`]);
    const now = new Date();
    // a status change marks the post as the Studio's (so the content files leave it alone) but isn't
    // a content edit: keep the first mark, so an imported draft that was rejected can be re-imported
    await tx
      .update(posts)
      .set({ status: to, updatedAt: now, studioEditedAt: cur.value.studioEditedAt ?? now })
      .where(eq(posts.id, id));
    return { ok: true, value: { updatedAt: now.toISOString() } };
  });
}

export async function listConcepts(db: DB): Promise<Concept[]> {
  const rows = await db.select().from(concepts).orderBy(concepts.title);
  return rows.map((r) => ({ id: r.id, title: r.title, topic: r.topic as TopicId, prerequisites: r.prerequisites.length ? r.prerequisites : undefined, related: r.related.length ? r.related : undefined }));
}

export async function createConcept(db: DB, c: Concept): Promise<StudioResult<Concept>> {
  const links = [...(c.related ?? []), ...(c.prerequisites ?? [])];
  if (links.length) {
    const known = new Set((await db.select({ id: concepts.id }).from(concepts)).map((r) => r.id));
    const missing = links.filter((id) => !known.has(id));
    if (missing.length) return fail(400, "bad_refs", missing.map((id) => `unknown concept "${id}"`));
  }
  const rows = await db
    .insert(concepts)
    .values({ id: c.id, title: c.title, topic: c.topic, related: c.related ?? [], prerequisites: c.prerequisites ?? [], studioCreatedAt: new Date() })
    .onConflictDoNothing()
    .returning({ id: concepts.id });
  if (!rows.length) return fail(409, "id_taken", [`a concept with id "${c.id}" already exists`]);
  return { ok: true, value: c };
}

export async function listTemplates(db: DB): Promise<PostTemplate[]> {
  const rows = await db.select().from(postTemplates).orderBy(postTemplates.name);
  return rows.map((r) => ({ id: r.id, name: r.name, plural: r.plural, emoji: r.emoji, coverHint: r.coverHint, slots: r.slots, requiresSource: r.requiresSource, builtIn: r.builtIn }));
}

/** Most posts one bulk publish takes. */
export const MAX_BULK_PUBLISH = 100;

export type BulkPublishResult = { id: string; ok: true; version: number } | { id: string; ok: false; problems: string[] };

/**
 * Publishes several posts as they are saved, each exactly as publishPost would (checks, next
 * version, snapshot), one at a time: a post that isn't ready, or changed since the list was
 * loaded (`base`), is skipped with its reasons and the others still go live.
 */
export async function publishMany(db: DB, items: { id: string; base: string }[], adminId: string): Promise<BulkPublishResult[]> {
  const results: BulkPublishResult[] = [];
  for (const { id, base } of items) {
    // just the post: versions and reports (getStudioPost) aren't needed here
    const [row] = await db.select().from(posts).where(eq(posts.id, id));
    if (!row) {
      results.push({ id, ok: false, problems: ["no post with this id"] });
      continue;
    }
    if (row.status === "published") {
      results.push({ id, ok: false, problems: ["already published"] });
      continue;
    }
    const p = toPost(row);
    const draft: PostDraft = { id: p.id, conceptId: p.conceptId, templateId: p.templateId, difficulty: p.difficulty, hook: p.hook, summary: p.summary, takeaway: p.takeaway, question: p.question, deeper: p.deeper, source: p.source, blocks: p.blocks };
    const r = await publishPost(db, draft, base, adminId);
    results.push(r.ok ? { id, ok: true, version: r.value.version } : { id, ok: false, problems: r.problems?.length ? r.problems : [r.error] });
  }
  return results;
}

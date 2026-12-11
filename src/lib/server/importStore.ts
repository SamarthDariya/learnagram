import "server-only";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { checkBatch, type Batch } from "@/content/importBatch";
import type { PostDraft } from "@/content/parsePost";
import type { PostStatus, TopicId } from "@/content/types";
import type { DB } from "@/db";
import { concepts, paths, posts, postTemplates } from "@/db/schema";
import { seedCatalog } from "./content";
import type { Catalog } from "./contentStore";

/**
 * Bulk import (#26). Every post lands as a draft of the official creator, owned by the Studio
 * (the content files never change it). Importing the same batch again updates its drafts, but
 * (back to draft) but never a post that is published, was edited in the Studio since its import,
 * or wasn't imported. With `replaceEdited`, drafts changed in the Studio since their import are
 * replaced too (published posts never are).
 * Concepts in the batch are created when missing (never with a content file's id); an existing
 * concept is left as it is. A status change in the Studio (e.g. reject) isn't an edit here.
 * Every batch names its series (#65). Posts, concepts and paths remember the series that imported
 * them, and a batch of another series can't update or reuse them: a clash is a problem, not an
 * update. Rows imported before series existed join the first series that imports them again.
 */

export type PostAction = { id: string; action: "create" | "update" | "skip"; reason?: string; notReady: string[] };
/** `differs`: fields where the batch's concept isn't what's saved (left unchanged; edit it elsewhere) */
export type ConceptAction = { id: string; action: "create" | "exists"; differs?: string[] };
/** `published`: how many of its posts are published now (the rest show up once published) */
export type PathAction = { id: string; name: string; action: "create" | "update"; posts: number; published: number };
export interface ImportReport {
  /** the batch's series: its posts, concepts and paths belong to it */
  series: string;
  problems: string[];
  /** rows imported before series existed that this import takes over for its series (content unchanged unless updated) */
  joins: { posts: string[]; concepts: string[]; paths: string[] };
  /** worth a look but not stopping the import, e.g. a post linked to another series' concept */
  warnings: string[];
  posts: PostAction[];
  concepts: ConceptAction[];
  paths: PathAction[];
}

type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const columns = (d: PostDraft) => ({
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

const EDITED = "edited in the Studio since it was imported";
/** Why a saved post can't be updated by the import ("skip"), or a note on the update. */
function decide(row: { status: PostStatus; importedAt: Date | null; studioEditedAt: Date | null }, replaceEdited: boolean): { skip?: string; note?: string } {
  if (!row.importedAt) return { skip: "a post with this id already exists and wasn't imported" };
  if (row.status === "published") return { skip: "already published: change it in the Studio" };
  // publishing and unpublishing count as Studio changes too
  if (row.studioEditedAt && row.studioEditedAt > row.importedAt) {
    if (!replaceEdited) return { skip: EDITED };
    // "replace edited" is for drafts only: a post in review or rejected keeps its edits
    if (row.status !== "draft") return { skip: `${row.status === "in_review" ? "in review" : "rejected"} and ${EDITED}: move it back to draft to replace it` };
    return { note: "replaces the changes made in the Studio" };
  }
  return {};
}

async function plan(tx: Tx, batch: Batch, files: Catalog, replaceEdited: boolean): Promise<ImportReport> {
  const ids = batch.posts.map((p) => p.id);
  // one after another: a transaction is one connection, and pg refuses overlapping queries on it (from pg 9)
  const conceptRows = await tx.select().from(concepts);
  const templateRows = await tx.select().from(postTemplates);
  const postRows = ids.length ? await tx.select().from(posts).where(inArray(posts.id, ids)).for("update") : [];
  const allPosts = await tx.select({ id: posts.id, status: posts.status, conceptId: posts.conceptId }).from(posts);
  const pathRows = await tx.select({ id: paths.id, importSeries: paths.importSeries, postIds: paths.postIds }).from(paths);
  const publishedPosts = new Set([...allPosts.filter((r) => r.status === "published").map((r) => r.id), ...files.posts.filter((p) => p.status === "published").map((p) => p.id)]);
  const existingConcepts = new Set(conceptRows.map((r) => r.id));
  const savedConcept = new Map(conceptRows.map((r) => [r.id, r]));
  const fileIds = new Set(files.posts.map((p) => p.id));
  const fileConcepts = new Set(files.concepts.map((c) => c.id));
  const check = checkBatch(batch, {
    concepts: existingConcepts,
    templates: new Map(
      templateRows.map((t) => [t.id, { id: t.id, name: t.name, plural: t.plural, emoji: t.emoji, coverHint: t.coverHint, slots: t.slots, requiresSource: t.requiresSource, builtIn: t.builtIn }]),
    ),
    posts: new Set([...allPosts.map((r) => r.id), ...fileIds]),
    codePaths: new Set((files.paths ?? []).map((p) => p.id)),
    conceptTopics: new Map([...files.concepts.map((c): [string, TopicId] => [c.id, c.topic]), ...conceptRows.map((r): [string, TopicId] => [r.id, r.topic as TopicId])]),
    postConcepts: new Map([...files.posts.map((p): [string, string] => [p.id, p.conceptId]), ...allPosts.map((r): [string, string] => [r.id, r.conceptId])]),
  });
  const savedPaths = new Map(pathRows.map((r) => [r.id, r]));
  const byId = new Map(postRows.map((r) => [r.id, r]));
  const problems = [...check.problems];
  const series = batch.series;
  const clash = (kind: string, id: string, other: string | null) =>
    other && other !== series ? `${kind} ${id}: this id is already used by series "${other}": pick another id` : null;
  const joins: ImportReport["joins"] = { posts: [], concepts: [], paths: [] };
  const warnings: string[] = [];
  const postActions: PostAction[] = batch.posts.map((p) => {
    const notReady = check.notReady.get(p.id) ?? [];
    if (fileIds.has(p.id) && !byId.has(p.id)) problems.push(`post ${p.id}: this id belongs to a content file`);
    const row = byId.get(p.id);
    if (!row) return { id: p.id, action: "create", notReady };
    const taken = row.importedAt ? clash("post", p.id, row.importSeries) : null;
    if (taken) {
      problems.push(taken);
      return { id: p.id, action: "skip", reason: `belongs to series "${row.importSeries}"`, notReady };
    }
    // imported before series existed: listed in this batch, so it joins this series (even if skipped: only the owner changes)
    if (row.importedAt && !row.importSeries) joins.posts.push(p.id);
    const d = decide(row, replaceEdited);
    if (d.skip) return { id: p.id, action: "skip", reason: d.skip, notReady };
    return d.note ? { id: p.id, action: "update", reason: d.note, notReady } : { id: p.id, action: "update", notReady };
  });
  // a content file's concept that the seed hasn't added yet: creating it here would make it a
  // Studio concept, and the next seed would stop on the clash
  for (const c of batch.concepts) if (fileConcepts.has(c.id) && !existingConcepts.has(c.id)) problems.push(`concept ${c.id}: this id belongs to a content file`);
  const batchConcepts = new Set(batch.concepts.map((c) => c.id));
  for (const c of batch.concepts) {
    const saved = savedConcept.get(c.id);
    const taken = clash("concept", c.id, saved?.importSeries ?? null);
    if (taken) problems.push(taken);
    // made by an import or the Studio before series existed (content-file concepts have no studioCreatedAt and stay unowned)
    else if (saved && !saved.importSeries && saved.studioCreatedAt) joins.concepts.push(c.id);
  }
  const knownPosts = new Set([...allPosts.map((r) => r.id), ...fileIds]);
  for (const p of batch.paths ?? []) {
    const saved = savedPaths.get(p.id);
    const taken = clash("path", p.id, saved?.importSeries ?? null);
    if (taken) {
      problems.push(taken);
      continue; // another series' path: the problem says it all
    }
    if (saved && !saved.importSeries) joins.paths.push(p.id);
    // a path is replaced whole: an older batch of the series would shrink it (posts that no longer exist don't count)
    const listed = new Set(p.postIds);
    const dropped = saved ? saved.postIds.filter((id) => !listed.has(id) && knownPosts.has(id)) : [];
    if (dropped.length)
      warnings.push(`path ${p.id} would lose ${dropped.length} of its posts (${dropped.slice(0, 5).join(", ")}${dropped.length > 5 ? ", …" : ""}): is this an older batch?`);
  }
  // linking a post to an existing concept is allowed, but another series' concept is worth a second look
  for (const p of batch.posts) {
    const owner = batchConcepts.has(p.conceptId) ? null : savedConcept.get(p.conceptId)?.importSeries;
    if (owner && owner !== series) warnings.push(`post ${p.id} is about concept ${p.conceptId} of series "${owner}": it shares that concept's progress and reviews`);
  }
  return {
    series,
    problems,
    joins,
    warnings,
    posts: postActions,
    paths: (batch.paths ?? []).map((p): PathAction => ({
      id: p.id,
      name: p.name,
      action: savedPaths.has(p.id) ? "update" : "create",
      posts: p.postIds.length,
      published: p.postIds.filter((id) => publishedPosts.has(id)).length,
    })),
    concepts: batch.concepts.map((c): ConceptAction => {
      const saved = savedConcept.get(c.id);
      if (!saved) return { id: c.id, action: "create" };
      // links are sets: the same concepts in another order aren't a difference
      const same = (a: string[], b: string[]) => {
        const [x, y] = [[...a].sort(), [...b].sort()];
        return x.length === y.length && x.every((v, i) => v === y[i]);
      };
      const differs = [
        saved.title !== c.title && "title",
        saved.topic !== c.topic && "topic",
        !same(saved.related, c.related ?? []) && "related",
        !same(saved.prerequisites, c.prerequisites ?? []) && "learn first",
      ].filter((x): x is string => !!x);
      return differs.length ? { id: c.id, action: "exists", differs } : { id: c.id, action: "exists" };
    }),
  };
}

/** Postgres unique violation: a Studio draft or concept took one of the batch's ids meanwhile. */
export function isIdClash(e: unknown): boolean {
  // drizzle wraps the driver's error (DrizzleQueryError) and keeps it as `cause`
  for (let x = e, depth = 0; x && typeof x === "object" && depth < 3; x = (x as { cause?: unknown }).cause, depth++)
    if ((x as { code?: unknown }).code === "23505") return true;
  return false;
}

/** Checks a batch against the database; with `write`, imports it (all or nothing). */
export async function importBatch(db: DB, batch: Batch, opts: { write: boolean; creatorId: string; files?: Catalog; replaceEdited?: boolean }): Promise<ImportReport> {
  return db.transaction(async (tx) => {
    // one import at a time: two imports of the same new ids would otherwise both plan "create"
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('learnagram:import'))`);
    const report = await plan(tx, batch, opts.files ?? seedCatalog(), opts.replaceEdited === true);
    if (!opts.write || report.problems.length) return report;
    const now = new Date();
    const newConcepts = batch.concepts.filter((c) => report.concepts.some((a) => a.id === c.id && a.action === "create"));
    if (newConcepts.length)
      await tx.insert(concepts).values(
        newConcepts.map((c) => ({ id: c.id, title: c.title, topic: c.topic, related: c.related ?? [], prerequisites: c.prerequisites ?? [], studioCreatedAt: now, importSeries: batch.series })),
      );
    // rows from before series existed join this one (listed in report.joins, so Check showed it)
    if (report.joins.concepts.length) await tx.update(concepts).set({ importSeries: batch.series }).where(and(inArray(concepts.id, report.joins.concepts), isNull(concepts.importSeries)));
    if (report.joins.posts.length) await tx.update(posts).set({ importSeries: batch.series }).where(and(inArray(posts.id, report.joins.posts), isNull(posts.importSeries)));
    const action = new Map(report.posts.map((a) => [a.id, a.action]));
    const created = batch.posts.filter((p) => action.get(p.id) === "create");
    if (created.length)
      await tx.insert(posts).values(
        created.map((p) => ({ id: p.id, creatorId: opts.creatorId, status: "draft" as const, version: 1, ...columns(p), updatedAt: now, studioEditedAt: now, importedAt: now, importSeries: batch.series })),
      );
    for (const p of batch.posts.filter((x) => action.get(x.id) === "update"))
      // back to draft: a fixed batch re-enters review, even if the earlier import was rejected
      await tx.update(posts).set({ ...columns(p), status: "draft", updatedAt: now, studioEditedAt: now, importedAt: now, importSeries: batch.series }).where(eq(posts.id, p.id));
    for (const p of batch.paths ?? []) {
      const fields = { name: p.name, topic: p.topic, description: p.description, postIds: p.postIds, importSeries: batch.series, updatedAt: now };
      await tx
        .insert(paths)
        .values({ id: p.id, creatorId: opts.creatorId, ...fields, createdAt: now })
        .onConflictDoUpdate({ target: paths.id, set: fields });
    }
    return report;
  });
}

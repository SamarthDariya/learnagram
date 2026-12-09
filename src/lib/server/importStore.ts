import "server-only";
import { eq, inArray } from "drizzle-orm";
import { checkBatch, type Batch } from "@/content/importBatch";
import type { PostDraft } from "@/content/parsePost";
import type { PostStatus } from "@/content/types";
import type { DB } from "@/db";
import { concepts, posts, postTemplates } from "@/db/schema";
import { seedCatalog } from "./content";
import type { Catalog } from "./contentStore";

/**
 * Bulk import (#26). Every post lands as a draft of the official creator, owned by the Studio
 * (the content files never change it). Importing the same batch again updates its drafts, but
 * (back to draft) but never a post that is published, was edited in the Studio since its import,
 * or wasn't imported.
 * Concepts in the batch are created when missing (never with a content file's id); an existing
 * concept is left as it is. A status change in the Studio (e.g. reject) isn't an edit here.
 */

export type PostAction = { id: string; action: "create" | "update" | "skip"; reason?: string; notReady: string[] };
export type ConceptAction = { id: string; action: "create" | "exists" };
export interface ImportReport {
  problems: string[];
  posts: PostAction[];
  concepts: ConceptAction[];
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

const skipReason = (row: { status: PostStatus; importedAt: Date | null; studioEditedAt: Date | null }): string | undefined => {
  if (!row.importedAt) return "a post with this id already exists and wasn't imported";
  if (row.status === "published") return "already published: change it in the Studio";
  if (row.studioEditedAt && row.studioEditedAt > row.importedAt) return "edited in the Studio since it was imported";
  return undefined;
};

async function plan(tx: Tx, batch: Batch, files: Catalog): Promise<ImportReport> {
  const ids = batch.posts.map((p) => p.id);
  const [conceptRows, templateRows, postRows] = await Promise.all([
    tx.select({ id: concepts.id }).from(concepts),
    tx.select().from(postTemplates),
    ids.length ? tx.select().from(posts).where(inArray(posts.id, ids)).for("update") : Promise.resolve([]),
  ]);
  const existingConcepts = new Set(conceptRows.map((r) => r.id));
  const fileIds = new Set(files.posts.map((p) => p.id));
  const fileConcepts = new Set(files.concepts.map((c) => c.id));
  const check = checkBatch(batch, {
    concepts: existingConcepts,
    templates: new Map(
      templateRows.map((t) => [t.id, { id: t.id, name: t.name, plural: t.plural, emoji: t.emoji, coverHint: t.coverHint, slots: t.slots, requiresSource: t.requiresSource, builtIn: t.builtIn }]),
    ),
  });
  const byId = new Map(postRows.map((r) => [r.id, r]));
  const problems = [...check.problems];
  const postActions: PostAction[] = batch.posts.map((p) => {
    const notReady = check.notReady.get(p.id) ?? [];
    if (fileIds.has(p.id) && !byId.has(p.id)) problems.push(`post ${p.id}: this id belongs to a content file`);
    const row = byId.get(p.id);
    if (!row) return { id: p.id, action: "create", notReady };
    const reason = skipReason(row);
    return reason ? { id: p.id, action: "skip", reason, notReady } : { id: p.id, action: "update", notReady };
  });
  // a content file's concept that the seed hasn't added yet: creating it here would make it a
  // Studio concept, and the next seed would stop on the clash
  for (const c of batch.concepts) if (fileConcepts.has(c.id) && !existingConcepts.has(c.id)) problems.push(`concept ${c.id}: this id belongs to a content file`);
  return {
    problems,
    posts: postActions,
    concepts: batch.concepts.map((c) => ({ id: c.id, action: existingConcepts.has(c.id) ? "exists" : "create" })),
  };
}

/** Checks a batch against the database; with `write`, imports it (all or nothing). */
export async function importBatch(db: DB, batch: Batch, opts: { write: boolean; creatorId: string; files?: Catalog }): Promise<ImportReport> {
  return db.transaction(async (tx) => {
    const report = await plan(tx, batch, opts.files ?? seedCatalog());
    if (!opts.write || report.problems.length) return report;
    const now = new Date();
    const newConcepts = batch.concepts.filter((c) => report.concepts.some((a) => a.id === c.id && a.action === "create"));
    if (newConcepts.length)
      await tx.insert(concepts).values(
        newConcepts.map((c) => ({ id: c.id, title: c.title, topic: c.topic, related: c.related ?? [], prerequisites: c.prerequisites ?? [], studioCreatedAt: now })),
      );
    const action = new Map(report.posts.map((a) => [a.id, a.action]));
    const created = batch.posts.filter((p) => action.get(p.id) === "create");
    if (created.length)
      await tx.insert(posts).values(
        created.map((p) => ({ id: p.id, creatorId: opts.creatorId, status: "draft" as const, version: 1, ...columns(p), updatedAt: now, studioEditedAt: now, importedAt: now })),
      );
    for (const p of batch.posts.filter((x) => action.get(x.id) === "update"))
      // back to draft: a fixed batch re-enters review, even if the earlier import was rejected
      await tx.update(posts).set({ ...columns(p), status: "draft", updatedAt: now, studioEditedAt: now, importedAt: now }).where(eq(posts.id, p.id));
    return report;
  });
}

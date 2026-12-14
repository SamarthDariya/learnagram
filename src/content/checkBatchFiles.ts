import { checkBatch, parseBatch, type Batch } from "./importBatch";
import type { PostTemplate, TopicId } from "./types";

/**
 * The file side of `npm run content:check` (scripts/checkBatch.ts), without a database or file system.
 * Batches checked together are one release: a concept defined in one file counts as known in the
 * others (day 2 of a series may link day 1's), and an id used by two different series is a clash (#65).
 */

/** a file as read from disk: its JSON, or why it couldn't be read */
export type BatchFile = { file: string; raw: unknown } | { file: string; error: string };

export interface BatchFileResult {
  file: string;
  /** parsed, when the JSON had the batch's shape */
  batch?: Batch;
  /** stop the import (empty: it can be imported) */
  problems: string[];
  /** per post: what still stops it from being published */
  notReady: Map<string, string[]>;
  /** worth a look, never stopping the import */
  warnings: string[];
}

/** What exists outside the files: the content files' concepts, posts, formats and code paths. */
export interface Existing {
  concepts: readonly { id: string; topic: TopicId }[];
  posts: readonly { id: string; conceptId: string }[];
  templates: readonly PostTemplate[];
  codePaths: readonly string[];
}

export function checkBatchFiles(files: readonly BatchFile[], existing: Existing, topics: readonly string[]): BatchFileResult[] {
  const results: BatchFileResult[] = files.map((f) => {
    if ("error" in f) return { file: f.file, problems: [f.error], notReady: new Map(), warnings: [] };
    const parsed = parseBatch(f.raw, topics);
    return parsed.ok
      ? { file: f.file, batch: parsed.value, problems: [], notReady: new Map(), warnings: [] }
      : { file: f.file, problems: parsed.problems, notReady: new Map(), warnings: [] };
  });
  const batches = results.filter((r): r is BatchFileResult & { batch: Batch } => !!r.batch);

  // Where each concept is defined in the files. The first file wins, as in the import, where a
  // concept that already exists is never changed.
  const conceptFile = new Map<string, BatchFileResult & { batch: Batch }>();
  const conceptTopic = new Map<string, TopicId>(existing.concepts.map((c) => [c.id, c.topic]));
  const existingConcepts = new Set(existing.concepts.map((c) => c.id));
  for (const r of batches)
    for (const c of r.batch.concepts) {
      if (!conceptFile.has(c.id) && !existingConcepts.has(c.id)) conceptFile.set(c.id, r);
      if (!conceptTopic.has(c.id)) conceptTopic.set(c.id, c.topic);
    }
  const existingPosts = new Set(existing.posts.map((p) => p.id));
  /** "post:id" → the series and file that used it first */
  const owners = new Map<string, { series: string; file: string }>();

  for (const r of batches) {
    const { batch } = r;
    const others = batches.filter((o) => o !== r).map((o) => o.batch);
    const check = checkBatch(batch, {
      concepts: new Set([...existingConcepts, ...conceptFile.keys()]),
      templates: new Map(existing.templates.map((t) => [t.id, t])),
      codePaths: new Set(existing.codePaths),
      conceptTopics: conceptTopic,
      postConcepts: new Map([...existing.posts.map((p): [string, string] => [p.id, p.conceptId]), ...others.flatMap((b) => b.posts.map((p): [string, string] => [p.id, p.conceptId]))]),
    });
    r.problems.push(...check.problems, ...batch.posts.filter((p) => existingPosts.has(p.id)).map((p) => `post ${p.id}: this id belongs to a content file`));
    r.notReady = check.notReady;
    const used: [string, string][] = [
      ...batch.posts.map((p): [string, string] => ["post", p.id]),
      ...batch.concepts.map((c): [string, string] => ["concept", c.id]),
      ...(batch.paths ?? []).map((p): [string, string] => ["path", p.id]),
    ];
    for (const [kind, id] of used) {
      const first = owners.get(`${kind}:${id}`);
      if (!first) owners.set(`${kind}:${id}`, { series: batch.series, file: r.file });
      else if (first.series !== batch.series) r.problems.push(`${kind} ${id}: already used by series "${first.series}" in ${first.file}`);
    }
    // a concept an earlier file already defines is created from that file and never changed
    for (const c of batch.concepts) {
      const first = conceptFile.get(c.id);
      const topic = first?.batch.concepts.find((x) => x.id === c.id)?.topic;
      if (first && first !== r && topic !== c.topic)
        r.warnings.push(`concept ${c.id} is also defined in ${first.file} with topic "${topic}": the import keeps the first, so "${c.topic}" here is ignored`);
    }
    // the same warning the Studio's Check gives once that series is in the database
    const own = new Set(batch.concepts.map((c) => c.id));
    for (const p of batch.posts) {
      const from = own.has(p.conceptId) ? undefined : conceptFile.get(p.conceptId);
      if (from && from.batch.series !== batch.series)
        r.warnings.push(`post ${p.id} is about concept ${p.conceptId} of series "${from.batch.series}" (${from.file}): it shares that concept's progress and reviews`);
    }
  }

  // A batch that needs another file's concepts can only be imported after that file, so it fails
  // when that file does. Repeat until nothing changes (a chain of days fails from its broken link on).
  for (let changed = true; changed; ) {
    changed = false;
    for (const r of batches) {
      if (r.problems.length) continue;
      const own = new Set(r.batch.concepts.map((c) => c.id));
      const links = [...r.batch.posts.map((p) => p.conceptId), ...r.batch.concepts.flatMap((c) => [...(c.related ?? []), ...(c.prerequisites ?? [])])];
      const broken = [...new Set(links)].flatMap((id) => {
        const from = own.has(id) ? undefined : conceptFile.get(id);
        return from && from.problems.length ? [`concept ${id} comes from ${from.file}, which can't be imported`] : [];
      });
      if (broken.length) {
        r.problems.push(...broken);
        changed = true;
      }
    }
  }
  return results;
}

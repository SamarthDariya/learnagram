import { parseConcept, parsePostDraft, type PostDraft } from "./parsePost";
import { postProblems } from "./postRules";
import type { Concept, PostTemplate } from "./types";

/**
 * Bulk import (#26): a batch is a JSON file of new concepts and post drafts.
 *
 *   { "concepts": [{ "id", "title", "topic", "related"?, "prerequisites"? }],
 *     "posts": [{ "id", "conceptId", "templateId", "difficulty", "hook", "summary", "takeaway",
 *                 "blocks": [...], "question"?, "deeper"?, "source"? }] }
 *
 * Posts use the same shape as the Studio editor (parsePostDraft) and are matched by id, so
 * importing a fixed batch again updates its drafts. Imports only ever create drafts.
 * Pure: used by the Studio import route and by `npm run content:check` (no database).
 */

export const MAX_BATCH_POSTS = 200;
export const MAX_BATCH_CONCEPTS = 100;
export const MAX_BATCH_BYTES = 2_000_000;

/** Ids that would clash with Studio pages (/studio/new, /studio/import). */
export const RESERVED_IDS = new Set(["new", "import"]);
export const POST_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

export interface Batch {
  concepts: Concept[];
  posts: PostDraft[];
}

export type BatchResult<T> = { ok: true; value: T } | { ok: false; problems: string[] };

/** Shape only, with every problem named by its place in the file ("post 3 (id): ..."). */
export function parseBatch(raw: unknown, topics: readonly string[]): BatchResult<Batch> {
  const problems: string[] = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ok: false, problems: ['a batch is an object: { "concepts": [...], "posts": [...] }'] };
  const r = raw as Record<string, unknown>;
  const list = (v: unknown, name: string, max: number): unknown[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) return problems.push(`${name} must be a list`), [];
    if (v.length > max) return problems.push(`a batch can have at most ${max} ${name}`), [];
    return v;
  };
  const rawConcepts = list(r.concepts, "concepts", MAX_BATCH_CONCEPTS);
  const rawPosts = list(r.posts, "posts", MAX_BATCH_POSTS);
  if (!rawPosts.length && !rawConcepts.length && !problems.length) problems.push("the batch has no posts or concepts");

  const name = (x: unknown, i: number, kind: string) => {
    const id = x && typeof x === "object" && typeof (x as { id?: unknown }).id === "string" ? (x as { id: string }).id : "";
    return `${kind} ${i + 1}${id ? ` (${id})` : ""}`;
  };
  const concepts: Concept[] = [];
  rawConcepts.forEach((x, i) => {
    const c = parseConcept(x, topics);
    if (c.ok) concepts.push(c.value);
    else problems.push(...c.problems.map((p) => `${name(x, i, "concept")}: ${p}`));
  });
  const posts: PostDraft[] = [];
  rawPosts.forEach((x, i) => {
    const d = parsePostDraft(x);
    if (!d.ok) return problems.push(...d.problems.map((p) => `${name(x, i, "post")}: ${p}`));
    if (!POST_ID.test(d.value.id)) problems.push(`${name(x, i, "post")}: id must be lowercase letters, digits and dashes`);
    else if (RESERVED_IDS.has(d.value.id)) problems.push(`${name(x, i, "post")}: "${d.value.id}" can't be used as an id`);
    posts.push(d.value);
  });
  const dupes = (ids: string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  for (const id of dupes(posts.map((p) => p.id))) problems.push(`post id "${id}" appears more than once`);
  for (const id of dupes(concepts.map((c) => c.id))) problems.push(`concept id "${id}" appears more than once`);
  return problems.length ? { ok: false, problems } : { ok: true, value: { concepts, posts } };
}

export interface BatchCheck {
  /** stop the import: unknown concepts, formats or links */
  problems: string[];
  /** per post: what still stops it from being published (it can be imported as a draft) */
  notReady: Map<string, string[]>;
}

/**
 * Checks a parsed batch against what exists: concept and format ids, links between concepts.
 * `concepts` is every concept id that exists outside the batch.
 */
export function checkBatch(batch: Batch, existing: { concepts: ReadonlySet<string>; templates: ReadonlyMap<string, PostTemplate> }): BatchCheck {
  const problems: string[] = [];
  const known = new Set([...existing.concepts, ...batch.concepts.map((c) => c.id)]);
  for (const c of batch.concepts)
    for (const link of [...(c.related ?? []), ...(c.prerequisites ?? [])]) if (!known.has(link)) problems.push(`concept ${c.id}: links to unknown concept "${link}"`);
  const notReady = new Map<string, string[]>();
  for (const p of batch.posts) {
    if (!known.has(p.conceptId)) problems.push(`post ${p.id}: unknown concept "${p.conceptId}" (add it to the batch's concepts)`);
    const template = existing.templates.get(p.templateId);
    if (!template) problems.push(`post ${p.id}: unknown format "${p.templateId}"`);
    // creator, status and version are the server's; only the content is judged here
    const rules = postProblems({ ...p, creatorId: "import", status: "published", version: 1 }, template).filter((e) => !e.startsWith("unknown format"));
    if (rules.length) notReady.set(p.id, rules);
  }
  return { problems, notReady };
}

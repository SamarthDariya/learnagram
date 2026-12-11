import { parseConcept, parsePostDraft, type PostDraft } from "./parsePost";
import { postProblems } from "./postRules";
import { trackOfTopic } from "./topics";
import type { Concept, PathCard, PostTemplate, TopicId } from "./types";

/**
 * Bulk import (#26): a batch is a JSON file of new concepts and post drafts.
 *
 *   { "concepts": [{ "id", "title", "topic", "related"?, "prerequisites"? }],
 *     "posts": [{ "id", "conceptId", "templateId", "difficulty", "hook", "summary", "takeaway",
 *                 "blocks": [...], "question"?, "deeper"?, "source"? }],
 *     "paths": [{ "id", "name", "topic", "description", "postIds": [...] }] }
 *
 * A path lists post ids in reading order: posts in the batch, or posts that already exist. Importing
 * a path again replaces its name, description and list (so a batch lists the whole path so far).
 * Its unpublished posts are left out until they're published.
 *
 * Posts use the same shape as the Studio editor (parsePostDraft) and are matched by id, so
 * importing a fixed batch again updates its drafts. Imports only ever create drafts.
 * Pure: used by the Studio import route and by `npm run content:check` (no database).
 */

export const MAX_BATCH_POSTS = 200;
export const MAX_BATCH_CONCEPTS = 100;
export const MAX_BATCH_BYTES = 2_000_000;
export const MAX_BATCH_PATHS = 20;
export const MAX_PATH_POSTS = 300;

/** Ids that would clash with Studio pages (/studio/new, /studio/import). */
export const RESERVED_IDS = new Set(["new", "import"]);
/** Post, concept and path ids: lowercase letters, digits and dashes, at most 64 characters. */
export const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** A batch's series name (#65): short, since it's shown next to every clash. Lowercase letters, digits and dashes, at most 40. */
export const SERIES_PATTERN = /^[a-z0-9][a-z0-9-]{0,39}$/;

export interface Batch {
  /** which series the batch belongs to (e.g. "ddia"); its ids can't clash with another series' (#65) */
  series: string;
  concepts: Concept[];
  posts: PostDraft[];
  paths?: PathCard[];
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
  const series = typeof r.series === "string" ? r.series : "";
  if (!SERIES_PATTERN.test(series)) problems.push('series must name the series the batch belongs to: lowercase letters, digits and dashes, at most 40 characters (e.g. "ddia")');
  const rawConcepts = list(r.concepts, "concepts", MAX_BATCH_CONCEPTS);
  const rawPosts = list(r.posts, "posts", MAX_BATCH_POSTS);
  const rawPaths = list(r.paths, "paths", MAX_BATCH_PATHS);
  if (!rawPosts.length && !rawConcepts.length && !rawPaths.length && !problems.length) problems.push("the batch has no posts, concepts or paths");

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
    if (!ID_PATTERN.test(d.value.id)) problems.push(`${name(x, i, "post")}: id must be lowercase letters, digits and dashes`);
    else if (RESERVED_IDS.has(d.value.id)) problems.push(`${name(x, i, "post")}: "${d.value.id}" can't be used as an id`);
    posts.push(d.value);
  });
  const paths: PathCard[] = [];
  rawPaths.forEach((x, i) => {
    const where = name(x, i, "path");
    const p = parsePath(x, topics);
    if (typeof p === "string") problems.push(`${where}: ${p}`);
    else paths.push(p);
  });
  const dupes = (ids: string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  for (const id of dupes(posts.map((p) => p.id))) problems.push(`post id "${id}" appears more than once`);
  for (const id of dupes(concepts.map((c) => c.id))) problems.push(`concept id "${id}" appears more than once`);
  for (const id of dupes(paths.map((p) => p.id))) problems.push(`path id "${id}" appears more than once`);
  return problems.length ? { ok: false, problems } : { ok: true, value: { series, concepts, posts, paths } };
}

/** One path's shape, or what's wrong with it. */
function parsePath(x: unknown, topics: readonly string[]): PathCard | string {
  if (!x || typeof x !== "object" || Array.isArray(x)) return "a path is an object";
  const r = x as Record<string, unknown>;
  const str = (v: unknown, max: number) => typeof v === "string" && v.trim().length > 0 && v.length <= max;
  if (typeof r.id !== "string" || !ID_PATTERN.test(r.id)) return "id must be lowercase letters, digits and dashes";
  if (!str(r.name, 60)) return "name must be 1–60 characters";
  if (!str(r.description, 200)) return "description must be 1–200 characters";
  if (typeof r.topic !== "string" || !topics.includes(r.topic)) return `unknown topic "${String(r.topic)}"`;
  if (!Array.isArray(r.postIds) || !r.postIds.length) return "postIds must be a list of post ids";
  if (r.postIds.length > MAX_PATH_POSTS) return `a path can have at most ${MAX_PATH_POSTS} posts`;
  if (!r.postIds.every((id): id is string => typeof id === "string" && ID_PATTERN.test(id))) return "postIds must be post ids";
  if (new Set(r.postIds).size !== r.postIds.length) return "postIds lists a post more than once";
  return { id: r.id, name: r.name as string, topic: r.topic as TopicId, description: r.description as string, postIds: r.postIds };
}

export interface BatchCheck {
  /** stop the import: unknown concepts, formats or links */
  problems: string[];
  /** per post: what still stops it from being published (it can be imported as a draft) */
  notReady: Map<string, string[]>;
}

/**
 * Checks a parsed batch against what exists: concept and format ids, links between concepts, path posts.
 * `concepts` is every concept id that exists outside the batch; `posts`, every post id (without it,
 * as in `content:check`, a path's posts outside the batch can't be checked); `codePaths`, the ids of
 * the paths in the code, which an import can't replace. `conceptTopics` (concept id → topic) and
 * `postConcepts` (post id → concept id) of what exists let a path's posts be checked against its track.
 */
export function checkBatch(
  batch: Batch,
  existing: {
    concepts: ReadonlySet<string>;
    templates: ReadonlyMap<string, PostTemplate>;
    posts?: ReadonlySet<string>;
    codePaths?: ReadonlySet<string>;
    conceptTopics?: ReadonlyMap<string, TopicId>;
    postConcepts?: ReadonlyMap<string, string>;
  },
): BatchCheck {
  const problems: string[] = [];
  const batchPosts = new Set(batch.posts.map((p) => p.id));
  const conceptOf = new Map([...(existing.postConcepts ?? []), ...batch.posts.map((p): [string, string] => [p.id, p.conceptId])]);
  const topicOf = new Map([...(existing.conceptTopics ?? []), ...batch.concepts.map((c): [string, TopicId] => [c.id, c.topic])]);
  for (const path of batch.paths ?? []) {
    if (existing.codePaths?.has(path.id)) problems.push(`path ${path.id}: this id belongs to a path in the code`);
    if (existing.posts) for (const id of path.postIds) if (!batchPosts.has(id) && !existing.posts.has(id)) problems.push(`path ${path.id}: unknown post "${id}"`);
    // a path belongs to one track (its topic's); its posts may come from any topic in that track
    const track = trackOfTopic(path.topic);
    for (const id of path.postIds) {
      const topic = topicOf.get(conceptOf.get(id) ?? "");
      if (topic && trackOfTopic(topic) !== track) problems.push(`path ${path.id}: post "${id}" is in another track (${trackOfTopic(topic)}), not ${track}`);
    }
  }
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

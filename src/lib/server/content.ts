import "server-only";
import { CONCEPTS, CREATORS, OFFICIAL_CREATOR_ID, POSTS } from "@/content/catalog";
import { PATHS, TOPICS, topicById, trackOfTopic } from "@/content/topics";
import type { Concept, CreatorCard, Post, PostFormat, PostView, TopicId, TrackId } from "@/content/types";
import { buildFeed, type FeedInput, type FeedItem, type FeedMode } from "@/lib/feed";

/**
 * The only place the app reads content. Today it comes from the files in src/content
 * (via catalog.ts); when content moves to Postgres (#11) only this module changes.
 * The phone fetches through /api/content/*, so content never ships in the page's JavaScript.
 * Only published posts are ever served.
 */

const CONCEPT_BY_ID = new Map(CONCEPTS.map((c) => [c.id, c]));
const CREATOR_BY_ID = new Map(CREATORS.map((c) => [c.id, c]));
const PUBLISHED = POSTS.filter((p) => p.status === "published");

/**
 * The post shown for each concept when one is linked ("Learn next") or the feed needs one:
 * LearnAgram's own post if there is one, otherwise the first published post.
 */
const MAIN_POST = new Map<string, Post>();
for (const p of PUBLISHED) {
  const current = MAIN_POST.get(p.conceptId);
  if (!current || (p.creatorId === OFFICIAL_CREATOR_ID && current.creatorId !== OFFICIAL_CREATOR_ID)) MAIN_POST.set(p.conceptId, p);
}

const card = (id: string): CreatorCard => {
  const c = CREATOR_BY_ID.get(id);
  if (!c) throw new Error(`unknown creator ${id}`);
  const { handle, name, kind, verified, avatar } = c;
  return { id, handle, name, kind, verified, avatar };
};

const linkedPosts = (conceptIds?: string[]) => {
  const ids = (conceptIds ?? []).map((id) => MAIN_POST.get(id)?.id).filter((id): id is string => !!id);
  return ids.length ? ids : undefined;
};

function view(p: Post, concept: Concept): PostView {
  // status is internal: only published posts get here
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { status, creatorId, ...body } = p;
  return {
    ...body,
    title: concept.title,
    topic: concept.topic,
    creator: card(creatorId),
    prerequisites: linkedPosts(concept.prerequisites),
    related: linkedPosts(concept.related),
  };
}

const VIEWS: PostView[] = PUBLISHED.flatMap((p) => {
  const c = CONCEPT_BY_ID.get(p.conceptId);
  return c ? [view(p, c)] : [];
});
const VIEW_BY_ID = new Map(VIEWS.map((v) => [v.id, v]));
/** one post per concept, for the feed and counts */
const MAIN_VIEWS = VIEWS.filter((v) => MAIN_POST.get(v.conceptId)?.id === v.id);

/** Posts per feed page. Paths are short and always come whole. */
export const PAGE_SIZE = 10;
const MAX_PAGE = 30;
export const MAX_POSTS_PER_REQUEST = 50;
const MAX_SEARCH_RESULTS = 30;

export function getPosts(ids: string[]): PostView[] {
  return ids.map((id) => VIEW_BY_ID.get(id)).filter((v): v is PostView => !!v);
}

export interface FeedPage {
  items: FeedItem[];
  /** length of the whole feed, for "you went through N concepts" */
  total: number;
  /** offset of the next page, or null when this was the last */
  next: number | null;
}

/**
 * One page of the feed. The phone sends the same input and seed for every page of
 * a feed (a snapshot taken when the feed started), so pages line up without repeats.
 */
export function feedPage(mode: FeedMode, input: FeedInput, seed: number, offset: number, limit = PAGE_SIZE): FeedPage {
  // Paths and single posts name posts directly; other feeds show one post per concept.
  const pool = mode.kind === "path" || mode.kind === "single" ? VIEWS : MAIN_VIEWS;
  const all = buildFeed(mode, input, seed, pool);
  const size = mode.kind === "path" ? all.length : Math.min(Math.max(1, limit), MAX_PAGE);
  const items = all.slice(offset, offset + size);
  const end = offset + items.length;
  return { items, total: all.length, next: end < all.length ? end : null };
}

/** Explore search results: just what the result row shows. */
export interface SearchHit {
  /** post id */
  id: string;
  title: string;
  topic: TopicId;
  hook: string;
}

export function search(track: TrackId, q: string): SearchHit[] {
  const term = q.trim().toLowerCase().slice(0, 100);
  if (!term) return [];
  return MAIN_VIEWS.filter((v) => trackOfTopic(v.topic) === track)
    .filter((v) => [v.title, v.hook, v.explanation, topicById(v.topic)?.name ?? ""].some((s) => s.toLowerCase().includes(term)))
    .sort((a, b) => Number(!a.title.toLowerCase().includes(term)) - Number(!b.title.toLowerCase().includes(term)))
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ id, title, topic, hook }) => ({ id, title, topic, hook }));
}

/** Counts for Explore and Progress, worked out from the concept ids the phone sends. */
export interface Summary {
  /** concepts per topic, and how many of them the user has seen */
  topics: Partial<Record<TopicId, { total: number; done: number }>>;
  /** posts per path, and how many of their concepts the user has seen */
  paths: Record<string, { total: number; done: number }>;
  /** posts per format in this track (for Explore's format row) */
  formats: Partial<Record<PostFormat, number>>;
  /** reviews due now in this track */
  due: number;
}

export function summary(track: TrackId, seen: string[], due: string[]): Summary {
  const seenSet = new Set(seen);
  const topics: Summary["topics"] = {};
  for (const t of TOPICS) if (t.track === track) topics[t.id] = { total: 0, done: 0 };
  for (const c of CONCEPTS) {
    const t = topics[c.topic];
    if (!t) continue;
    t.total++;
    if (seenSet.has(c.id)) t.done++;
  }
  const paths: Summary["paths"] = {};
  for (const p of PATHS) {
    if (trackOfTopic(p.topic) !== track) continue;
    const concepts = getPosts(p.postIds).map((v) => v.conceptId);
    paths[p.id] = { total: concepts.length, done: concepts.filter((id) => seenSet.has(id)).length };
  }
  const dueCount = due.filter((id) => {
    const v = MAIN_POST.get(id);
    const c = CONCEPT_BY_ID.get(id);
    return v?.question && c && trackOfTopic(c.topic) === track;
  }).length;
  const formats: Summary["formats"] = {};
  for (const v of MAIN_VIEWS) if (trackOfTopic(v.topic) === track) formats[v.format] = (formats[v.format] ?? 0) + 1;
  return { topics, paths, formats, due: dueCount };
}

/** Path ids are checked against the list the phone also has. */
export const isPath = (id: string) => PATHS.some((p) => p.id === id);

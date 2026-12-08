import "server-only";
import { CONCEPTS } from "@/content/concepts";
import { PATHS, TOPICS, topicById, trackOfTopic } from "@/content/topics";
import type { Concept, TopicId, TrackId } from "@/content/types";
import { buildFeed, type FeedInput, type FeedItem, type FeedMode } from "@/lib/feed";

/**
 * The only place the app reads posts. Today they come from the files in src/content;
 * when content moves to Postgres (#11) only this module changes. The phone fetches
 * through /api/content/*, so posts never ship in the page's JavaScript.
 */

const BY_ID = new Map(CONCEPTS.map((c) => [c.id, c]));

/** Posts per feed page. Paths are short and always come whole. */
export const PAGE_SIZE = 10;
const MAX_PAGE = 30;
export const MAX_POSTS_PER_REQUEST = 50;
const MAX_SEARCH_RESULTS = 30;

export function getPosts(ids: string[]): Concept[] {
  return ids.map((id) => BY_ID.get(id)).filter((c): c is Concept => !!c);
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
  const all = buildFeed(mode, input, seed, CONCEPTS);
  const size = mode.kind === "path" ? all.length : Math.min(Math.max(1, limit), MAX_PAGE);
  const items = all.slice(offset, offset + size);
  const end = offset + items.length;
  return { items, total: all.length, next: end < all.length ? end : null };
}

/** Explore search results: just what the result row shows. */
export interface SearchHit {
  id: string;
  title: string;
  topic: TopicId;
  hook: string;
}

export function search(track: TrackId, q: string): SearchHit[] {
  const term = q.trim().toLowerCase().slice(0, 100);
  if (!term) return [];
  return CONCEPTS.filter((c) => trackOfTopic(c.topic) === track)
    .filter((c) => [c.title, c.hook, c.explanation, topicById(c.topic)?.name ?? ""].some((s) => s.toLowerCase().includes(term)))
    .sort((a, b) => Number(!a.title.toLowerCase().includes(term)) - Number(!b.title.toLowerCase().includes(term)))
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ id, title, topic, hook }) => ({ id, title, topic, hook }));
}

/** Counts for Explore and Progress, worked out from the ids the phone sends. */
export interface Summary {
  topics: Partial<Record<TopicId, { total: number; done: number }>>;
  /** reviews due now in this track */
  due: number;
}

export function summary(track: TrackId, seen: string[], due: string[]): Summary {
  const topics: Summary["topics"] = {};
  for (const t of TOPICS) if (t.track === track) topics[t.id] = { total: 0, done: 0 };
  const seenSet = new Set(seen);
  for (const c of CONCEPTS) {
    const t = topics[c.topic];
    if (!t) continue;
    t.total++;
    if (seenSet.has(c.id)) t.done++;
  }
  const dueCount = getPosts(due).filter((c) => c.question && trackOfTopic(c.topic) === track).length;
  return { topics, due: dueCount };
}

/** Path ids are checked against the list the phone also has. */
export const isPath = (id: string) => PATHS.some((p) => p.id === id);

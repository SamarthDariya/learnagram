import { PATHS, topicById, trackOfTopic } from "@/content/topics";
import type { Difficulty, LearningPath, PostView, TopicId, TrackId } from "@/content/types";
import { missedConcepts } from "./needsWork";
import type { UserState } from "./state";

/**
 * Feed ordering. Pure: it runs on the server over every post (src/lib/server/content.ts)
 * and on the phone over cached posts when offline. It never imports the content itself,
 * so the posts stay out of the page's JavaScript.
 */

export type FeedMode =
  | { kind: "discover" }
  | { kind: "topic"; topic: TopicId }
  /** one format (incidents, case studies, …) within the user's track */
  | { kind: "format"; format: string }
  /** `name` and `postIds` come from Explore's list, for the header and for opening the path offline;
   *  the server uses its own copy of the path */
  | { kind: "path"; pathId: string; name?: string; postIds?: string[] }
  /** only the reviews due in the user's track; `startedAt` makes every session a new feed on the phone */
  | { kind: "review"; startedAt?: number }
  /** one post, by post id */
  | { kind: "single"; postId: string };

export interface FeedItem {
  post: PostView;
  /** true when this card is a spaced-repetition review */
  review: boolean;
}

/** Deterministic shuffle so a feed doesn't reorder while you're scrolling it. */
function shuffle<T>(arr: T[], seed: number): T[] {
  const a = [...arr];
  let s = seed || 1;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** What the feed needs to know about the user. Sent by the phone with each page request. */
export interface FeedInput {
  track: TrackId;
  level: Difficulty;
  interests: TopicId[];
  /** concepts the user has seen */
  seen: string[];
  /** concepts marked "I know this" */
  known: string[];
  /** concepts with a review due now, most overdue first */
  due: string[];
  /** concepts whose last quick check was wrong, most recent first (not sent by older versions of the app) */
  missed?: string[];
}

/** Missed concepts sent with a feed request. They cover every track, because the phone doesn't know a concept's track. */
export const MAX_MISSED = 200;
/** How many of the track's missed concepts "For you" looks at: only recent gaps matter. */
const RECENT_MISSES = 20;
/** Posts one missed concept can bring forward, and all of them together, so the feed stays varied. */
const FILLERS_PER_MISS = 2;
const MAX_FILLERS = 6;

export function feedInputFrom(state: UserState, now = Date.now()): FeedInput {
  return {
    track: state.track,
    level: state.level,
    interests: state.interests,
    seen: Object.keys(state.progress),
    known: state.known,
    due: Object.entries(state.progress)
      .filter(([, p]) => p.due !== undefined && p.due <= now)
      .sort(([, a], [, b]) => a.due! - b.due!)
      .map(([id]) => id),
    missed: missedConcepts(state).slice(0, MAX_MISSED),
  };
}

/**
 * V1 sequencing (PRD §13 "initial algorithm"):
 *  level + topic + difficulty + previously seen + known + due reviews.
 */
/**
 * Orders posts; progress, reviews and "I know this" are per concept (post.conceptId).
 * `all` should hold one post per concept for discover/topic feeds (the server passes that).
 */
export function buildFeed(mode: FeedMode, input: FeedInput, seed: number, all: PostView[], paths: Pick<LearningPath, "id" | "postIds">[] = PATHS): FeedItem[] {
  const byId = new Map(all.map((c) => [c.id, c]));
  if (mode.kind === "single") {
    const c = byId.get(mode.postId);
    return c ? [{ post: c, review: false }] : [];
  }

  if (mode.kind === "path") {
    // the server passes every path; offline, the phone has the path's posts from Explore
    const postIds = paths.find((p) => p.id === mode.pathId)?.postIds ?? mode.postIds;
    if (!postIds) return [];
    return postIds
      .map((id) => byId.get(id))
      .filter((c): c is PostView => !!c)
      .map((post) => ({ post, review: false }));
  }

  const known = new Set(input.known);
  const seen = new Set(input.seen);
  const due = new Set(input.due);
  // "For you" shows only the user's track; a chosen topic shows that topic.
  let pool = all.filter((c) => trackOfTopic(c.topic) === input.track);
  if (mode.kind === "topic") pool = all.filter((c) => c.topic === mode.topic);
  if (mode.kind === "format") pool = pool.filter((c) => c.format.id === mode.format);

  // A review session: nothing but the due reviews, in the order the phone sent them.
  if (mode.kind === "review") {
    const byConcept = new Map(pool.filter((c) => c.question).map((c) => [c.conceptId, c]));
    return input.due
      .map((id) => byConcept.get(id))
      .filter((c): c is PostView => !!c)
      .map((post) => ({ post, review: true }));
  }

  // Spaced repetition: concepts with a quick-check that are due come back.
  const reviews = pool.filter((c) => c.question && due.has(c.conceptId));
  const reviewIds = new Set(reviews.map((c) => c.id));

  const unseen = pool.filter((c) => !seen.has(c.conceptId) && !known.has(c.conceptId));
  // Prefer concepts at or slightly above the user's level, then the rest.
  const atLevel = unseen.filter((c) => c.difficulty <= input.level + 1);
  const aboveLevel = unseen.filter((c) => c.difficulty > input.level + 1);

  // Closest to the user's level first; within that, chosen interests first (discover only).
  const interests = new Set(mode.kind === "discover" ? input.interests : []);
  const rank = (c: PostView) => Math.abs(c.difficulty - input.level) * 2 + (interests.has(c.topic) ? 0 : 1);
  const ranked = [...shuffle(atLevel, seed).sort((a, b) => rank(a) - rank(b)), ...shuffle(aboveLevel, seed)];
  const fresh = mode.kind === "discover" ? fillGapsFirst(ranked, input, pool, byId) : ranked;

  // Already-seen, not-known, not-due concepts go last so the feed never dead-ends.
  const seenAgain = shuffle(
    pool.filter((c) => seen.has(c.conceptId) && !known.has(c.conceptId) && !reviewIds.has(c.id)),
    seed + 1,
  );

  // Interleave: one review roughly every 3 fresh cards.
  const out: FeedItem[] = [];
  const r = shuffle(reviews, seed + 2);
  let fi = 0;
  while (fi < fresh.length || r.length) {
    for (let k = 0; k < 3 && fi < fresh.length; k++) out.push({ post: fresh[fi++], review: false });
    const next = r.shift();
    if (next) out.push({ post: next, review: true });
  }
  for (const c of seenAgain) out.push({ post: c, review: false });
  // applied to the whole feed, so a review can't sit next to a new post of the same format either
  return mixFormats(out);
}

/**
 * After a missed quick check, the new posts that help most come first: the concept's
 * prerequisites, then its related posts (those only up to just above the user's level).
 * They alternate with the usual posts, and are capped, so a few misses don't take over the feed.
 */
function fillGapsFirst(ranked: PostView[], input: FeedInput, pool: PostView[], byId: Map<string, PostView>): PostView[] {
  if (!input.missed?.length) return ranked;
  const unseen = new Set(ranked.map((c) => c.id));
  const byConcept = new Map(pool.map((c) => [c.conceptId, c]));
  const fillers = new Set<PostView>();
  const missed = input.missed.map((id) => byConcept.get(id)).filter((c) => !!c).slice(0, RECENT_MISSES);
  for (const post of missed) {
    // prerequisites and related are post ids
    const related = (post.related ?? []).filter((r) => (byId.get(r)?.difficulty ?? 0) <= input.level + 1);
    const helpful = [...(post.prerequisites ?? []), ...related].filter((r) => unseen.has(r)).map((r) => byId.get(r)!);
    for (const c of helpful.filter((c) => !fillers.has(c)).slice(0, FILLERS_PER_MISS)) fillers.add(c);
    if (fillers.size >= MAX_FILLERS) break;
  }
  const first = [...fillers].slice(0, MAX_FILLERS);
  const rest = ranked.filter((c) => !first.includes(c));
  return [...first.flatMap((c, i) => (rest[i] ? [c, rest[i]] : [c])), ...rest.slice(first.length)];
}

/**
 * Keeps the feed varied: no two stories of the same format (two incidents, two bug hunts…)
 * back to back when something else can go between them. Concepts may follow each other.
 * Otherwise keeps the order, so the ranking above still decides what comes first.
 */
export function mixFormats(items: FeedItem[]): FeedItem[] {
  const rest = [...items];
  const out: FeedItem[] = [];
  while (rest.length) {
    const prev = out[out.length - 1]?.post.format.id;
    let i = 0;
    if (prev && prev !== "concept" && rest[0].post.format.id === prev) {
      const j = rest.findIndex((it) => it.post.format.id !== prev);
      if (j !== -1) i = j;
    }
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}

/** Header title. A single post's title comes from the post itself once it has loaded. */
export function feedTitle(mode: FeedMode, first?: PostView) {
  if (mode.kind === "discover") return "For you";
  if (mode.kind === "review") return "Review";
  if (mode.kind === "format") return first ? `${first.format.emoji} ${first.format.plural}` : "";
  if (mode.kind === "path") return mode.name ?? PATHS.find((p) => p.id === mode.pathId)?.name ?? "Path";
  if (mode.kind === "single") return first?.title ?? "";
  return topicById(mode.topic)?.name ?? mode.topic;
}

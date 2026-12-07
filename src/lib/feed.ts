import { CONCEPTS, conceptById } from "@/content/concepts";
import { PATHS, topicById, trackOfTopic } from "@/content/topics";
import type { Concept, TopicId } from "@/content/types";
import type { UserState } from "./store";

export type FeedMode =
  | { kind: "discover" }
  | { kind: "topic"; topic: TopicId }
  | { kind: "path"; pathId: string }
  | { kind: "single"; conceptId: string };

export interface FeedItem {
  concept: Concept;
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

/**
 * V1 sequencing (PRD §13 "initial algorithm"):
 *  level + topic + difficulty + previously seen + known + due reviews.
 */
export function buildFeed(mode: FeedMode, state: UserState, seed: number): FeedItem[] {
  if (mode.kind === "single") {
    const c = conceptById(mode.conceptId);
    return c ? [{ concept: c, review: false }] : [];
  }

  if (mode.kind === "path") {
    const path = PATHS.find((p) => p.id === mode.pathId);
    if (!path) return [];
    return path.conceptIds
      .map((id) => conceptById(id))
      .filter((c): c is Concept => !!c)
      .map((concept) => ({ concept, review: false }));
  }

  const now = Date.now();
  const known = new Set(state.known);
  // "For you" shows only the user's track; a chosen topic shows that topic.
  let pool = CONCEPTS.filter((c) => trackOfTopic(c.topic) === state.track);
  if (mode.kind === "topic") pool = CONCEPTS.filter((c) => c.topic === mode.topic);

  // Spaced repetition: concepts with a quick-check that are due come back.
  const reviews = pool.filter((c) => {
    const p = state.progress[c.id];
    return c.question && p?.due && p.due <= now;
  });
  const reviewIds = new Set(reviews.map((c) => c.id));

  const unseen = pool.filter((c) => !state.progress[c.id] && !known.has(c.id));
  // Prefer concepts at or slightly above the user's level, then the rest.
  const atLevel = unseen.filter((c) => c.difficulty <= state.level + 1);
  const aboveLevel = unseen.filter((c) => c.difficulty > state.level + 1);

  // Closest to the user's level first; within that, chosen interests first (discover only).
  const interests = new Set(mode.kind === "discover" ? state.interests : []);
  const rank = (c: Concept) => Math.abs(c.difficulty - state.level) * 2 + (interests.has(c.topic) ? 0 : 1);
  const fresh = [...shuffle(atLevel, seed).sort((a, b) => rank(a) - rank(b)), ...shuffle(aboveLevel, seed)];

  // Already-seen, not-known, not-due concepts go last so the feed never dead-ends.
  const seenAgain = shuffle(
    pool.filter((c) => state.progress[c.id] && !known.has(c.id) && !reviewIds.has(c.id)),
    seed + 1,
  );

  // Interleave: one review roughly every 3 fresh cards.
  const out: FeedItem[] = [];
  const r = shuffle(reviews, seed + 2);
  let fi = 0;
  while (fi < fresh.length || r.length) {
    for (let k = 0; k < 3 && fi < fresh.length; k++) out.push({ concept: fresh[fi++], review: false });
    const next = r.shift();
    if (next) out.push({ concept: next, review: true });
  }
  for (const c of seenAgain) out.push({ concept: c, review: false });
  return out;
}

export function feedTitle(mode: FeedMode) {
  if (mode.kind === "discover") return "For you";
  if (mode.kind === "path") return PATHS.find((p) => p.id === mode.pathId)?.name ?? "Path";
  if (mode.kind === "single") return conceptById(mode.conceptId)?.title ?? "Concept";
  return topicById(mode.topic)?.name ?? mode.topic;
}

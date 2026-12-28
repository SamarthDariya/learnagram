"use client";

import { useEffect, useState } from "react";
import type { Difficulty, FormatCard, PathCard, PostView, TopicId, TrackId } from "@/content/types";
import { buildFeed, type FeedInput, type FeedItem, type FeedMode } from "./feed";

/**
 * Posts come from the server a few at a time (/api/content/*), never bundled into the page.
 * Every post the phone receives is also kept in a small localStorage cache, so posts already
 * seen and saved posts still open offline.
 */

/**
 * Bump the version whenever PostView changes shape, and list the old key below so it's deleted.
 * v2: conceptId and creator (#18). v3: format (post formats). v4: blocks and format cards (#11).
 */
const CACHE_KEY = "learnagram:posts:v4";
const OLD_CACHE_KEYS = ["learnagram:posts:v1", "learnagram:posts:v2", "learnagram:posts:v3", "learnagram:summary:v2:se", "learnagram:summary:v2:jee"];
/** about 1–2 KB each, so a few hundred KB at most */
const CACHE_MAX = 300;
const MAX_IDS_PER_REQUEST = 50;

let memory: Map<string, PostView> | null = null;

function cache(): Map<string, PostView> {
  if (memory) return memory;
  memory = new Map();
  try {
    for (const k of OLD_CACHE_KEYS) localStorage.removeItem(k);
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw)
      for (const c of JSON.parse(raw) as PostView[]) {
        // belt and braces: skip anything not in the current shape instead of crashing
        if (!c?.id || !c.conceptId || !c.creator || !c.format?.id || !Array.isArray(c.blocks)) continue;
        memory.set(c.id, c);
      }
  } catch {
    // unavailable (private mode) or corrupt: start empty
  }
  return memory;
}

function remember(posts: PostView[]) {
  if (!posts.length) return;
  const m = cache();
  for (const c of posts) {
    m.delete(c.id); // re-insert so the newest stay when trimming
    m.set(c.id, c);
  }
  while (m.size > CACHE_MAX) m.delete(m.keys().next().value!);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify([...m.values()]));
  } catch {
    // full or unavailable: the in-memory copy still works this session
  }
}

export const cachedPost = (id: string) => cache().get(id);

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

const post = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export interface FeedPage {
  items: FeedItem[];
  total: number;
  next: number | null;
  /** nothing is published for this track, topic or format yet */
  unpublished?: boolean;
  /** built from cached posts because the server couldn't be reached */
  offline?: boolean;
}

/** The feed built from the posts saved on this phone. */
function cachedFeed(mode: FeedMode, input: FeedInput, seed: number): FeedItem[] {
  // one post per concept, like the server's feed (paths and single posts name posts directly)
  let pool = [...cache().values()];
  if (mode.kind !== "path" && mode.kind !== "single") {
    const byConcept = new Map<string, PostView>();
    for (const p of pool) if (!byConcept.has(p.conceptId)) byConcept.set(p.conceptId, p);
    pool = [...byConcept.values()];
  }
  return buildFeed(mode, input, seed, pool);
}

export async function fetchFeedPage(mode: FeedMode, input: FeedInput, seed: number, offset: number): Promise<FeedPage> {
  try {
    const page = await json<FeedPage>("/api/content/feed", post({ mode, input, seed, offset }));
    remember(page.items.map((i) => i.post));
    return page;
  } catch {
    // Offline: the same ordering over whatever posts this phone already has.
    if (offset > 0) return { items: [], total: offset, next: null, offline: true };
    const items = cachedFeed(mode, input, seed);
    return { items, total: items.length, next: null, offline: true };
  }
}

/** Tracks with published posts, or null when that isn't known (offline, or an answer that can't be right). */
export async function fetchPublishedTracks(): Promise<TrackId[] | null> {
  try {
    const { tracks } = await json<{ tracks: TrackId[] }>("/api/content/tracks");
    return tracks.length ? tracks : null;
  } catch {
    return null;
  }
}

/** Learning paths to start with, for the end of onboarding. None when the server can't be reached. */
export async function fetchSuggestedPaths(track: TrackId, level: Difficulty, interests: TopicId[]): Promise<PathCard[]> {
  try {
    return (await json<{ paths: PathCard[] }>(`/api/content/suggested-paths?track=${track}&level=${level}&interests=${interests.join(",")}`)).paths;
  } catch {
    return [];
  }
}

/** Posts by id, in the order asked. Missing or deleted ids are left out. */
export async function fetchPosts(ids: string[]): Promise<PostView[]> {
  const unique = [...new Set(ids)];
  const found = new Map<string, PostView>();
  try {
    for (let i = 0; i < unique.length; i += MAX_IDS_PER_REQUEST) {
      const chunk = unique.slice(i, i + MAX_IDS_PER_REQUEST);
      const { posts } = await json<{ posts: PostView[] }>(`/api/content/posts?ids=${chunk.map(encodeURIComponent).join(",")}`);
      remember(posts);
      for (const c of posts) found.set(c.id, c);
    }
  } catch {
    for (const id of unique) {
      const c = cachedPost(id);
      if (c) found.set(id, c);
    }
  }
  return ids.map((id) => found.get(id)).filter((c): c is PostView => !!c);
}

/**
 * Posts for a list of ids. Shows cached copies straight away, then the server's.
 * `loading` is true until the server answers (or fails).
 */
export function usePosts(ids: string[]): { posts: PostView[]; loading: boolean } {
  const key = ids.join(",");
  const [state, setState] = useState(() => ({ key, posts: ids.map(cachedPost).filter((c): c is PostView => !!c), loading: ids.length > 0 }));
  useEffect(() => {
    const list = key ? key.split(",") : [];
    let live = true;
    setState({ key, posts: list.map(cachedPost).filter((c): c is PostView => !!c), loading: list.length > 0 });
    if (!list.length) return;
    fetchPosts(list).then((posts) => live && setState({ key, posts, loading: false }));
    return () => {
      live = false;
    };
  }, [key]);
  return state.key === key ? state : { posts: [], loading: ids.length > 0 };
}

export function usePost(id: string | null): { post: PostView | undefined; loading: boolean } {
  const { posts, loading } = usePosts(id ? [id] : []);
  return { post: posts[0], loading };
}

export interface SearchHit {
  id: string;
  title: string;
  topic: TopicId;
  hook: string;
}

export async function searchPosts(track: TrackId, q: string): Promise<SearchHit[]> {
  const { hits } = await json<{ hits: SearchHit[] }>(`/api/content/search?track=${track}&q=${encodeURIComponent(q)}`);
  return hits;
}

export interface Summary {
  topics: Partial<Record<TopicId, { total: number; done: number }>>;
  paths: Record<string, { total: number; done: number }>;
  /** missing in a summary cached before imported paths existed */
  pathList?: PathCard[];
  formats: (FormatCard & { count: number })[];
  due: number;
  /** missed quick checks in this track, latest first; missing in a summary cached before they existed */
  missed?: { id: string; conceptId: string; title: string; topic: TopicId }[];
  /** the last answer from the server, except `due`: that counts the reviews saved on this phone */
  offline?: boolean;
}

/**
 * Topic counts and reviews due. Offline: the last counts, and the due reviews saved on this
 * phone, because those are the ones a review session can show.
 */
export async function fetchSummary(input: FeedInput, missed: string[] = []): Promise<Summary | null> {
  const key = `learnagram:summary:v3:${input.track}`;
  try {
    const s = await json<Summary>("/api/content/summary", post({ track: input.track, seen: input.seen, due: input.due, missed }));
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {
      // ignore
    }
    return s;
  } catch {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      return { ...(JSON.parse(raw) as Summary), due: cachedFeed({ kind: "review" }, input, 0).length, offline: true };
    } catch {
      return null;
    }
  }
}

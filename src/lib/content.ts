"use client";

import { useEffect, useState } from "react";
import type { Concept, TrackId } from "@/content/types";
import { buildFeed, type FeedInput, type FeedItem, type FeedMode } from "./feed";

/**
 * Posts come from the server a few at a time (/api/content/*), never bundled into the page.
 * Every post the phone receives is also kept in a small localStorage cache, so posts already
 * seen and saved posts still open offline.
 */

const CACHE_KEY = "learnagram:posts:v1";
/** about 1–2 KB each, so a few hundred KB at most */
const CACHE_MAX = 300;
const MAX_IDS_PER_REQUEST = 50;

let memory: Map<string, Concept> | null = null;

function cache(): Map<string, Concept> {
  if (memory) return memory;
  memory = new Map();
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) for (const c of JSON.parse(raw) as Concept[]) if (c?.id) memory.set(c.id, c);
  } catch {
    // unavailable (private mode) or corrupt: start empty
  }
  return memory;
}

function remember(posts: Concept[]) {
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
  /** built from cached posts because the server couldn't be reached */
  offline?: boolean;
}

export async function fetchFeedPage(mode: FeedMode, input: FeedInput, seed: number, offset: number): Promise<FeedPage> {
  try {
    const page = await json<FeedPage>("/api/content/feed", post({ mode, input, seed, offset }));
    remember(page.items.map((i) => i.concept));
    return page;
  } catch {
    // Offline: the same ordering over whatever posts this phone already has.
    if (offset > 0) return { items: [], total: offset, next: null, offline: true };
    const items = buildFeed(mode, input, seed, [...cache().values()]);
    return { items, total: items.length, next: null, offline: true };
  }
}

/** Posts by id, in the order asked. Missing or deleted ids are left out. */
export async function fetchPosts(ids: string[]): Promise<Concept[]> {
  const unique = [...new Set(ids)];
  const found = new Map<string, Concept>();
  try {
    for (let i = 0; i < unique.length; i += MAX_IDS_PER_REQUEST) {
      const chunk = unique.slice(i, i + MAX_IDS_PER_REQUEST);
      const { posts } = await json<{ posts: Concept[] }>(`/api/content/posts?ids=${chunk.map(encodeURIComponent).join(",")}`);
      remember(posts);
      for (const c of posts) found.set(c.id, c);
    }
  } catch {
    for (const id of unique) {
      const c = cachedPost(id);
      if (c) found.set(id, c);
    }
  }
  return ids.map((id) => found.get(id)).filter((c): c is Concept => !!c);
}

/**
 * Posts for a list of ids. Shows cached copies straight away, then the server's.
 * `loading` is true until the server answers (or fails).
 */
export function usePosts(ids: string[]): { posts: Concept[]; loading: boolean } {
  const key = ids.join(",");
  const [state, setState] = useState(() => ({ key, posts: ids.map(cachedPost).filter((c): c is Concept => !!c), loading: ids.length > 0 }));
  useEffect(() => {
    const list = key ? key.split(",") : [];
    let live = true;
    setState({ key, posts: list.map(cachedPost).filter((c): c is Concept => !!c), loading: list.length > 0 });
    if (!list.length) return;
    fetchPosts(list).then((posts) => live && setState({ key, posts, loading: false }));
    return () => {
      live = false;
    };
  }, [key]);
  return state.key === key ? state : { posts: [], loading: ids.length > 0 };
}

export function usePost(id: string | null): { post: Concept | undefined; loading: boolean } {
  const { posts, loading } = usePosts(id ? [id] : []);
  return { post: posts[0], loading };
}

export interface SearchHit {
  id: string;
  title: string;
  topic: Concept["topic"];
  hook: string;
}

export async function searchPosts(track: TrackId, q: string): Promise<SearchHit[]> {
  const { hits } = await json<{ hits: SearchHit[] }>(`/api/content/search?track=${track}&q=${encodeURIComponent(q)}`);
  return hits;
}

export interface Summary {
  topics: Partial<Record<Concept["topic"], { total: number; done: number }>>;
  due: number;
}

/** Topic counts and reviews due. Falls back to the last answer when offline. */
export async function fetchSummary(input: FeedInput): Promise<Summary | null> {
  const key = `learnagram:summary:v1:${input.track}`;
  try {
    const s = await json<Summary>("/api/content/summary", post({ track: input.track, seen: input.seen, due: input.due }));
    try {
      localStorage.setItem(key, JSON.stringify(s));
    } catch {
      // ignore
    }
    return s;
  } catch {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as Summary) : null;
    } catch {
      return null;
    }
  }
}

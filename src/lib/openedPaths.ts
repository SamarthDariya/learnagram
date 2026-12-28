import type { PathCard } from "@/content/types";

/**
 * Which learning paths were opened on this phone, and when, for Explore's Continue card.
 * Kept on the device only: progress itself syncs, so opening the path on another phone resumes
 * at the same place. Progress alone can't tell which path someone is on, because concepts read
 * in "For you" count towards every path they belong to.
 */

const KEY = "learnagram:opened-paths:v1";
/** only the most recent ones matter */
const MAX = 30;

/** path id → when it was last opened */
export type OpenedPaths = Record<string, number>;

export function openedPaths(): OpenedPaths {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    if (!v || typeof v !== "object" || Array.isArray(v)) return {};
    return Object.fromEntries(Object.entries(v).filter(([, at]) => typeof at === "number"));
  } catch {
    return {}; // unavailable (private mode) or corrupt
  }
}

export function rememberOpenedPath(id: string, now = Date.now()) {
  try {
    const recent = Object.entries({ ...openedPaths(), [id]: now }).sort(([, a], [, b]) => b - a).slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(recent)));
  } catch {
    // unavailable: no Continue card, nothing else changes
  }
}

export function forgetOpenedPaths() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // unavailable: nothing was stored
  }
}

/** The path to continue: the last opened one that is started and not finished. */
export function pathToContinue(paths: PathCard[], counts: Record<string, { total: number; done: number }>, opened: OpenedPaths): PathCard | undefined {
  return paths
    .filter((p) => Object.hasOwn(opened, p.id) && counts[p.id]?.done > 0 && counts[p.id].done < counts[p.id].total)
    .sort((a, b) => opened[b.id] - opened[a.id])[0];
}

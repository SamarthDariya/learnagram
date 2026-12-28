import { afterEach, describe, expect, it, vi } from "vitest";
import type { PathCard } from "@/content/types";
import { forgetOpenedPaths, openedPaths, pathToContinue, rememberOpenedPath } from "./openedPaths";

const path = (id: string): PathCard => ({ id, name: id, topic: "backend", description: "", postIds: [] });
const paths = ["a", "b", "c"].map(path);

describe("path to continue", () => {
  const half = { total: 4, done: 2 };

  it("picks the last opened path, not the first in the list", () => {
    expect(pathToContinue(paths, { a: half, b: half, c: half }, { a: 10, b: 30, c: 20 })?.id).toBe("b");
  });

  it("ignores a path that was never opened, even with progress from For you", () => {
    expect(pathToContinue(paths, { a: half, b: half }, {})).toBeUndefined();
  });

  it("skips finished and unstarted paths, falling back to the one before", () => {
    const counts = { a: half, b: { total: 4, done: 4 }, c: { total: 4, done: 0 } };
    expect(pathToContinue(paths, counts, { a: 10, b: 30, c: 20 })?.id).toBe("a");
    expect(pathToContinue(paths, counts, { b: 30, c: 20 })).toBeUndefined();
  });

  it("ignores opened paths that aren't in this track or no longer listed", () => {
    expect(pathToContinue(paths, { other: half }, { other: 50 })).toBeUndefined();
  });
});

describe("opened paths on this phone", () => {
  afterEach(() => vi.unstubAllGlobals());
  const storage = (initial?: string) => {
    let value = initial ?? null;
    vi.stubGlobal("localStorage", { getItem: () => value, setItem: (_: string, v: string) => void (value = v), removeItem: () => void (value = null) });
  };

  it("remembers, updates, trims and forgets", () => {
    storage();
    rememberOpenedPath("a", 1);
    rememberOpenedPath("b", 2);
    rememberOpenedPath("a", 3);
    expect(openedPaths()).toEqual({ a: 3, b: 2 });
    for (let i = 0; i < 40; i++) rememberOpenedPath(`p${i}`, 100 + i);
    expect(Object.keys(openedPaths())).toHaveLength(30);
    expect(openedPaths()).toHaveProperty("p39");
    expect(openedPaths()).not.toHaveProperty("a");
    forgetOpenedPaths();
    expect(openedPaths()).toEqual({});
  });

  it("survives corrupt or unavailable storage", () => {
    storage("not json");
    expect(openedPaths()).toEqual({});
    storage("[1]");
    expect(openedPaths()).toEqual({});
    vi.stubGlobal("localStorage", undefined);
    expect(openedPaths()).toEqual({});
    expect(() => rememberOpenedPath("a")).not.toThrow();
    expect(() => forgetOpenedPaths()).not.toThrow();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";

/** A minimal localStorage for the node test environment. */
function fakeStorage(initial: Record<string, string>) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    keys: () => [...data.keys()],
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("post cache on the phone", () => {
  it("drops caches written by older code and only yields posts in the current shape", async () => {
    const creator = { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true };
    const format = { id: "concept", name: "Concept", plural: "Concepts", emoji: "💡", coverHint: "" };
    const storage = fakeStorage({
      "learnagram:posts:v3": JSON.stringify([{ id: "old", conceptId: "old", creator, format: "concept" }]),
      // entries without a format card or blocks are skipped instead of crashing the slides
      "learnagram:posts:v4": JSON.stringify([
        { id: "a", conceptId: "a", creator, format, blocks: [] },
        { id: "no-blocks", conceptId: "no-blocks", creator, format },
        { id: "string-format", conceptId: "string-format", creator, format: "concept", blocks: [] },
        { id: "broken" },
      ]),
    });
    vi.stubGlobal("localStorage", storage);
    const { cachedPost } = await import("./content");

    expect(cachedPost("a")?.format.id).toBe("concept");
    for (const id of ["no-blocks", "string-format", "broken", "old"]) expect(cachedPost(id), id).toBeUndefined();
    expect(storage.keys()).not.toContain("learnagram:posts:v3");
  });
});

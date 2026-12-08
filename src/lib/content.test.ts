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
  it("drops caches written by older code and never yields a post without a format", async () => {
    const creator = { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true };
    const storage = fakeStorage({
      "learnagram:posts:v2": JSON.stringify([{ id: "old", conceptId: "old", creator }]),
      // an entry missing its format must still render, as a concept
      "learnagram:posts:v3": JSON.stringify([{ id: "a", conceptId: "a", creator }, { id: "broken" }]),
    });
    vi.stubGlobal("localStorage", storage);
    const { cachedPost } = await import("./content");

    expect(cachedPost("a")?.format).toBe("concept");
    expect(cachedPost("broken")).toBeUndefined();
    expect(cachedPost("old")).toBeUndefined();
    expect(storage.keys()).not.toContain("learnagram:posts:v2");
  });
});

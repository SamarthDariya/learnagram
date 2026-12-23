import { afterEach, describe, expect, it, vi } from "vitest";
import { TOPICS } from "@/content/topics";
import type { FeedInput } from "./feed";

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

describe("reviews due while offline", () => {
  it("counts only the due reviews saved on this phone, the same ones a session shows", async () => {
    const creator = { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true };
    const format = { id: "concept", name: "Concept", plural: "Concepts", emoji: "💡", coverHint: "" };
    const question = { prompt: "?", options: ["a", "b"], answer: 0, explanation: "" };
    const saved = (id: string, extra: object = {}) => ({ id, conceptId: id, topic: TOPICS.find((t) => t.track === "se")!.id, creator, format, blocks: [], question, ...extra });
    const last = { topics: {}, paths: {}, formats: [], due: 5 };
    const storage = fakeStorage({
      "learnagram:posts:v4": JSON.stringify([saved("a"), saved("b"), saved("not-due"), saved("no-quiz", { question: undefined })]),
      "learnagram:summary:v3:se": JSON.stringify(last),
    });
    vi.stubGlobal("localStorage", storage);
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { fetchFeedPage, fetchSummary } = await import("./content");
    const input: FeedInput = { track: "se", level: 2, interests: [], seen: [], known: [], due: ["b", "not-saved", "a", "no-quiz"] };

    const s = await fetchSummary(input);
    const session = await fetchFeedPage({ kind: "review" }, input, 1, 0);
    expect(session.items.map((i) => i.post.id)).toEqual(["b", "a"]);
    expect(s).toMatchObject({ due: 2, offline: true });
    // the server's own count stays saved as it was
    expect(JSON.parse(storage.getItem("learnagram:summary:v3:se")!)).toEqual(last);
  });
});

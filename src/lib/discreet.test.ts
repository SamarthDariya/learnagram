import { describe, expect, it } from "vitest";
import type { PostView } from "@/content/types";
import { fileName, postLines } from "./discreet";

const post = {
  id: "cache-aside",
  conceptId: "cache-aside",
  title: "Cache-aside",
  topic: "system-design",
  difficulty: 2,
  hook: "Your database is slow.\nA cache helps.",
  summary: "Read the cache first.\n\nOn a miss, read the database.",
  takeaway: "Cache reads, delete on write.",
  format: { id: "deep-dive", name: "Deep dive", plural: "Deep dives", emoji: "🔬", coverHint: "" },
  creator: { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true },
  blocks: [
    { type: "summary", label: "The idea" },
    { type: "code", label: "Example", language: "python", code: "x = cache.get(k)\nif x is None:", note: "Check the cache first." },
    { type: "compare", label: "Side by side", sides: [{ name: "Aside", points: ["simple", "lazy"] }, { name: "Through", points: ["fresh"] }] },
    { type: "takeaway" },
  ],
  deeper: "More detail.",
  version: 1,
} as unknown as PostView;

describe("discreet mode", () => {
  it("names a post's file after its id", () => {
    expect(fileName(post)).toBe("cache-aside.md");
  });

  it("turns a post into a markdown file: front matter, title, hook, blocks in order, then go deeper", () => {
    const text = postLines(post).map((l) => l.text);
    expect(text.slice(0, 10)).toEqual(["---", "topic: system-design", "format: deep-dive", "level: 2", "---", "", "# Cache-aside", "", "> Your database is slow.", "> A cache helps."]);
    expect(text).toEqual(
      expect.arrayContaining(["## The idea", "Read the cache first.", "On a miss, read the database.", "```python", "x = cache.get(k)", "> Check the cache first.", "| Aside | Through |", "| lazy |  |", "## Takeaway", "Cache reads, delete on write.", "## Go deeper"]),
    );
    expect(text.indexOf("## The idea")).toBeLessThan(text.indexOf("## Example"));
    expect(text.indexOf("## Takeaway")).toBeLessThan(text.indexOf("## Go deeper"));
  });

  it("puts the quote marker on every line of a hook or code note that runs over several lines", () => {
    const multi = { ...post, hook: "First line.\nSecond line.", blocks: [{ type: "code", label: "Example", language: "text", code: "1", note: "One.\n\nTwo." }] } as unknown as PostView;
    const quoted = postLines(multi).filter((l) => l.kind === "quote").map((l) => l.text);
    expect(quoted).toEqual(["> First line.", "> Second line.", "> One.", ">", "> Two."]);
  });

  it("gives code its own line kind and keeps blank lines blank", () => {
    const lines = postLines(post);
    expect(lines.find((l) => l.text === "x = cache.get(k)")?.kind).toBe("code");
    expect(lines.filter((l) => l.kind === "blank").every((l) => l.text === "")).toBe(true);
  });
});

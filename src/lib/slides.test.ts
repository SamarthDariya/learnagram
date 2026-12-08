import { describe, expect, it } from "vitest";
import type { Block, PostView } from "@/content/types";
import { buildSlides, slideName } from "./slides";

const blocks: Block[] = [
  { type: "diagram", scene: "http-request", steps: ["a", "b", "c", "d"] },
  { type: "summary", label: "How it works" },
  { type: "code", label: "Example", language: "text", code: "…" },
  { type: "takeaway" },
];
const base: PostView = {
  id: "x",
  conceptId: "x",
  version: 1,
  format: { id: "concept", name: "Concept", plural: "Concepts", emoji: "💡", coverHint: "A 30-second read" },
  creator: { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true },
  title: "X",
  topic: "backend",
  difficulty: 1,
  hook: "?",
  summary: "…",
  takeaway: "!",
  blocks,
};
const names = (c: PostView, review = false) => buildSlides(c, review).map(slideName);
const question = { prompt: "?", options: ["a", "b"], answer: 0, why: "." };

describe("buildSlides", () => {
  it("is the cover, then one slide per block in order", () => {
    expect(names(base)).toEqual(["cover", "diagram", "summary", "code", "takeaway"]);
  });
  it("puts the quick check last", () => {
    expect(names({ ...base, question })).toEqual(["cover", "diagram", "summary", "code", "takeaway", "quiz"]);
  });
  it("asks the question first on review cards", () => {
    expect(names({ ...base, question }, true)).toEqual(["cover", "quiz", "diagram", "summary", "code", "takeaway"]);
  });
  it("shows any block type the template uses, including media", () => {
    const media: Block[] = [
      { type: "image", src: "https://cdn.example/a.png", alt: "a" },
      { type: "video", src: "https://cdn.example/v.mp4", alt: "v" },
    ];
    expect(names({ ...base, blocks: [...media, { type: "takeaway" }] })).toEqual(["cover", "image", "video", "takeaway"]);
  });
  it("names a missing slide as the cover (reports before a swipe settles)", () => {
    expect(slideName(undefined)).toBe("cover");
  });
});

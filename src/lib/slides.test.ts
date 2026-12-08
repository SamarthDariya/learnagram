import { describe, expect, it } from "vitest";
import type { PostView } from "@/content/types";
import { buildSlides } from "./slides";

const base: PostView = {
  id: "x",
  conceptId: "x",
  version: 1,
  format: "concept",
  creator: { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true },
  title: "X",
  topic: "backend",
  difficulty: 1,
  hook: "?",
  explanation: "…",
  example: { kind: "text", content: "…" },
  takeaway: "!",
};
const kinds = (c: PostView, review = false) => buildSlides(c, review).map((s) => s.kind);
const question = { prompt: "?", options: ["a", "b"], answer: 0, why: "." };

describe("buildSlides", () => {
  it("follows the card structure", () => {
    expect(kinds(base)).toEqual(["cover", "explain", "example", "takeaway"]);
  });
  it("puts the diagram right after the cover and the quiz last", () => {
    expect(kinds({ ...base, question, visual: { scene: "http-request", steps: ["a", "b", "c", "d"] } })).toEqual([
      "cover",
      "reel",
      "explain",
      "example",
      "takeaway",
      "quiz",
    ]);
  });
  it("asks the question first on review cards", () => {
    expect(kinds({ ...base, question }, true)).toEqual(["cover", "quiz", "explain", "example", "takeaway"]);
  });
  it("shows image and video slides after the diagram", () => {
    expect(kinds({ ...base, visual: { scene: "db-index", steps: [] }, media: [{ kind: "video", src: "v.mp4", alt: "v" }] })).toEqual([
      "cover",
      "reel",
      "media",
      "explain",
      "example",
      "takeaway",
    ]);
  });

  it("uses each story format's template", () => {
    const incident = {
      company: "C",
      when: "2019",
      timeline: [{ time: "1", event: "e" }],
      rootCause: "r",
      fix: "f",
      lessons: ["l"],
      source: { title: "s", url: "https://example.com" },
    };
    expect(kinds({ ...base, format: "incident", example: undefined, incident, question })).toEqual([
      "cover", "explain", "timeline", "text", "text", "list", "quiz",
    ]);
    const bug = { language: "js", code: "x", bugLines: [1], reveal: "r", fixed: "y" };
    expect(kinds({ ...base, format: "spot-the-bug", example: undefined, bug })).toEqual(["cover", "code", "code", "code", "takeaway"]);
    const side = { name: "A", points: ["p"], pickWhen: "w" };
    expect(kinds({ ...base, format: "versus", example: undefined, versus: { left: side, right: side, trap: "t" } })).toEqual([
      "cover", "compare", "pick", "text", "takeaway",
    ]);
  });
});

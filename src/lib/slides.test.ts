import { describe, expect, it } from "vitest";
import type { PostView } from "@/content/types";
import { buildSlides } from "./slides";

const base: PostView = {
  id: "x",
  conceptId: "x",
  version: 1,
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
});

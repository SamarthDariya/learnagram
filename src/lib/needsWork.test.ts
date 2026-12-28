import { describe, expect, it } from "vitest";
import { missedConcepts } from "./needsWork";

const p = (lastCorrect: boolean | undefined, due: number, lastSeen = 1) => ({ firstSeen: 1, lastSeen, updatedAt: lastSeen, timesSeen: 1, box: 0, due, lastCorrect });

describe("missed concepts", () => {
  it("lists only wrong last answers, most recently missed first", () => {
    const progress = { old: p(false, 100), right: p(true, 400), new: p(false, 300), unanswered: p(undefined, 500) };
    expect(missedConcepts({ progress, known: [] })).toEqual(["new", "old"]);
  });

  it("isn't reordered by looking at a post again", () => {
    const progress = { old: p(false, 100, 9999), new: p(false, 300, 5) };
    expect(missedConcepts({ progress, known: [] })).toEqual(["new", "old"]);
  });

  it("leaves out concepts since marked as known", () => {
    expect(missedConcepts({ progress: { a: p(false, 100), b: p(false, 200) }, known: ["b"] })).toEqual(["a"]);
  });
});

import { describe, expect, it } from "vitest";
import { addAnswer, reviewResult, type ReviewAnswers } from "./review";

const session = (...given: [string, boolean][]) => given.reduce<ReviewAnswers>((a, [id, ok]) => addAnswer(a, id, ok), {});

describe("review session score", () => {
  it("counts only the first answer to each post", () => {
    const answers = session(["a", false], ["a", true], ["b", true], ["b", false]);
    expect(answers).toEqual({ a: false, b: true });
    expect(reviewResult(answers, 2).title).toBe("1 of 2 right");
  });

  it("scores the answered posts and says how many were skipped", () => {
    const r = reviewResult(session(["a", true], ["b", false], ["c", true]), 5);
    expect(r.title).toBe("2 of 3 right");
    expect(r.text).toContain("You skipped 2 of 5.");
  });

  it("says missed ones come back tomorrow only when something was missed", () => {
    expect(reviewResult(session(["a", true], ["b", false]), 2).text).toContain("come back tomorrow");
    const perfect = reviewResult(session(["a", true], ["b", true]), 2);
    expect(perfect.title).toBe("2 of 2 right");
    expect(perfect.text).toContain("further apart");
  });

  it("handles a session with no answers and one with nothing due", () => {
    expect(reviewResult({}, 3)).toMatchObject({ answered: 0, title: "Nothing answered yet" });
    expect(reviewResult({}, 3).text).toContain("You skipped 3 of 3.");
    expect(reviewResult({}, 0).title).toBe("No reviews due");
  });
});

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONCEPTS, POSTS, TEMPLATES } from "./catalog";
import { checkBatchFiles, type BatchFile } from "./checkBatchFiles";
import { PATHS, TOPICS } from "./topics";

const topics = TOPICS.map((t) => t.id);
const example = JSON.parse(readFileSync("content-drafts/example-batch.json", "utf8"));
const existing = { concepts: CONCEPTS, posts: POSTS, templates: TEMPLATES, codePaths: PATHS.map((p) => p.id) };

/** a one-post batch whose concept `id` links to `related`; the post is about `about` (default: its own concept) */
const day = (series: string, id: string, related: string[] = [], opts: { about?: string; topic?: string; broken?: boolean } = {}) => ({
  series,
  concepts: [{ id, title: `Concept ${id}`, topic: opts.topic ?? "fundamentals", related }],
  posts: [{ ...example.posts[0], id: `${id}-post`, conceptId: opts.about ?? id, ...(opts.broken ? { templateId: "no-such-format" } : {}) }],
});
const check = (files: BatchFile[]) => checkBatchFiles(files, existing, topics);
const problemsOf = (files: BatchFile[]) => Object.fromEntries(check(files).map((r) => [r.file, r.problems]));

describe("content:check across files", () => {
  it("accepts a day that links an earlier day's concept when both files are checked together", () => {
    const files = [
      { file: "day-01.json", raw: day("course", "first") },
      { file: "day-02.json", raw: day("course", "second", ["first"]) },
    ];
    expect(problemsOf(files)).toEqual({ "day-01.json": [], "day-02.json": [] });
  });

  it("still reports the link when that day is checked alone", () => {
    expect(problemsOf([{ file: "day-02.json", raw: day("course", "second", ["first"]) }])).toEqual({
      "day-02.json": ['concept second: links to unknown concept "first"'],
    });
  });

  it("doesn't count concepts from a file that can't be read", () => {
    const files: BatchFile[] = [
      { file: "day-01.json", error: "Unexpected token } in JSON" },
      { file: "day-02.json", raw: day("course", "second", ["first"]) },
    ];
    expect(problemsOf(files)).toEqual({
      "day-01.json": ["Unexpected token } in JSON"],
      "day-02.json": ['concept second: links to unknown concept "first"'],
    });
  });

  it("fails a day whose earlier day can't be imported, down the whole chain", () => {
    const files = [
      { file: "day-01.json", raw: day("course", "first", [], { broken: true }) },
      { file: "day-02.json", raw: day("course", "second", ["first"]) },
      { file: "day-03.json", raw: day("course", "third", ["second"]) },
    ];
    const problems = problemsOf(files);
    expect(problems["day-01.json"]).toEqual(['post first-post: unknown format "no-such-format"']);
    expect(problems["day-02.json"]).toEqual(["concept first comes from day-01.json, which can't be imported"]);
    expect(problems["day-03.json"]).toEqual(["concept second comes from day-02.json, which can't be imported"]);
  });

  it("warns when a later file defines a concept again with another topic (the import keeps the first)", () => {
    const later = { ...day("course", "other"), concepts: [...day("course", "other").concepts, { id: "shared", title: "Shared", topic: "optics", related: [] }] };
    const [, second] = check([
      { file: "day-01.json", raw: day("course", "shared") },
      { file: "day-02.json", raw: later },
    ]);
    expect(second.warnings).toEqual(['concept shared is also defined in day-01.json with topic "fundamentals": the import keeps the first, so "optics" here is ignored']);
  });

  it("warns when a post is about another series' concept, and flags ids two series share", () => {
    const files = [
      { file: "ddia.json", raw: day("ddia", "replication") },
      { file: "interview.json", raw: day("interview", "leaders", [], { about: "replication" }) },
      { file: "dsa.json", raw: day("dsa", "replication") },
    ];
    const [, interview, dsa] = check(files);
    expect(interview.problems).toEqual([]);
    expect(interview.warnings).toEqual([
      'post leaders-post is about concept replication of series "ddia" (ddia.json): it shares that concept\'s progress and reviews',
    ]);
    expect(dsa.problems).toContain('concept replication: already used by series "ddia" in ddia.json');
  });
});

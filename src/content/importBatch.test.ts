import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONCEPTS, TEMPLATES } from "./catalog";
import { checkBatch, MAX_BATCH_POSTS, parseBatch } from "./importBatch";
import { TOPICS } from "./topics";

const topics = TOPICS.map((t) => t.id);
const example = JSON.parse(readFileSync("content-drafts/example-batch.json", "utf8"));
const existing = { concepts: new Set(CONCEPTS.map((c) => c.id)), templates: new Map(TEMPLATES.map((t) => [t.id, t])) };

// the tests below build batches inline; they all belong to one series unless they say otherwise
const parse = (raw: unknown, t: readonly string[]) => parseBatch(raw && typeof raw === "object" && !Array.isArray(raw) ? { series: "tests", ...raw } : raw, t);

describe("bulk import batches", () => {
  it("accepts the example batch, ready to publish", () => {
    const b = parse(example, topics);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    const c = checkBatch(b.value, existing);
    expect(c.problems).toEqual([]);
    expect([...c.notReady]).toEqual([]);
  });

  it("needs a series name", () => {
    const noSeries = { ...example, series: undefined };
    const msg = 'series must name the series the batch belongs to: lowercase letters, digits and dashes, at most 40 characters (e.g. "ddia")';
    for (const raw of [noSeries, { ...example, series: "DDIA day 1" }, { ...example, series: 5 }, { ...example, series: "s".repeat(41) }]) expect(parseBatch(raw, topics)).toEqual({ ok: false, problems: [msg] });
    expect(parseBatch(example, topics)).toMatchObject({ ok: true, value: { series: "examples" } });
  });

  it("names each problem by its place in the file", () => {
    const b = parse({ posts: [example.posts[0], { ...example.posts[0], id: "Bad Id", hook: 5 }] }, topics);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.problems).toEqual(["post 2 (Bad Id): hook must be text"]);
  });

  it("refuses bad ids, reserved ids, duplicates, empty and oversized batches", () => {
    const post = example.posts[0];
    const problems = (raw: unknown) => {
      const b = parse(raw, topics);
      return b.ok ? [] : b.problems;
    };
    expect(problems({ posts: [{ ...post, id: "Bad Id" }] })).toEqual(["post 1 (Bad Id): id must be lowercase letters, digits and dashes"]);
    expect(problems({ posts: [{ ...post, id: "import" }] })).toEqual(['post 1 (import): "import" can\'t be used as an id']);
    expect(problems({ posts: [post, post] })).toEqual([`post id "${post.id}" appears more than once`]);
    expect(problems({})).toEqual(["the batch has no posts, concepts or paths"]);
    expect(problems([])).toHaveLength(1);
    expect(problems({ posts: Array(MAX_BATCH_POSTS + 1).fill(post) })).toEqual([`a batch can have at most ${MAX_BATCH_POSTS} posts`]);
  });

  it("stops on unknown concepts, formats and links, but lets unfinished posts in as drafts", () => {
    const post = example.posts[0];
    const b = parse(
      {
        concepts: [{ id: "new-one", title: "New", topic: "backend", related: ["nowhere"] }],
        posts: [
          { ...post, id: "a", conceptId: "missing" },
          { ...post, id: "b", conceptId: "new-one", templateId: "missing" },
          { ...post, id: "c", conceptId: "new-one", hook: "" },
        ],
      },
      topics,
    );
    if (!b.ok) throw new Error(b.problems.join("; "));
    const c = checkBatch(b.value, existing);
    expect(c.problems).toEqual([
      'concept new-one: links to unknown concept "nowhere"',
      'post a: unknown concept "missing" (add it to the batch\'s concepts)',
      'post b: unknown format "missing"',
    ]);
    expect(c.notReady.get("c")).toEqual(["hook is empty"]);
    expect(c.notReady.has("b")).toBe(false);
  });

  it("takes paths: ordered post ids from the batch or already saved, never a code path's id", () => {
    const post = example.posts[0];
    const path = { id: "my-series", name: "My series", topic: "system-design", description: "Read in order", postIds: [post.id, "saved-post"] };
    const parsed = parse({ concepts: example.concepts, posts: [post], paths: [path] }, topics);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.paths).toEqual([path]);
    // without a database (content:check) posts outside the batch can't be checked
    expect(checkBatch(parsed.value, existing).problems).toEqual([]);
    expect(checkBatch(parsed.value, { ...existing, posts: new Set(["saved-post"]) }).problems).toEqual([]);
    expect(checkBatch(parsed.value, { ...existing, posts: new Set() }).problems).toEqual(['path my-series: unknown post "saved-post"']);
    expect(checkBatch(parsed.value, { ...existing, codePaths: new Set(["my-series"]) }).problems).toEqual(["path my-series: this id belongs to a path in the code"]);

    // posts must be in the path's track: here saved-post's concept is a JEE topic
    const tracks = { ...existing, postConcepts: new Map([["saved-post", "physics-concept"]]), conceptTopics: new Map([["physics-concept", "optics" as const]]) };
    expect(checkBatch(parsed.value, tracks).problems).toEqual(['path my-series: post "saved-post" is in another track (jee), not se']);
    // other topics in the same track are fine
    const sameTrack = { ...tracks, conceptTopics: new Map([["physics-concept", "databases" as const]]) };
    expect(checkBatch(parsed.value, sameTrack).problems).toEqual([]);

    const problems = (p: object) => {
      const b = parse({ paths: [{ ...path, ...p }] }, topics);
      return b.ok ? [] : b.problems;
    };
    expect(problems({ topic: "maths" })).toEqual(['path 1 (my-series): unknown topic "maths"']);
    expect(problems({ postIds: [] })).toEqual(["path 1 (my-series): postIds must be a list of post ids"]);
    expect(problems({ postIds: ["a", "a"] })).toEqual(["path 1 (my-series): postIds lists a post more than once"]);
    expect(problems({ name: "" })).toEqual(["path 1 (my-series): name must be 1–60 characters"]);
    expect(parse({ paths: [path, path] }, topics)).toEqual({ ok: false, problems: ['path id "my-series" appears more than once'] });
  });
});

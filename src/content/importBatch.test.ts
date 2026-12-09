import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CONCEPTS, TEMPLATES } from "./catalog";
import { checkBatch, MAX_BATCH_POSTS, parseBatch } from "./importBatch";
import { TOPICS } from "./topics";

const topics = TOPICS.map((t) => t.id);
const example = JSON.parse(readFileSync("content-drafts/example-batch.json", "utf8"));
const existing = { concepts: new Set(CONCEPTS.map((c) => c.id)), templates: new Map(TEMPLATES.map((t) => [t.id, t])) };

describe("bulk import batches", () => {
  it("accepts the example batch, ready to publish", () => {
    const b = parseBatch(example, topics);
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    const c = checkBatch(b.value, existing);
    expect(c.problems).toEqual([]);
    expect([...c.notReady]).toEqual([]);
  });

  it("names each problem by its place in the file", () => {
    const b = parseBatch({ posts: [example.posts[0], { ...example.posts[0], id: "Bad Id", hook: 5 }] }, topics);
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.problems).toEqual(["post 2 (Bad Id): hook must be text"]);
  });

  it("refuses bad ids, reserved ids, duplicates, empty and oversized batches", () => {
    const post = example.posts[0];
    const problems = (raw: unknown) => {
      const b = parseBatch(raw, topics);
      return b.ok ? [] : b.problems;
    };
    expect(problems({ posts: [{ ...post, id: "Bad Id" }] })).toEqual(["post 1 (Bad Id): id must be lowercase letters, digits and dashes"]);
    expect(problems({ posts: [{ ...post, id: "import" }] })).toEqual(['post 1 (import): "import" can\'t be used as an id']);
    expect(problems({ posts: [post, post] })).toEqual([`post id "${post.id}" appears more than once`]);
    expect(problems({})).toEqual(["the batch has no posts or concepts"]);
    expect(problems([])).toHaveLength(1);
    expect(problems({ posts: Array(MAX_BATCH_POSTS + 1).fill(post) })).toEqual([`a batch can have at most ${MAX_BATCH_POSTS} posts`]);
  });

  it("stops on unknown concepts, formats and links, but lets unfinished posts in as drafts", () => {
    const post = example.posts[0];
    const b = parseBatch(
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
});

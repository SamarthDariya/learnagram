import { describe, expect, it } from "vitest";
import { POSTS } from "./catalog";
import { parseConcept, parsePostDraft, slugify } from "./parsePost";

describe("parsePostDraft", () => {
  it("round-trips every seed post unchanged (minus server fields)", () => {
    for (const p of POSTS) {
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { status, version, creatorId, ...draft } = p;
      const r = parsePostDraft(JSON.parse(JSON.stringify(p)));
      expect(r.ok, p.id).toBe(true);
      if (r.ok) expect(r.value, p.id).toEqual(JSON.parse(JSON.stringify(draft)));
    }
  });

  it("keeps only known fields, so the client can't set status, version or creator", () => {
    const [p] = POSTS;
    const r = parsePostDraft({ ...p, status: "published", version: 99, creatorId: "someone", extra: "x", blocks: [{ type: "takeaway", evil: 1 }] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.value).not.toHaveProperty("status");
    expect(r.value).not.toHaveProperty("version");
    expect(r.value).not.toHaveProperty("creatorId");
    expect(r.value).not.toHaveProperty("extra");
    expect(r.value.blocks).toEqual([{ type: "takeaway" }]);
  });

  it("accepts an unfinished draft (empty text is for postProblems to judge)", () => {
    const r = parsePostDraft({ id: "x", conceptId: "c", templateId: "concept", difficulty: 1, hook: "", summary: "", takeaway: "", blocks: [] });
    expect(r.ok).toBe(true);
  });

  it("rejects bad shapes with readable problems", () => {
    const r = parsePostDraft({ id: 5, difficulty: "hard", blocks: [{ type: "laser" }, { type: "list", label: "L", items: "not a list" }], question: { options: [1] } });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems).toEqual(
      expect.arrayContaining(["id must be text", "difficulty must be a whole number", "block 1 has an unknown block type", "block 2 item must be a list", "quick check option 1 must be text"]),
    );
  });

  it("refuses highlight line numbers below 1", () => {
    const code = (highlight: number[]) => ({ id: "x", conceptId: "c", templateId: "concept", difficulty: 1, hook: "", summary: "", takeaway: "", blocks: [{ type: "code", label: "L", language: "js", code: "a", highlight }] });
    expect(parsePostDraft(code([1])).ok).toBe(true);
    for (const bad of [0, -2]) {
      const r = parsePostDraft(code([bad]));
      expect(r.ok, String(bad)).toBe(false);
      if (!r.ok) expect(r.problems).toEqual(["block 1 highlight 1 must be a line number (1 or more)"]);
    }
  });

  it("caps sizes", () => {
    const r = parsePostDraft({ id: "x", conceptId: "c", templateId: "concept", difficulty: 1, hook: "h".repeat(7000), summary: "", takeaway: "", blocks: Array(21).fill({ type: "takeaway" }) });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toEqual(expect.arrayContaining(["hook is far too long", "blocks can have at most 20 entries"]));
  });
});

describe("parseConcept", () => {
  const topics = ["backend", "databases"];
  it("accepts a valid concept and drops empty link lists", () => {
    expect(parseConcept({ id: "cache-stampede", title: " Cache stampede ", topic: "backend", related: [] }, topics)).toEqual({
      ok: true,
      value: { id: "cache-stampede", title: "Cache stampede", topic: "backend" },
    });
  });
  it("rejects bad ids, titles and topics", () => {
    const r = parseConcept({ id: "Bad Id", title: "", topic: "maths" }, topics);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problems).toHaveLength(3);
  });
});

it("slugifies titles into ids", () => {
  expect(slugify("Cache stampede!")).toBe("cache-stampede");
  expect(slugify("  Coulomb's law (2) ")).toBe("coulomb-s-law-2");
  expect(slugify("Café")).toBe("cafe");
});

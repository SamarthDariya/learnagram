import { describe, expect, it } from "vitest";
import { PHYSICS_SCENES } from "@/visuals/physics";
import { SE_SCENES } from "@/visuals/scenes";
import { CONCEPTS, CREATORS, OFFICIAL_CREATOR_ID, POSTS, TEMPLATES } from "./catalog";
import { postProblems, slideLines } from "./postRules";
import { CODE_MAX_LINES } from "./templates";
import { SCENES as SCENE_LIST } from "./scenes";
import type { Post } from "./types";
import PUBLISHED_IDS from "./published-posts.json";
import { PATHS, SUBJECTS, TOPICS, trackOfTopic } from "./topics";

const conceptIds = new Set(CONCEPTS.map((c) => c.id));
const postById = new Map(POSTS.map((p) => [p.id, p]));
const creatorIds = new Set(CREATORS.map((c) => c.id));
const SCENES: Record<string, { steps: number }> = { ...SE_SCENES, ...PHYSICS_SCENES };
const trackOfConcept = (id: string) => trackOfTopic(CONCEPTS.find((c) => c.id === id)!.topic);

describe("subject list", () => {
  it("puts every topic under a subject of the same track", () => {
    for (const t of TOPICS) {
      const s = SUBJECTS.find((x) => x.id === t.subject);
      expect(s, t.id).toBeDefined();
      expect(s!.track, t.id).toBe(t.track);
    }
  });
});

describe("concepts and posts", () => {
  it("has unique concept, post and creator ids", () => {
    expect(conceptIds.size).toBe(CONCEPTS.length);
    expect(postById.size).toBe(POSTS.length);
    expect(creatorIds.size).toBe(CREATORS.length);
  });

  it("links every post to a real concept and creator", () => {
    for (const p of POSTS) {
      expect(conceptIds, p.id).toContain(p.conceptId);
      expect(creatorIds, p.id).toContain(p.creatorId);
      expect(p.version, p.id).toBeGreaterThanOrEqual(1);
    }
  });

  it("gives every concept a published LearnAgram post with the same id", () => {
    // users' synced progress and bookmarks rely on this until creator posts exist (#12)
    for (const c of CONCEPTS) {
      const p = postById.get(c.id);
      expect(p?.conceptId, c.id).toBe(c.id);
      expect(p?.creatorId, c.id).toBe(OFFICIAL_CREATOR_ID);
      expect(p?.status, c.id).toBe("published");
    }
  });

  it("never removes a published post id", () => {
    // Saves, progress and shared links point at these. To retire a post, keep it and change its status.
    for (const id of PUBLISHED_IDS) expect(postById.has(id), `${id} was published and must keep existing`).toBe(true);
  });

  it("lists every published post in published-posts.json", () => {
    const listed = new Set(PUBLISHED_IDS);
    for (const p of POSTS) if (p.status === "published") expect(listed, `add "${p.id}" to src/content/published-posts.json`).toContain(p.id);
  });

  it("passes the post rules of its template (the same check the Studio and import use)", () => {
    const templates = new Map(TEMPLATES.map((t) => [t.id, t]));
    for (const p of POSTS) expect(postProblems(p, templates.get(p.templateId)), p.id).toEqual([]);
  });

  it("only accepts https media or files served by the app itself", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === base.templateId);
    const withImage = (src: string) => postProblems({ ...base, blocks: [...base.blocks, { type: "image", src, alt: "a picture" }] }, template);
    const mediaProblems = (src: string) => withImage(src).filter((e) => e.includes("source must be"));
    expect(mediaProblems("https://cdn.example.com/a.png")).toEqual([]);
    expect(mediaProblems("/media/a.png")).toEqual([]);
    for (const bad of ["//evil.example/a.png", "/\\evil.example/a.png", "http://example.com/a.png", "javascript:alert(1)"]) expect(mediaProblems(bad), bad).not.toEqual([]);
  });

  it("takes deep dives as a summary, then one or more text slides, then the optional example and pitfalls", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "deep-dive");
    const text = (label: string) => ({ type: "text" as const, label, body: "One step of the idea." });
    const deepDive = (blocks: Post["blocks"]) => postProblems({ ...base, templateId: "deep-dive", blocks }, template);
    expect(deepDive([{ type: "summary", label: "The idea" }, text("Step 1"), text("Step 2"), text("Step 3"), { type: "takeaway" }])).toEqual([]);
    const code = { type: "code" as const, label: "Example", language: "text", code: "1 + 1 = 2" };
    const pitfalls = { type: "list" as const, label: "Pitfalls", items: ["one", "two"] };
    expect(deepDive([{ type: "summary", label: "The idea" }, text("Step 1"), code, pitfalls, { type: "takeaway" }])).toEqual([]);
    expect(deepDive([{ type: "summary", label: "The idea" }, { type: "takeaway" }])).toContainEqual(expect.stringContaining('missing a "text" block'));
    expect(deepDive([{ type: "summary", label: "The idea" }, text("Step 1"), code, text("Step 2"), { type: "takeaway" }])).not.toEqual([]);
  });

  it("takes interview problems as the ask, requirements, an optional estimate, entities and API, the design, then levels", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "interview-problem");
    const check = (blocks: Post["blocks"]) => postProblems({ ...base, templateId: "interview-problem", blocks }, template);
    const list = (label: string) => ({ type: "list" as const, label, items: ["one", "two", "three"] });
    const text = (label: string) => ({ type: "text" as const, label, body: "One part of the design." });
    const api = { type: "code" as const, label: "Entities and API", language: "text", code: "POST /urls → { code }" };
    const head: Post["blocks"] = [{ type: "summary", label: "The ask" }, list("Functional requirements"), list("Non-functional requirements")];
    const tail: Post["blocks"] = [list("What each level shows"), { type: "takeaway" }];
    expect(check([...head, api, text("Create"), text("Redirect"), ...tail])).toEqual([]);
    expect(check([...head, text("Back of the envelope"), api, text("Create"), text("Redirect"), ...tail])).toEqual([]);
    expect(check([...head, api, text("Create"), ...tail])).toContainEqual(expect.stringContaining('needs at least 2 "text" blocks in a row (High-level design), has 1'));
    expect(check([head[0], list("Functional requirements"), api, text("Create"), text("Redirect"), ...tail])).not.toEqual([]);
    // without the API block the first design slide counts as the estimate; only the cause is reported
    expect(check([...head, text("Create"), text("Redirect"), ...tail])).toEqual([
      'missing a "code" block (Entities and API) where block 5 ("text") is',
    ]);
  });

  it("takes design options as the problem, at least two options, an optional comparison, then the takeaway", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "design-options");
    const check = (blocks: Post["blocks"]) => postProblems({ ...base, templateId: "design-options", blocks }, template);
    const option = (label: string) => ({ type: "text" as const, label, body: "Why it fails or wins." });
    const compare = { type: "compare" as const, label: "Side by side", sides: [{ name: "Lock", points: ["simple"] }, { name: "Queue", points: ["fair"] }] };
    expect(check([{ type: "summary", label: "The problem" }, option("Bad: …"), option("Good: …"), option("Great: …"), { type: "takeaway" }])).toEqual([]);
    expect(check([{ type: "summary", label: "The problem" }, option("Bad: …"), option("Great: …"), compare, { type: "takeaway" }])).toEqual([]);
    expect(check([{ type: "summary", label: "The problem" }, option("Great: …"), { type: "takeaway" }])).toContainEqual(expect.stringContaining("needs at least 2"));
  });

  it("takes coding problems as the problem, brute force, the insight, the solution, an optional trace, complexity, then the takeaway", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "dsa-problem");
    const check = (blocks: Post["blocks"]) => postProblems({ ...base, templateId: "dsa-problem", blocks }, template);
    const text = (label: string) => ({ type: "text" as const, label, body: "One step towards the answer." });
    const code = (label: string) => ({ type: "code" as const, label, language: "python", code: "return 0" });
    const list = (label: string) => ({ type: "list" as const, label, items: ["Time: O(n)", "Space: O(1)"] });
    const head: Post["blocks"] = [{ type: "summary", label: "The problem" }, text("Brute force"), text("The insight")];
    expect(check([...head, code("Solution"), list("Complexity"), { type: "takeaway" }])).toEqual([]);
    expect(check([...head, text("Step 2"), code("Solution"), code("Trace"), list("Complexity"), list("Same pattern"), { type: "takeaway" }])).toEqual([]);
    // the brute force and at least one insight are required
    expect(check([head[0], text("The insight"), code("Solution"), list("Complexity"), { type: "takeaway" }])).toEqual([
      'missing a "text" block (Brute force) where block 2 ("text") is',
    ]);
    expect(check([...head, code("Solution"), { type: "takeaway" }])).toContainEqual(expect.stringContaining('missing a "list" block (Complexity)'));
    // a "Same pattern" list without the complexity list is reported as the missing complexity, not checked as it
    const similar = { type: "list" as const, label: "Same pattern", items: ["one", "two", "three", "four"] };
    expect(check([...head, code("Solution"), similar, { type: "takeaway" }])).toEqual([
      'missing a "list" block (Complexity) where block 5 ("list") is',
    ]);
    // item limits: complexity 2–3, same pattern 2–4
    const items = (label: string, n: number) => ({ type: "list" as const, label, items: Array.from({ length: n }, (_, i) => `item ${i + 1}`) });
    const withLists = (...lists: Post["blocks"]) => check([...head, code("Solution"), ...lists, { type: "takeaway" }]);
    expect(withLists(items("Complexity", 3), items("Same pattern", 4))).toEqual([]);
    expect(withLists(items("Complexity", 1))).toContainEqual(expect.stringContaining("needs at least 2 items (has 1)"));
    expect(withLists(items("Complexity", 4))).toContainEqual(expect.stringContaining("at most 3 items (has 4)"));
    expect(withLists(items("Complexity", 2), items("Same pattern", 1))).toContainEqual(expect.stringContaining("needs at least 2 items (has 1)"));
    expect(withLists(items("Complexity", 2), items("Same pattern", 5))).toContainEqual(expect.stringContaining("at most 4 items (has 5)"));
    // code slides fit one screen: at most 15 lines
    const long = { type: "code" as const, label: "Solution", language: "python", code: Array.from({ length: 16 }, (_, i) => `x = ${i}`).join("\n") };
    expect(check([...head, long, list("Complexity"), { type: "takeaway" }])).toEqual([expect.stringContaining("code is too long for one slide (16 lines, at most 15)")]);
    expect(check([...head, { ...long, code: long.code.split("\n").slice(0, 15).join("\n") + "\n" }, list("Complexity"), { type: "takeaway" }])).toEqual([]);
  });

  it("takes papers as the summary, the problem, the key idea, results, limits, then the takeaway, with a source", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "paper-explained");
    const source = { title: "Attention Is All You Need", url: "https://arxiv.org/abs/1706.03762" };
    const check = (blocks: Post["blocks"], src: Post["source"] | null = source) => postProblems({ ...base, templateId: "paper-explained", source: src ?? undefined, blocks }, template);
    const text = (label: string) => ({ type: "text" as const, label, body: "One step." });
    const stats = { type: "stats" as const, label: "Results", items: [{ value: "28.4", label: "BLEU" }, { value: "3.5 days", label: "training" }] };
    const limits = { type: "list" as const, label: "Limits", items: ["Quadratic in length", "Needs lots of data"] };
    const ok: Post["blocks"] = [{ type: "summary", label: "In short" }, text("The problem"), text("The key idea"), text("Step 2"), stats, limits, { type: "takeaway" }];
    expect(check(ok)).toEqual([]);
    expect(check(ok, null)).toContainEqual(expect.stringContaining("must link their source"));
    expect(check([{ type: "summary", label: "In short" }, text("The problem"), stats, limits, { type: "takeaway" }])).toContainEqual(expect.stringContaining('"text" block (The key idea)'));
  });

  it("takes math intuition as the intuition, formula, parts, worked example, an optional why, then the takeaway", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "math-intuition");
    const check = (blocks: Post["blocks"]) => postProblems({ ...base, templateId: "math-intuition", blocks }, template);
    const code = (label: string) => ({ type: "code" as const, label, language: "text", code: "softmax(x)_i = e^x_i / sum_j e^x_j" });
    const parts = { type: "list" as const, label: "What each part means", items: ["e^x makes every score positive", "the sum makes them add to 1"] };
    const head: Post["blocks"] = [{ type: "summary", label: "The intuition" }, code("The formula"), parts, code("Worked example")];
    expect(check([...head, { type: "takeaway" }])).toEqual([]);
    expect(check([...head, { type: "text", label: "Why it matters", body: "Every classifier ends with it." }, { type: "takeaway" }])).toEqual([]);
    expect(check([head[0], head[1], head[2], { type: "takeaway" }])).toContainEqual(expect.stringContaining('"code" block (Worked example)'));
  });

  it("takes model walkthroughs as the big picture, at least two stages, optional code and comparison, failure modes, then the takeaway", () => {
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "model-walkthrough");
    const check = (blocks: Post["blocks"]) => postProblems({ ...base, templateId: "model-walkthrough", blocks }, template);
    const stage = (label: string) => ({ type: "text" as const, label, body: "Takes vectors in, hands vectors on." });
    const wrong = { type: "list" as const, label: "Where it goes wrong", items: ["Stale index", "Wrong chunk size"] };
    const compare = { type: "compare" as const, label: "Training vs inference", sides: [{ name: "Training", points: ["all tokens at once"] }, { name: "Inference", points: ["one token at a time"] }] };
    const code = { type: "code" as const, label: "In code", language: "python", code: "y = model(x)" };
    const big: Post["blocks"] = [{ type: "summary", label: "The big picture" }];
    expect(check([...big, stage("Embed"), stage("Retrieve"), wrong, { type: "takeaway" }])).toEqual([]);
    expect(check([...big, stage("Embed"), stage("Retrieve"), stage("Generate"), code, compare, wrong, { type: "takeaway" }])).toEqual([]);
    expect(check([...big, stage("Embed"), wrong, { type: "takeaway" }])).toContainEqual(expect.stringContaining("needs at least 2"));
  });

  it("limits every format's code slides to one phone screen", () => {
    for (const t of TEMPLATES) for (const s of t.slots) if (s.type === "code") expect([t.id, s.label, s.maxLines]).toEqual([t.id, s.label, CODE_MAX_LINES]);
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "deep-dive");
    const example = (lines: number) => ({ type: "code" as const, label: "Example", language: "python", code: Array.from({ length: lines }, (_, i) => `x = ${i}`).join("\n") });
    const check = (lines: number) => postProblems({ ...base, templateId: "deep-dive", blocks: [{ type: "summary", label: "The idea" }, { type: "text", label: "Step", body: "One step." }, example(lines), { type: "takeaway" }] }, template);
    expect(check(CODE_MAX_LINES)).toEqual([]);
    expect(check(CODE_MAX_LINES + 1)).toEqual([`block 3 (code) code is too long for one slide (${CODE_MAX_LINES + 1} lines, at most ${CODE_MAX_LINES})`]);
  });

  it("makes deep-dive text that won't fit one phone screen continue on another slide", () => {
    expect(slideLines("short")).toBe(1);
    expect(slideLines("a\n\nb")).toBe(3);
    expect(slideLines("x".repeat(73))).toBe(3);
    const base = POSTS.find((p) => p.templateId === "concept")!;
    const template = TEMPLATES.find((t) => t.id === "deep-dive");
    const long = Array.from({ length: 11 }, (_, i) => `• point ${i + 1}`).join("\n");
    const problems = (summary: string, body: string) =>
      postProblems({ ...base, templateId: "deep-dive", summary, blocks: [{ type: "summary", label: "The idea" }, { type: "text", label: "Step", body }, { type: "takeaway" }] }, template).filter((e) => e.includes("another slide"));
    expect(problems("Short idea.", "Fits on one screen.")).toEqual([]);
    expect(problems("Short idea.", long)).toEqual([expect.stringContaining("block 2 (text) text is too long for one slide (about 11 lines, at most 10)")]);
    expect(problems(long, "Fits.")).toEqual([expect.stringContaining("summary is too long for one slide")]);
    // other formats keep their own rules: a concept's summary has no line limit
    expect(postProblems({ ...base, summary: long }, TEMPLATES.find((t) => t.id === "concept")).filter((e) => e.includes("another slide"))).toEqual([]);
  });

  it("only seeds real-world stories that link their https source", () => {
    for (const p of POSTS) {
      if (p.templateId === "incident" || p.templateId === "case-study") expect(p.source?.url, p.id).toMatch(/^https:\/\//);
    }
  });

  it("only links to concepts that exist, in the same track", () => {
    for (const c of CONCEPTS) {
      for (const r of [...(c.related ?? []), ...(c.prerequisites ?? [])]) {
        expect(conceptIds, `${c.id} → ${r}`).toContain(r);
        expect(trackOfConcept(r), `${c.id} → ${r}`).toBe(trackOfTopic(c.topic));
      }
    }
  });

  it("lists every drawn scene with its real step count (src/content/scenes.ts)", () => {
    expect(Object.fromEntries(Object.entries(SCENE_LIST).map(([id, s]) => [id, s.steps]))).toEqual(
      Object.fromEntries(Object.entries(SCENES).map(([id, s]) => [id, s.steps])),
    );
  });

  it("gives each animated diagram exactly one caption per step", () => {
    for (const p of POSTS)
      for (const b of p.blocks) {
        if (b.type !== "diagram") continue;
        expect(b.steps.length, p.id).toBe(SCENES[b.scene].steps);
        for (const caption of b.steps) expect(caption.length, `${p.id}: "${caption}"`).toBeLessThanOrEqual(110);
      }
  });

  it("has a valid quick-check answer on every post", () => {
    for (const p of POSTS) {
      if (!p.question) continue;
      expect(p.question.answer, p.id).toBeGreaterThanOrEqual(0);
      expect(p.question.answer, p.id).toBeLessThan(p.question.options.length);
      expect(new Set(p.question.options).size, `${p.id}: duplicate options`).toBe(p.question.options.length);
    }
  });
});

describe("paths", () => {
  it("belong to a creator and list that creator's published posts in their track", () => {
    for (const path of PATHS) {
      expect(creatorIds, path.id).toContain(path.creatorId);
      for (const id of path.postIds) {
        const p = postById.get(id);
        expect(p, `${path.id} → ${id}`).toBeDefined();
        expect(p!.creatorId, `${path.id} → ${id}`).toBe(path.creatorId);
        expect(p!.status, `${path.id} → ${id}`).toBe("published");
        expect(trackOfConcept(p!.conceptId), `${path.id} → ${id}`).toBe(trackOfTopic(path.topic));
      }
    }
  });
});

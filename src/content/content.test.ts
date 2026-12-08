import { describe, expect, it } from "vitest";
import { PHYSICS_SCENES } from "@/visuals/physics";
import { SE_SCENES } from "@/visuals/scenes";
import { CONCEPTS, CREATORS, OFFICIAL_CREATOR_ID, POSTS } from "./catalog";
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

  it("gives every post the content its format needs", () => {
    const https = (url: string) => expect(url, "source must be an https link").toMatch(/^https:\/\//);
    for (const p of POSTS) {
      const has = { concept: !!p.example, incident: !!p.incident, "case-study": !!p.caseStudy, "spot-the-bug": !!p.bug, versus: !!p.versus };
      expect(has[p.format], `${p.id} is a ${p.format} post`).toBe(true);
      // exactly one format's content, so a post can't render as two templates
      expect(Object.values(has).filter(Boolean).length, p.id).toBe(1);
      if (p.incident) {
        https(p.incident.source.url);
        expect(p.incident.timeline.length, p.id).toBeGreaterThanOrEqual(3);
        expect(p.incident.lessons.length, p.id).toBeGreaterThanOrEqual(2);
      }
      if (p.caseStudy) {
        https(p.caseStudy.source.url);
        expect(p.caseStudy.numbers.length, p.id).toBeGreaterThanOrEqual(2);
        expect(p.caseStudy.numbers.length, p.id).toBeLessThanOrEqual(4);
      }
      if (p.bug) {
        const lines = p.bug.code.split("\n").length;
        for (const n of p.bug.bugLines) expect(n >= 1 && n <= lines, `${p.id}: bug line ${n}`).toBe(true);
        expect(p.bug.fixed).not.toBe(p.bug.code);
      }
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

  it("gives each animated diagram exactly one caption per step", () => {
    for (const p of POSTS) {
      if (!p.visual) continue;
      expect(p.visual.steps.length, p.id).toBe(SCENES[p.visual.scene].steps);
      for (const caption of p.visual.steps) expect(caption.length, `${p.id}: "${caption}"`).toBeLessThanOrEqual(110);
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

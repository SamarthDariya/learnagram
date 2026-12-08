import { describe, expect, it } from "vitest";
import { PHYSICS_SCENES } from "@/visuals/physics";
import { SE_SCENES } from "@/visuals/scenes";
import { CONCEPTS } from "./concepts";
import { PATHS, trackOfTopic } from "./topics";

const ids = new Set(CONCEPTS.map((c) => c.id));
const SCENES: Record<string, { steps: number }> = { ...SE_SCENES, ...PHYSICS_SCENES };

describe("content", () => {
  it("has unique concept ids", () => {
    expect(ids.size).toBe(CONCEPTS.length);
  });

  it("only links to concepts that exist", () => {
    for (const c of CONCEPTS) {
      for (const r of [...(c.related ?? []), ...(c.prerequisites ?? [])]) expect(ids, `${c.id} → ${r}`).toContain(r);
    }
    for (const p of PATHS) for (const id of p.conceptIds) expect(ids, `${p.id} → ${id}`).toContain(id);
  });

  it("gives each animated diagram exactly one caption per step", () => {
    for (const c of CONCEPTS) {
      if (!c.visual) continue;
      expect(c.visual.steps.length, c.id).toBe(SCENES[c.visual.scene].steps);
      for (const caption of c.visual.steps) expect(caption.length, `${c.id}: "${caption}"`).toBeLessThanOrEqual(110);
    }
  });

  it("keeps links and paths inside one track", () => {
    const track = (id: string) => trackOfTopic(CONCEPTS.find((c) => c.id === id)!.topic);
    for (const c of CONCEPTS) {
      for (const r of [...(c.related ?? []), ...(c.prerequisites ?? [])]) expect(track(r), `${c.id} → ${r}`).toBe(trackOfTopic(c.topic));
    }
    for (const p of PATHS) for (const id of p.conceptIds) expect(track(id), `${p.id} → ${id}`).toBe(trackOfTopic(p.topic));
  });

  it("has a valid quick-check answer on every concept", () => {
    for (const c of CONCEPTS) {
      if (!c.question) continue;
      expect(c.question.answer, c.id).toBeGreaterThanOrEqual(0);
      expect(c.question.answer, c.id).toBeLessThan(c.question.options.length);
      expect(new Set(c.question.options).size, `${c.id}: duplicate options`).toBe(c.question.options.length);
    }
  });
});

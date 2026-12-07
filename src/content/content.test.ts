import { describe, expect, it } from "vitest";
import { SCENES } from "@/visuals/scenes";
import { CONCEPTS } from "./concepts";
import { PATHS } from "./topics";

const ids = new Set(CONCEPTS.map((c) => c.id));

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
});

import { describe, expect, it } from "vitest";
import { TEMPLATES } from "@/content/catalog";
import { matchTemplate } from "@/content/postRules";
import type { Block, Concept, PostTemplate } from "@/content/types";
import { addButtons, emptyBlock, insertAt, newDraft } from "./slots";

const concept: Concept = { id: "new-idea", title: "A new idea", topic: "dsa" };
const add = (blocks: Block[], slot: number, t: PostTemplate) => {
  const at = insertAt(blocks, slot, t);
  return [...blocks.slice(0, at), emptyBlock(t.slots[slot]), ...blocks.slice(at)];
};

describe("Studio editor slots", () => {
  it.each(TEMPLATES.map((t) => [t.id, t] as const))("starts a %s draft with every required slide in place", (_, t) => {
    const draft = newDraft(t, concept);
    expect(draft.templateId).toBe(t.id);
    expect(matchTemplate(draft.blocks, t).problems).toEqual([]);
  });

  it.each(TEMPLATES.map((t) => [t.id, t] as const))("keeps a %s draft in shape whichever add button is used", (_, t) => {
    const blocks = newDraft(t, concept).blocks;
    for (const { slot } of addButtons(t, blocks)) {
      const next = add(blocks, slot, t);
      const { slots, problems } = matchTemplate(next, t);
      expect(problems).toEqual([]);
      // the new slide is matched to the slot whose button added it
      expect(slots[insertAt(blocks, slot, t)]).toBe(t.slots[slot]);
    }
  });

  it("offers no button for a slot that takes one slide and has it", () => {
    const t = TEMPLATES.find((x) => x.id === "dsa-problem")!;
    const labels = addButtons(t, newDraft(t, concept).blocks).map((b) => b.label);
    expect(labels).toEqual(["Text: The insight", "Code: Trace", "List: Same pattern"]);
  });
});

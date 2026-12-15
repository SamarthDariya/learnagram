import { SCENES } from "@/content/scenes";
import type { PostDraft } from "@/content/parsePost";
import { matchTemplate } from "@/content/postRules";
import type { Block, BlockType, Concept, PostTemplate, TemplateSlot } from "@/content/types";

/** The editor's template logic, kept free of React so it can be tested. */

/** Names shown in the editor. */
export const BLOCK_NAME: Record<BlockType, string> = {
  summary: "Summary",
  takeaway: "Takeaway",
  text: "Text",
  list: "List",
  timeline: "Timeline",
  stats: "Numbers",
  code: "Code",
  compare: "Side by side",
  choice: "Choices",
  diagram: "Animated diagram",
  image: "Image",
  video: "Video",
};

/** A new, empty block for a template slot (with as many empty items as the slot needs). */
export function emptyBlock(slot: TemplateSlot): Block {
  const label = slot.label ?? BLOCK_NAME[slot.type];
  const n = Math.max(slot.minItems ?? 1, 1);
  const times = <T,>(make: () => T) => Array.from({ length: n }, make);
  switch (slot.type) {
    case "summary":
      return { type: "summary", label };
    case "takeaway":
      return { type: "takeaway" };
    case "text":
      return { type: "text", label, body: "" };
    case "list":
      return { type: "list", label, items: times(() => "") };
    case "timeline":
      return { type: "timeline", label, items: times(() => ({ time: "", event: "" })) };
    case "stats":
      return { type: "stats", label, items: times(() => ({ value: "", label: "" })) };
    case "code":
      return { type: "code", label, language: "", code: "" };
    case "compare":
      return { type: "compare", label, sides: Array.from({ length: Math.max(slot.minItems ?? 2, 2) }, () => ({ name: "", points: [""] })) };
    case "choice":
      return { type: "choice", label, options: Array.from({ length: Math.max(slot.minItems ?? 2, 2) }, () => ({ name: "", text: "" })) };
    case "diagram":
      return { type: "diagram", scene: "http-request", steps: Array.from({ length: SCENES["http-request"].steps }, () => "") };
    case "image":
      return { type: "image", src: "", alt: "" };
    case "video":
      return { type: "video", src: "", alt: "" };
  }
}

export const newDraft = (t: PostTemplate, c: Concept): PostDraft => ({
  id: c.id,
  conceptId: c.id,
  templateId: t.id,
  difficulty: 1,
  hook: "",
  summary: "",
  takeaway: "",
  // a repeated slot that needs several blocks (minRepeat) starts with that many
  blocks: t.slots.filter((s) => !s.optional).flatMap((s) => Array.from({ length: s.repeat ? Math.max(1, s.minRepeat ?? 1) : 1 }, () => emptyBlock(s))),
});

/** Where a new block for the template's slot number `slot` goes: after every block that fills an earlier
 *  or the same slot (the blocks are matched to slots the way postProblems does). */
export function insertAt(blocks: Block[], slot: number, t: PostTemplate): number {
  const matched = matchTemplate(blocks, t).slots.map((s) => (s ? t.slots.indexOf(s) : -1));
  let at = blocks.length;
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (matched[i] > slot) at = i;
    else break;
  }
  return at;
}

/** The "Add a slide" buttons: one per block type, or one per slot when a type fills several slots
 *  (e.g. an interview problem's estimate and its design slides). A slot that takes one block and
 *  already has it gets no button: a second block would only be matched to the next slot. */
export function addButtons(t: PostTemplate, blocks: Block[]): { slot: number; label: string }[] {
  const filled = new Set(matchTemplate(blocks, t).slots);
  const count = (type: Block["type"]) => t.slots.filter((s) => s.type === type).length;
  return t.slots.flatMap((s, slot) => {
    if (!s.repeat && filled.has(s)) return [];
    return [{ slot, label: count(s.type) > 1 && s.label ? `${BLOCK_NAME[s.type]}: ${s.label}` : BLOCK_NAME[s.type] }];
  });
}

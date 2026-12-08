import type { Block, PostView } from "@/content/types";

/**
 * The slides of one post, swiped sideways like an Instagram carousel:
 * cover (hook) → one slide per block → quick check. The post's template decides its blocks,
 * which keeps a fixed structure per format (PRD card structure).
 */
export type Slide = { kind: "cover" } | { kind: "quiz" } | { kind: "block"; block: Block };

/** Name of a slide for events and reports, e.g. "cover", "timeline", "quiz". */
export const slideName = (s: Slide | undefined) => (!s ? "cover" : s.kind === "block" ? s.block.type : s.kind);

export function buildSlides(post: PostView, review: boolean): Slide[] {
  const slides: Slide[] = [{ kind: "cover" }];
  // Review: recall before re-reading (PRD §10).
  if (review && post.question) slides.push({ kind: "quiz" });
  for (const block of post.blocks) slides.push({ kind: "block", block });
  if (!review && post.question) slides.push({ kind: "quiz" });
  return slides;
}

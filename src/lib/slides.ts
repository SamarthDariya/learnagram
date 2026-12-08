import type { MediaItem, PostView } from "@/content/types";

/**
 * The slides of one post, swiped sideways like an Instagram carousel.
 * The order keeps the PRD card structure: hook → (visual) → explanation → example → takeaway → quick check.
 */
export type Slide =
  | { kind: "cover" }
  | { kind: "reel" }
  | { kind: "media"; item: MediaItem }
  | { kind: "explain" }
  | { kind: "example" }
  | { kind: "takeaway" }
  | { kind: "quiz" };

export function buildSlides(concept: PostView, review: boolean): Slide[] {
  const slides: Slide[] = [{ kind: "cover" }];
  // Review: recall before re-reading (PRD §10).
  if (review && concept.question) slides.push({ kind: "quiz" });
  if (concept.visual) slides.push({ kind: "reel" });
  for (const item of concept.media ?? []) slides.push({ kind: "media", item });
  slides.push({ kind: "explain" }, { kind: "example" }, { kind: "takeaway" });
  if (!review && concept.question) slides.push({ kind: "quiz" });
  return slides;
}

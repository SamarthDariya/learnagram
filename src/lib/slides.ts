import type { MediaItem, PostView, Source } from "@/content/types";

/**
 * The slides of one post, swiped sideways like an Instagram carousel.
 * Each post format has a fixed template (see PostFormat in src/content/types.ts), keeping the
 * PRD's fixed card structure per format. Story slides use a few generic kinds (text, list, …).
 */
export type Slide =
  | { kind: "cover" }
  | { kind: "reel" }
  | { kind: "media"; item: MediaItem }
  | { kind: "explain" }
  | { kind: "example" }
  | { kind: "takeaway" }
  | { kind: "quiz" }
  | { kind: "text"; label: string; body: string; source?: Source }
  | { kind: "list"; label: string; items: string[]; source?: Source }
  | { kind: "timeline"; label: string; items: { time: string; event: string }[] }
  | { kind: "stats"; label: string; items: { value: string; label: string }[] }
  | { kind: "code"; label: string; language: string; code: string; highlight?: number[]; note?: string }
  | { kind: "compare" }
  | { kind: "pick" };

/** What each format is called on its cover. */
export const FORMAT_LABEL: Record<PostView["format"], { emoji: string; name: string; plural: string }> = {
  concept: { emoji: "💡", name: "Concept", plural: "Concepts" },
  incident: { emoji: "🚨", name: "Incident", plural: "Incidents" },
  "case-study": { emoji: "📈", name: "Case study", plural: "Case studies" },
  "spot-the-bug": { emoji: "🐛", name: "Spot the bug", plural: "Spot the bug" },
  versus: { emoji: "⚔️", name: "X vs Y", plural: "X vs Y" },
};

function body(p: PostView): Slide[] {
  switch (p.format) {
    case "incident": {
      const s = p.incident!;
      return [
        { kind: "explain" },
        { kind: "timeline", label: `What happened · ${s.when}`, items: s.timeline },
        { kind: "text", label: "Root cause", body: s.rootCause },
        { kind: "text", label: "How they fixed it", body: s.fix },
        { kind: "list", label: "Lessons", items: s.lessons, source: s.source },
      ];
    }
    case "case-study": {
      const s = p.caseStudy!;
      return [
        { kind: "text", label: "The problem", body: s.problem },
        { kind: "stats", label: `${s.company} in numbers`, items: s.numbers },
        { kind: "list", label: "What they did", items: s.approach },
        { kind: "text", label: "Result", body: s.result, source: s.source },
        { kind: "takeaway" },
      ];
    }
    case "spot-the-bug": {
      const b = p.bug!;
      return [
        { kind: "code", label: "Find the bug", language: b.language, code: b.code, note: "Think first, then swipe →" },
        { kind: "code", label: "The bug", language: b.language, code: b.code, highlight: b.bugLines, note: b.reveal },
        { kind: "code", label: "The fix", language: b.language, code: b.fixed },
        { kind: "takeaway" },
      ];
    }
    case "versus": {
      const v = p.versus!;
      return [{ kind: "compare" }, { kind: "pick" }, { kind: "text", label: "The trap", body: v.trap }, { kind: "takeaway" }];
    }
    default:
      return [{ kind: "explain" }, { kind: "example" }, { kind: "takeaway" }];
  }
}

export function buildSlides(post: PostView, review: boolean): Slide[] {
  const slides: Slide[] = [{ kind: "cover" }];
  // Review: recall before re-reading (PRD §10).
  if (review && post.question) slides.push({ kind: "quiz" });
  if (post.visual) slides.push({ kind: "reel" });
  for (const item of post.media ?? []) slides.push({ kind: "media", item });
  slides.push(...body(post));
  if (!review && post.question) slides.push({ kind: "quiz" });
  return slides;
}

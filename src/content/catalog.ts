import { SE_ENTRIES } from "./concepts";
import { JEE_PHYSICS } from "./jee-physics";
import { SE_STORIES } from "./se-stories";
import type { Block, BugHunt, CaseStudy, Concept, Creator, Difficulty, IncidentStory, Post, QuickCheck, SceneId, SeedFormat, Versus } from "./types";

/**
 * The content as the database will hold it (#11): creators, concepts and posts.
 * Server code reads this through src/lib/server/content.ts; client code must not import it.
 *
 * The files in this folder are written as LearnAgram entries: one concept plus LearnAgram's own
 * post about it, sharing one id. This file splits them. Creator posts (#12) will be separate posts
 * of the same concepts.
 */

export const OFFICIAL_CREATOR_ID = "learnagram";

export const CREATORS: Creator[] = [
  {
    id: OFFICIAL_CREATOR_ID,
    handle: "learnagram",
    name: "LearnAgram",
    bio: "Bite-sized concepts with animated diagrams, made by the LearnAgram team.",
    kind: "official",
    verified: true,
  },
];

/** A concept and LearnAgram's post about it, written together in the content files (seed format). */
export interface OfficialEntry extends Concept {
  /** defaults to concept */
  format?: SeedFormat;
  /** bump when fixing a published post; defaults to 1 */
  version?: number;
  /** defaults to published */
  status?: Post["status"];
  difficulty: Difficulty;
  hook: string;
  explanation: string;
  takeaway: string;
  question?: QuickCheck;
  deeper?: string;
  example?: { kind: "code" | "text"; content: string };
  incident?: IncidentStory;
  caseStudy?: CaseStudy;
  bug?: BugHunt;
  versus?: Versus;
  visual?: { scene: SceneId; steps: string[] };
}

const ENTRIES: OfficialEntry[] = [...SE_ENTRIES, ...SE_STORIES, ...JEE_PHYSICS];

/** The blocks of a seed entry, following its built-in template (src/content/templates.ts). */
export function seedBlocks(e: OfficialEntry): Block[] {
  switch (e.format ?? "concept") {
    case "incident": {
      const s = e.incident!;
      return [
        { type: "summary", label: "In short" },
        { type: "timeline", label: `Timeline · ${s.when}`, items: s.timeline },
        { type: "text", label: "Root cause", body: s.rootCause },
        { type: "text", label: "How they fixed it", body: s.fix },
        { type: "list", label: "Lessons", items: s.lessons, showSource: true },
      ];
    }
    case "case-study": {
      const s = e.caseStudy!;
      return [
        { type: "text", label: "The problem", body: s.problem },
        { type: "stats", label: `${s.company} in numbers`, items: s.numbers },
        { type: "list", label: "What they did", items: s.approach },
        { type: "text", label: "Result", body: s.result, showSource: true },
        { type: "takeaway" },
      ];
    }
    case "spot-the-bug": {
      const b = e.bug!;
      return [
        { type: "code", label: "Find the bug", language: b.language, code: b.code, note: "Think first, then swipe →" },
        { type: "code", label: "The bug", language: b.language, code: b.code, highlight: b.bugLines, note: b.reveal },
        { type: "code", label: "The fix", language: b.language, code: b.fixed },
        { type: "takeaway" },
      ];
    }
    case "versus": {
      const v = e.versus!;
      const sides = [v.left, v.right];
      return [
        { type: "compare", label: "Side by side", sides: sides.map(({ name, points }) => ({ name, points })) },
        { type: "choice", label: "When to pick which", options: sides.map((s) => ({ name: s.name, text: `Pick it when ${s.pickWhen}` })) },
        { type: "text", label: "The trap", body: v.trap },
        { type: "takeaway" },
      ];
    }
    default: {
      const blocks: Block[] = [];
      if (e.visual) blocks.push({ type: "diagram", scene: e.visual.scene, steps: e.visual.steps });
      blocks.push({ type: "summary", label: "How it works" });
      if (e.example) blocks.push({ type: "code", label: "Example", language: e.example.kind === "code" ? "code" : "text", code: e.example.content });
      blocks.push({ type: "takeaway" });
      return blocks;
    }
  }
}

export const CONCEPTS: Concept[] = ENTRIES.map(({ id, title, topic, prerequisites, related }) => ({ id, title, topic, prerequisites, related }));

export const POSTS: Post[] = ENTRIES.map((e) => ({
  id: e.id,
  conceptId: e.id,
  creatorId: OFFICIAL_CREATOR_ID,
  templateId: e.format ?? "concept",
  status: e.status ?? "published",
  version: e.version ?? 1,
  difficulty: e.difficulty,
  hook: e.hook,
  summary: e.explanation,
  takeaway: e.takeaway,
  question: e.question,
  deeper: e.deeper,
  blocks: seedBlocks(e),
  source: e.incident?.source ?? e.caseStudy?.source,
}));

export { BUILT_IN_TEMPLATES as TEMPLATES } from "./templates";

import { SE_ENTRIES } from "./concepts";
import { JEE_PHYSICS } from "./jee-physics";
import { SE_STORIES } from "./se-stories";
import type { Concept, Creator, Post } from "./types";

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

/** A concept and LearnAgram's post about it, written together in the content files. */
export interface OfficialEntry extends Concept, Omit<Post, "id" | "conceptId" | "creatorId" | "status" | "version" | "format"> {
  /** defaults to concept */
  format?: Post["format"];
  /** bump when fixing a published post (for example after a "Report a mistake"); defaults to 1 */
  version?: number;
  /** defaults to published */
  status?: Post["status"];
}

const ENTRIES: OfficialEntry[] = [...SE_ENTRIES, ...SE_STORIES, ...JEE_PHYSICS];

export const CONCEPTS: Concept[] = ENTRIES.map(({ id, title, topic, prerequisites, related }) => ({ id, title, topic, prerequisites, related }));

export const POSTS: Post[] = ENTRIES.map((e) => ({
  id: e.id,
  conceptId: e.id,
  creatorId: OFFICIAL_CREATOR_ID,
  status: e.status ?? "published",
  version: e.version ?? 1,
  format: e.format ?? "concept",
  difficulty: e.difficulty,
  hook: e.hook,
  explanation: e.explanation,
  example: e.example,
  incident: e.incident,
  caseStudy: e.caseStudy,
  bug: e.bug,
  versus: e.versus,
  takeaway: e.takeaway,
  question: e.question,
  deeper: e.deeper,
  visual: e.visual,
  media: e.media,
}));

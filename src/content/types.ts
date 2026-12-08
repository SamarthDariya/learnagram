/** A separate feed for a different audience. Users pick one at onboarding and can switch in Progress. */
export type TrackId = "se" | "jee";

export type TopicId =
  // software engineering
  | "fundamentals"
  | "backend"
  | "databases"
  | "system-design"
  | "infrastructure"
  | "practices"
  // JEE Class 12 Physics
  | "electrostatics"
  | "current-electricity"
  | "magnetism"
  | "optics";

/** SE: beginner / intermediate / advanced. JEE: NCERT basics / JEE Main / JEE Advanced. */
export type Difficulty = 1 | 2 | 3;

export interface Topic {
  id: TopicId;
  track: TrackId;
  subject: SubjectId;
  name: string;
  emoji: string;
  blurb: string;
}

export interface QuickCheck {
  prompt: string;
  options: string[];
  /** index into options */
  answer: number;
  /** shown after the user answers */
  why: string;
}

/** Diagrams drawn in code (src/visuals/scenes.tsx). Adding an id here requires adding its scene. */
export type SceneId =
  | "http-request"
  | "load-balancer"
  | "cache-aside"
  | "db-index"
  | "message-queue"
  | "rate-limiter"
  // JEE Physics
  | "coulomb"
  | "field-lines"
  | "gauss"
  | "capacitor"
  | "drift"
  | "kirchhoff"
  | "wheatstone"
  | "lorentz"
  | "faraday"
  | "tir";

/**
 * A visual made in code: an SVG scene that plays step by step like a short reel.
 * One caption per step; a single step is a still diagram.
 */
export interface Visual {
  scene: SceneId;
  steps: string[];
}

/**
 * Image or video slides from files (future: creator uploads, stored on S3 behind a CDN).
 * Not used by any concept yet; the feed already knows how to show them.
 */
export interface MediaItem {
  kind: "image" | "video";
  src: string;
  /** required: describes the image/video for screen readers */
  alt: string;
  /** video only: still frame shown before it plays */
  poster?: string;
}

/**
 * Content model (see issue #18):
 *   Track → Subject → Topic (chapter): the subject list. We own it; creators tag posts into it.
 *   Concept: one syllabus idea ("Coulomb's law"). One of each, owned by us. Progress, reviews
 *     and "I know this" are per concept, so a second creator's post doesn't re-teach it.
 *   Post: one creator's explanation of a concept. Saves, shares and reports are per post.
 *   Creator: who made a post or path. LearnAgram itself is the "official" creator.
 */

export type SubjectId = "software" | "physics";

export interface Subject {
  id: SubjectId;
  track: TrackId;
  name: string;
  emoji: string;
}

export interface Creator {
  id: string;
  handle: string;
  name: string;
  bio: string;
  /** official = made by the LearnAgram team */
  kind: "official" | "creator";
  verified: boolean;
  /** image URL (S3/CDN later); initials are shown when missing */
  avatar?: string;
}

export interface Concept {
  id: string;
  title: string;
  topic: TopicId;
  /** concept ids */
  prerequisites?: string[];
  /** concept ids */
  related?: string[];
}

/**
 * How a post tells its story. Each format has its own fixed slide template (src/lib/slides.ts):
 *  concept      hook → diagram → how it works → example → takeaway → quick check
 *  incident     hook → what happened → timeline → root cause → fix → lessons → quick check
 *  case-study   hook → the problem → numbers → what they did → result → takeaway → quick check
 *  spot-the-bug hook → the code → the bug → the fix → takeaway → quick check
 *  versus       hook → side by side → when to pick which → the trap → takeaway → quick check
 */
export type PostFormat = "concept" | "incident" | "case-study" | "spot-the-bug" | "versus";

/** A public write-up a real-world post is based on. We retell in our own words and link it. */
export interface Source {
  title: string;
  url: string;
}

export interface IncidentStory {
  company: string;
  /** e.g. "July 2019" */
  when: string;
  /** a few short beats, in order */
  timeline: { time: string; event: string }[];
  rootCause: string;
  fix: string;
  lessons: string[];
  source: Source;
}

export interface CaseStudy {
  company: string;
  problem: string;
  /** 2–4 headline numbers, e.g. { value: "177 → 72", label: "database nodes" } */
  numbers: { value: string; label: string }[];
  approach: string[];
  result: string;
  source: Source;
}

export interface BugHunt {
  language: string;
  /** the buggy code, as the reader first sees it */
  code: string;
  /** 1-based lines to highlight when the bug is revealed */
  bugLines: number[];
  /** what goes wrong and why */
  reveal: string;
  /** the corrected code */
  fixed: string;
}

export interface VersusSide {
  name: string;
  points: string[];
  /** "Pick it when …" */
  pickWhen: string;
}

export interface Versus {
  left: VersusSide;
  right: VersusSide;
  /** the common mistake */
  trap: string;
}

/** draft → in_review → published, or rejected. Only published posts are served. */
export type PostStatus = "draft" | "in_review" | "published" | "rejected";

export interface Post {
  /** never changes once published: users' saves and progress refer to it */
  id: string;
  conceptId: string;
  creatorId: string;
  status: PostStatus;
  /** bumped on every fix after publishing; mistake reports record it */
  version: number;
  /** defaults to "concept" in the content files */
  format: PostFormat;
  difficulty: Difficulty;
  /** short question or statement that opens the card */
  hook: string;
  /** ~50–120 words. For stories: the short summary (detail sheet, search). */
  explanation: string;
  /** concept posts: required (checked by tests) */
  example?: { kind: "code" | "text"; content: string };
  incident?: IncidentStory;
  caseStudy?: CaseStudy;
  bug?: BugHunt;
  versus?: Versus;
  /** one sentence */
  takeaway: string;
  question?: QuickCheck;
  /** longer explanation shown in "Teach me more" */
  deeper?: string;
  /** PRD card field 5: diagram / animation, drawn in code (LearnAgram posts only) */
  visual?: Visual;
  /** image/video slides (creator uploads, later) */
  media?: MediaItem[];
}

/** The public part of a creator, sent with each post. */
export type CreatorCard = Pick<Creator, "id" | "handle" | "name" | "kind" | "verified" | "avatar">;

/**
 * What the phone receives: a published post joined with its concept and creator.
 * prerequisites/related are post ids (the post shown for each linked concept).
 */
export interface PostView extends Omit<Post, "status" | "creatorId"> {
  title: string;
  topic: TopicId;
  creator: CreatorCard;
  prerequisites?: string[];
  related?: string[];
}

/** A creator's ordered course through their own posts. */
export interface LearningPath {
  id: string;
  creatorId: string;
  name: string;
  topic: TopicId;
  description: string;
  postIds: string[];
}

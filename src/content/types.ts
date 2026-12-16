/** A separate feed for a different audience. Users pick one at onboarding and can switch in Progress. */
export type TrackId = "se" | "jee" | "finance" | "ai";

export type TopicId =
  // software engineering
  | "fundamentals"
  | "dsa"
  | "backend"
  | "databases"
  | "system-design"
  | "infrastructure"
  | "practices"
  // JEE Class 12 Physics
  | "electrostatics"
  | "current-electricity"
  | "magnetism"
  | "optics"
  // Finance and investing (India)
  | "markets"
  | "stock-analysis"
  | "derivatives"
  | "personal-finance"
  | "money-tax"
  | "fixed-income"
  | "risk-psychology"
  // AI & machine learning
  | "ml-math"
  | "ml-basics"
  | "deep-learning"
  | "llms"
  | "ai-engineering"
  | "mlops";

/** SE: beginner / intermediate / advanced. JEE: NCERT basics / JEE Main / JEE Advanced. Finance: new / investing / trading. AI: curious / builder / ML engineer. */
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

export type SubjectId = "software" | "physics" | "money" | "ai";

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

/** A public write-up a real-world post is based on. We retell in our own words and link it. */
export interface Source {
  title: string;
  url: string;
}

/* ───────────── Blocks and templates (#11) ─────────────
 * A post is: cover (hook) → its blocks, one slide each → quick check.
 * A format is a template: which blocks a post needs, in what order. Built-in formats live in
 * src/content/templates.ts; new formats (and later creator-made ones) are just new templates.
 * The renderer only knows block types, so a new block type is the only thing that needs code.
 */

export type Block =
  /** shows the post's summary */
  | { type: "summary"; label: string }
  /** shows the post's takeaway, big */
  | { type: "takeaway" }
  | { type: "text"; label: string; body: string; showSource?: boolean }
  | { type: "list"; label: string; items: string[]; showSource?: boolean }
  | { type: "timeline"; label: string; items: { time: string; event: string }[] }
  | { type: "stats"; label: string; items: { value: string; label: string }[] }
  /** language "text" shows preformatted text (worked numbers, outputs) */
  | { type: "code"; label: string; language: string; code: string; highlight?: number[]; note?: string }
  | { type: "compare"; label: string; sides: { name: string; points: string[] }[] }
  | { type: "choice"; label: string; options: { name: string; text: string }[] }
  /** an animated diagram drawn in code (src/visuals), one caption per step */
  | { type: "diagram"; scene: SceneId; steps: string[] }
  | { type: "image"; src: string; alt: string; caption?: string }
  | { type: "video"; src: string; alt: string; poster?: string };

export type BlockType = Block["type"];

/** One position in a template. */
export interface TemplateSlot {
  type: BlockType;
  /** default label shown in the editor and used for new posts */
  label?: string;
  optional?: boolean;
  /** may appear several times in a row */
  repeat?: boolean;
  /** for repeat slots: the fewest blocks it needs */
  minRepeat?: number;
  /** for list/timeline/stats/compare/choice: how many items */
  minItems?: number;
  maxItems?: number;
  /** help text for whoever fills it in */
  hint?: string;
  /** for summary/text slides: the most lines (see slideLines) that fit one phone screen
   *  without scrolling; longer text has to continue on another slide. For code slides: the most code lines. */
  maxLines?: number;
}

export interface PostTemplate {
  /** "concept", "incident", … ; posts store it as templateId */
  id: string;
  name: string;
  plural: string;
  emoji: string;
  /** small line on the cover, e.g. "A real outage, retold" */
  coverHint: string;
  slots: TemplateSlot[];
  /** real-world posts must link the write-up they retell */
  requiresSource: boolean;
  /** built in = owned by the code (src/content/templates.ts) */
  builtIn: boolean;
}

/** draft → in_review → published, or rejected. Only published posts are served. */
export type PostStatus = "draft" | "in_review" | "published" | "rejected";

export interface Post {
  /** never changes once published: users' saves and progress refer to it */
  id: string;
  conceptId: string;
  creatorId: string;
  templateId: string;
  status: PostStatus;
  /** bumped on every change after publishing; mistake reports record it */
  version: number;
  difficulty: Difficulty;
  /** short question or statement on the cover */
  hook: string;
  /** ~50–120 words: the "how it works" text for concepts, the short summary for stories (detail sheet, search) */
  summary: string;
  /** one sentence */
  takeaway: string;
  question?: QuickCheck;
  /** longer explanation shown in "Teach me more" */
  deeper?: string;
  blocks: Block[];
  source?: Source;
}

/** What the phone needs to know about a post's format. */
export type FormatCard = Pick<PostTemplate, "id" | "name" | "plural" | "emoji" | "coverHint">;

/** The public part of a creator, sent with each post. */
export type CreatorCard = Pick<Creator, "id" | "handle" | "name" | "kind" | "verified" | "avatar">;

/**
 * What the phone receives: a published post joined with its concept and creator.
 * prerequisites/related are post ids (the post shown for each linked concept).
 */
export interface PostView extends Omit<Post, "status" | "creatorId" | "templateId"> {
  format: FormatCard;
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

/** What the phone gets about a path (summary): enough to list it in Explore and open it offline. */
export type PathCard = Omit<LearningPath, "creatorId">;

/* ───────────── Seed authoring (src/content/*.ts files) ─────────────
 * The content files written before the database use these per-format shapes;
 * src/content/catalog.ts converts them into blocks. New content is added in the Studio.
 */

export type SeedFormat = "concept" | "incident" | "case-study" | "spot-the-bug" | "versus";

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


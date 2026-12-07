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

/** Who made the post. Everything is by LearnAgram today; creators come later. */
export interface Author {
  name: string;
  handle: string;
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

export interface Concept {
  id: string;
  title: string;
  topic: TopicId;
  difficulty: Difficulty;
  /** short question or statement that opens the card */
  hook: string;
  /** ~50–120 words */
  explanation: string;
  example: { kind: "code" | "text"; content: string };
  /** one sentence */
  takeaway: string;
  question?: QuickCheck;
  /** longer explanation shown in "Teach me more" */
  deeper?: string;
  prerequisites?: string[];
  related?: string[];
  /** PRD card field 5: diagram / animation, drawn in code */
  visual?: Visual;
  /** extra image/video slides (creator content, later) */
  media?: MediaItem[];
  /** defaults to LearnAgram */
  author?: Author;
}

export interface LearningPath {
  id: string;
  name: string;
  topic: TopicId;
  description: string;
  conceptIds: string[];
}

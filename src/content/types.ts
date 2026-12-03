export type TopicId =
  | "fundamentals"
  | "backend"
  | "databases"
  | "system-design"
  | "infrastructure"
  | "practices";

export type Difficulty = 1 | 2 | 3; // 1 beginner, 2 intermediate, 3 advanced

export interface Topic {
  id: TopicId;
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
}

export interface LearningPath {
  id: string;
  name: string;
  topic: TopicId;
  description: string;
  conceptIds: string[];
}

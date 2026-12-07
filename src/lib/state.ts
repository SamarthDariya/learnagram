import type { Difficulty, TopicId, TrackId } from "@/content/types";

/** Shape of a user's learning state, shared by the client store, sync merge and server. */

export interface ConceptProgress {
  firstSeen: number;
  lastSeen: number;
  timesSeen: number;
  /** spaced repetition box (0 = struggling) */
  box: number;
  /** timestamp when this concept should come back as a review */
  due?: number;
  lastCorrect?: boolean;
  /** last time any field changed; used to merge copies from different devices */
  updatedAt?: number;
}

export interface UserState {
  onboarded: boolean;
  /** which feed: software engineering or JEE */
  track: TrackId;
  level: Difficulty;
  /** concepts per day; null = no limit */
  dailyGoal: number | null;
  interests: TopicId[];
  /** last change to track / level / dailyGoal / interests */
  settingsChangedAt: number;
  bookmarks: string[];
  known: string[];
  /** "b:<id>" / "k:<id>" → when that bookmark / known flag last changed (so removals sync) */
  flagChangedAt: Record<string, number>;
  progress: Record<string, ConceptProgress>;
  /** local date (YYYY-MM-DD) → concept ids learned that day */
  days: Record<string, string[]>;
  /** when the user last pressed "Reset progress"; anything older is ignored when merging */
  resetAt: number;
}

export const DEFAULT_STATE: UserState = {
  onboarded: false,
  track: "se",
  level: 1,
  dailyGoal: 10,
  interests: [],
  settingsChangedAt: 0,
  bookmarks: [],
  known: [],
  flagChangedAt: {},
  progress: {},
  days: {},
  resetAt: 0,
};

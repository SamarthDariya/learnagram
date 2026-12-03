"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { Difficulty, TopicId } from "@/content/types";

/**
 * All user state lives in localStorage for V1 (anonymous usage, no backend).
 * The shape is versioned so it can later be synced to an account.
 */

const STORAGE_KEY = "learnagram:v1";
const DAY = 24 * 60 * 60 * 1000;
/** Leitner-style review intervals in days, indexed by box */
const REVIEW_INTERVALS = [1, 3, 7, 14, 30];

export interface ConceptProgress {
  firstSeen: number;
  lastSeen: number;
  timesSeen: number;
  /** spaced repetition box (0 = struggling) */
  box: number;
  /** timestamp when this concept should come back as a review */
  due?: number;
  lastCorrect?: boolean;
}

export interface UserState {
  onboarded: boolean;
  level: Difficulty;
  /** concepts per day; null = no limit */
  dailyGoal: number | null;
  interests: TopicId[];
  bookmarks: string[];
  known: string[];
  progress: Record<string, ConceptProgress>;
  /** local date (YYYY-MM-DD) → concept ids learned that day */
  days: Record<string, string[]>;
}

const DEFAULT_STATE: UserState = {
  onboarded: false,
  level: 1,
  dailyGoal: 10,
  interests: [],
  bookmarks: [],
  known: [],
  progress: {},
  days: {},
};

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function load(): UserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    return { ...DEFAULT_STATE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STATE;
  }
}

function save(state: UserState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // storage unavailable (private mode etc.) — app still works for the session
  }
}

export function computeStreak(days: Record<string, string[]>) {
  let streak = 0;
  const d = new Date();
  // today not done yet doesn't break the streak
  if (!days[todayKey(d)]?.length) d.setDate(d.getDate() - 1);
  while (days[todayKey(d)]?.length) {
    streak++;
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

interface StoreApi {
  state: UserState;
  hydrated: boolean;
  completeOnboarding: (p: { level: Difficulty; dailyGoal: number | null; interests: TopicId[] }) => void;
  updateSettings: (p: Partial<Pick<UserState, "level" | "dailyGoal">>) => void;
  markSeen: (conceptId: string) => void;
  toggleBookmark: (conceptId: string) => void;
  markKnown: (conceptId: string) => void;
  recordAnswer: (conceptId: string, correct: boolean) => void;
  reset: () => void;
}

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<UserState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(load());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) save(state);
  }, [state, hydrated]);

  const completeOnboarding: StoreApi["completeOnboarding"] = useCallback(
    (p) => setState((s) => ({ ...s, ...p, onboarded: true })),
    [],
  );

  const updateSettings: StoreApi["updateSettings"] = useCallback((p) => setState((s) => ({ ...s, ...p })), []);

  const markSeen = useCallback((id: string) => {
    setState((s) => {
      const now = Date.now();
      const key = todayKey();
      const today = s.days[key] ?? [];
      const prev = s.progress[id];
      return {
        ...s,
        progress: {
          ...s.progress,
          [id]: prev
            ? { ...prev, lastSeen: now, timesSeen: prev.timesSeen + 1 }
            : { firstSeen: now, lastSeen: now, timesSeen: 1, box: 1, due: now + REVIEW_INTERVALS[1] * DAY },
        },
        days: today.includes(id) ? s.days : { ...s.days, [key]: [...today, id] },
      };
    });
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      bookmarks: s.bookmarks.includes(id) ? s.bookmarks.filter((b) => b !== id) : [id, ...s.bookmarks],
    }));
  }, []);

  const markKnown = useCallback((id: string) => {
    setState((s) => {
      const now = Date.now();
      const prev = s.progress[id];
      return {
        ...s,
        known: s.known.includes(id) ? s.known : [...s.known, id],
        // known concepts come back rarely (as a review in ~30 days)
        progress: {
          ...s.progress,
          [id]: {
            firstSeen: prev?.firstSeen ?? now,
            lastSeen: now,
            timesSeen: prev?.timesSeen ?? 1,
            box: REVIEW_INTERVALS.length - 1,
            due: now + REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1] * DAY,
            lastCorrect: prev?.lastCorrect,
          },
        },
      };
    });
  }, []);

  const recordAnswer = useCallback((id: string, correct: boolean) => {
    setState((s) => {
      const now = Date.now();
      const prev = s.progress[id] ?? { firstSeen: now, lastSeen: now, timesSeen: 1, box: 0 };
      const box = correct ? Math.min(prev.box + 1, REVIEW_INTERVALS.length - 1) : 0;
      return {
        ...s,
        // struggled with it → it's no longer "known"
        known: correct ? s.known : s.known.filter((k) => k !== id),
        progress: { ...s.progress, [id]: { ...prev, box, lastCorrect: correct, due: now + REVIEW_INTERVALS[box] * DAY } },
      };
    });
  }, []);

  const reset = useCallback(() => setState({ ...DEFAULT_STATE }), []);

  const api = useMemo<StoreApi>(
    () => ({ state, hydrated, completeOnboarding, updateSettings, markSeen, toggleBookmark, markKnown, recordAnswer, reset }),
    [state, hydrated, completeOnboarding, updateSettings, markSeen, toggleBookmark, markKnown, recordAnswer, reset],
  );

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Difficulty, TopicId, TrackId } from "@/content/types";
import { mergeStates } from "./merge";
import { forgetOpenedPaths } from "./openedPaths";
import { DEFAULT_STATE, type ConceptProgress, type UserState } from "./state";
import { resumeTracking, track } from "./track";

export { DEFAULT_STATE, type ConceptProgress, type UserState };

/**
 * User learning state. Always kept in localStorage so the app works without an account
 * (PRD §18). When signed in, <SyncManager> merges it with the server copy.
 */

const STORAGE_KEY = "learnagram:v1";
const DAY = 24 * 60 * 60 * 1000;
/** Leitner-style review intervals in days, indexed by box */
const REVIEW_INTERVALS = [1, 3, 7, 14, 30];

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
  completeOnboarding: (p: { track: TrackId; level: Difficulty; dailyGoal: number | null; interests: TopicId[] }) => void;
  updateSettings: (p: Partial<Pick<UserState, "track" | "level" | "dailyGoal">>) => void;
  markSeen: (conceptId: string) => void;
  toggleBookmark: (conceptId: string) => void;
  markKnown: (conceptId: string) => void;
  recordAnswer: (conceptId: string, correct: boolean) => void;
  /** merge a copy from elsewhere (the server) into local state */
  mergeRemote: (remote: UserState) => void;
  /** "Reset progress": wipes progress here and, via sync, in the account and on other devices */
  reset: () => void;
  /** clear only this device (e.g. on sign-out); the account keeps its data */
  clearLocal: () => void;
}

const StoreContext = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<UserState>(DEFAULT_STATE);
  const [hydrated, setHydrated] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    setState(load());
    setHydrated(true);
    resumeTracking();
  }, []);

  useEffect(() => {
    if (hydrated) save(state);
  }, [state, hydrated]);

  const completeOnboarding: StoreApi["completeOnboarding"] = useCallback((p) => {
    setState((s) => ({ ...s, ...p, onboarded: true, settingsChangedAt: Date.now() }));
    track("onboarding_complete", { props: { track: p.track, level: p.level, dailyGoal: p.dailyGoal, interests: p.interests } });
  }, []);

  const updateSettings: StoreApi["updateSettings"] = useCallback(
    (p) => setState((s) => ({ ...s, ...p, settingsChangedAt: Date.now() })),
    [],
  );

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
            ? { ...prev, lastSeen: now, timesSeen: prev.timesSeen + 1, updatedAt: now }
            : { firstSeen: now, lastSeen: now, timesSeen: 1, box: 1, due: now + REVIEW_INTERVALS[1] * DAY, updatedAt: now },
        },
        days: today.includes(id) ? s.days : { ...s.days, [key]: [...today, id] },
      };
    });
    track("concept_view", { conceptId: id });
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    track(stateRef.current.bookmarks.includes(id) ? "unbookmark" : "bookmark", { conceptId: id });
    setState((s) => {
      const on = s.bookmarks.includes(id);
      return {
        ...s,
        bookmarks: on ? s.bookmarks.filter((b) => b !== id) : [id, ...s.bookmarks],
        flagChangedAt: { ...s.flagChangedAt, [`b:${id}`]: Date.now() },
      };
    });
  }, []);

  const markKnown = useCallback((id: string) => {
    setState((s) => {
      const now = Date.now();
      const prev = s.progress[id];
      return {
        ...s,
        known: s.known.includes(id) ? s.known : [...s.known, id],
        flagChangedAt: { ...s.flagChangedAt, [`k:${id}`]: now },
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
            updatedAt: now,
          },
        },
      };
    });
    track("mark_known", { conceptId: id });
  }, []);

  const recordAnswer = useCallback((id: string, correct: boolean) => {
    setState((s) => {
      const now = Date.now();
      const prev = s.progress[id] ?? { firstSeen: now, lastSeen: now, timesSeen: 1, box: 0 };
      const box = correct ? Math.min(prev.box + 1, REVIEW_INTERVALS.length - 1) : 0;
      const unknow = !correct && s.known.includes(id);
      return {
        ...s,
        // struggled with it → it's no longer "known"
        known: unknow ? s.known.filter((k) => k !== id) : s.known,
        flagChangedAt: unknow ? { ...s.flagChangedAt, [`k:${id}`]: now } : s.flagChangedAt,
        progress: {
          ...s.progress,
          [id]: { ...prev, box, lastCorrect: correct, due: now + REVIEW_INTERVALS[box] * DAY, updatedAt: now },
        },
      };
    });
    track("quiz_answer", { conceptId: id, props: { correct } });
  }, []);

  const mergeRemote = useCallback((remote: UserState) => setState((s) => mergeStates(s, remote)), []);

  const reset = useCallback(() => {
    forgetOpenedPaths();
    setState({ ...DEFAULT_STATE, resetAt: Date.now() });
  }, []);
  const clearLocal = useCallback(() => {
    forgetOpenedPaths();
    setState({ ...DEFAULT_STATE });
  }, []);

  const api = useMemo<StoreApi>(
    () => ({ state, hydrated, completeOnboarding, updateSettings, markSeen, toggleBookmark, markKnown, recordAnswer, mergeRemote, reset, clearLocal }),
    [state, hydrated, completeOnboarding, updateSettings, markSeen, toggleBookmark, markKnown, recordAnswer, mergeRemote, reset, clearLocal],
  );

  return <StoreContext.Provider value={api}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore must be used inside <StoreProvider>");
  return ctx;
}

import type { Difficulty, TopicId } from "@/content/types";
import type { ConceptProgress, UserState } from "./state";

/**
 * Strict validation for state sent by clients. Anything unexpected is dropped,
 * and sizes are capped so one request can't write unbounded data.
 */

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOPICS: TopicId[] = ["fundamentals", "backend", "databases", "system-design", "infrastructure", "practices"];
const MAX_CONCEPTS = 5000;
const MAX_DAYS = 3660;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e14 ? v : undefined);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && ID.test(x)))].slice(0, MAX_CONCEPTS) : []);

export function sanitizeState(input: unknown): UserState | null {
  if (!isObj(input)) return null;

  const level = [1, 2, 3].includes(input.level as number) ? (input.level as Difficulty) : 1;
  const dg = input.dailyGoal;
  const dailyGoal = dg === null ? null : typeof dg === "number" && Number.isInteger(dg) && dg > 0 && dg <= 500 ? dg : 10;
  const interests = Array.isArray(input.interests) ? input.interests.filter((t): t is TopicId => TOPICS.includes(t as TopicId)) : [];

  const progress: Record<string, ConceptProgress> = {};
  if (isObj(input.progress)) {
    for (const [id, p] of Object.entries(input.progress).slice(0, MAX_CONCEPTS)) {
      if (!ID.test(id) || !isObj(p)) continue;
      const firstSeen = num(p.firstSeen);
      const lastSeen = num(p.lastSeen);
      if (firstSeen === undefined || lastSeen === undefined) continue;
      progress[id] = {
        firstSeen,
        lastSeen,
        timesSeen: Math.min(Math.floor(num(p.timesSeen) ?? 1), 1_000_000),
        box: Math.min(Math.floor(num(p.box) ?? 0), 10),
        due: num(p.due),
        lastCorrect: typeof p.lastCorrect === "boolean" ? p.lastCorrect : undefined,
        updatedAt: num(p.updatedAt),
      };
    }
  }

  const flagChangedAt: Record<string, number> = {};
  if (isObj(input.flagChangedAt)) {
    for (const [k, t] of Object.entries(input.flagChangedAt).slice(0, MAX_CONCEPTS * 2)) {
      const [prefix, id] = [k.slice(0, 2), k.slice(2)];
      const v = num(t);
      if ((prefix === "b:" || prefix === "k:") && ID.test(id) && v !== undefined) flagChangedAt[k] = v;
    }
  }

  const days: Record<string, string[]> = {};
  if (isObj(input.days)) {
    for (const [d, list] of Object.entries(input.days).slice(-MAX_DAYS)) {
      if (DATE.test(d)) days[d] = ids(list).slice(0, 1000);
    }
  }

  return {
    onboarded: input.onboarded === true,
    level,
    dailyGoal,
    interests,
    settingsChangedAt: num(input.settingsChangedAt) ?? 0,
    bookmarks: ids(input.bookmarks),
    known: ids(input.known),
    flagChangedAt,
    progress,
    days,
    resetAt: num(input.resetAt) ?? 0,
  };
}

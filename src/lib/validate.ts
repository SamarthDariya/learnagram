import { TOPICS as ALL_TOPICS, TRACKS } from "@/content/topics";
import type { Difficulty, TopicId, TrackId } from "@/content/types";
import type { ConceptProgress, UserState } from "./state";

/**
 * Strict validation for state sent by clients. Anything unexpected is dropped,
 * and sizes are capped so one request can't write unbounded data.
 */

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOPICS: TopicId[] = ALL_TOPICS.map((t) => t.id);
const TRACK_IDS: TrackId[] = TRACKS.map((t) => t.id);
const MAX_CONCEPTS = 5000;
const MAX_DAYS = 3660;
/** device clocks may run a little fast; anything further ahead is treated as "now" */
export const MAX_CLOCK_SKEW_MS = 60 * 60 * 1000;
/** reviews are scheduled at most ~30 days out; allow generous headroom */
const MAX_DUE_AHEAD_MS = 365 * 24 * 60 * 60 * 1000;

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e14 ? v : undefined);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ids = (v: unknown) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && ID.test(x)))].slice(0, MAX_CONCEPTS) : []);

/**
 * @param now server time. Timestamps from the device are capped at now + MAX_CLOCK_SKEW_MS,
 * so a device with a clock set ahead can't win every merge or block changes until that date.
 */
export function sanitizeState(input: unknown, now: number): UserState | null {
  if (!isObj(input)) return null;
  const ts = (v: unknown) => {
    const n = num(v);
    return n === undefined ? undefined : n > now + MAX_CLOCK_SKEW_MS ? now : n;
  };

  // older app versions don't send a track: they only had software engineering
  const track = TRACK_IDS.includes(input.track as TrackId) ? (input.track as TrackId) : "se";
  const level = [1, 2, 3].includes(input.level as number) ? (input.level as Difficulty) : 1;
  const dg = input.dailyGoal;
  const dailyGoal = dg === null ? null : typeof dg === "number" && Number.isInteger(dg) && dg > 0 && dg <= 500 ? dg : 10;
  const interests = Array.isArray(input.interests) ? input.interests.filter((t): t is TopicId => TOPICS.includes(t as TopicId)) : [];

  const progress: Record<string, ConceptProgress> = {};
  if (isObj(input.progress)) {
    for (const [id, p] of Object.entries(input.progress).slice(0, MAX_CONCEPTS)) {
      if (!ID.test(id) || !isObj(p)) continue;
      const firstSeen = ts(p.firstSeen);
      const lastSeen = ts(p.lastSeen);
      if (firstSeen === undefined || lastSeen === undefined) continue;
      progress[id] = {
        firstSeen,
        lastSeen,
        timesSeen: Math.min(Math.floor(num(p.timesSeen) ?? 1), 1_000_000),
        box: Math.min(Math.floor(num(p.box) ?? 0), 10),
        due: (() => {
          const d = num(p.due);
          return d === undefined ? undefined : Math.min(d, now + MAX_DUE_AHEAD_MS);
        })(),
        lastCorrect: typeof p.lastCorrect === "boolean" ? p.lastCorrect : undefined,
        updatedAt: ts(p.updatedAt),
      };
    }
  }

  const flagChangedAt: Record<string, number> = {};
  if (isObj(input.flagChangedAt)) {
    for (const [k, t] of Object.entries(input.flagChangedAt).slice(0, MAX_CONCEPTS * 2)) {
      const [prefix, id] = [k.slice(0, 2), k.slice(2)];
      const v = ts(t);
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
    track,
    level,
    dailyGoal,
    interests,
    settingsChangedAt: ts(input.settingsChangedAt) ?? 0,
    bookmarks: ids(input.bookmarks),
    known: ids(input.known),
    flagChangedAt,
    progress,
    days,
    resetAt: ts(input.resetAt) ?? 0,
  };
}

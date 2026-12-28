import "server-only";
import { TOPICS, TRACKS } from "@/content/topics";
import type { Difficulty, TopicId, TrackId } from "@/content/types";
import { MAX_MISSED, type FeedInput, type FeedMode } from "@/lib/feed";

/** Checks what the phone sends to /api/content/*. Unknown values are rejected or dropped. */

const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** same cap as synced progress (src/lib/validate.ts) */
const MAX_IDS = 5000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
export const isId = (v: unknown): v is string => typeof v === "string" && ID.test(v);
export const idList = (v: unknown, max = MAX_IDS): string[] => (Array.isArray(v) ? [...new Set(v.filter(isId))].slice(0, max) : []);

export const parseTrack = (v: unknown): TrackId | null => (TRACKS.some((t) => t.id === v) ? (v as TrackId) : null);
const parseTopic = (v: unknown): TopicId | null => (TOPICS.some((t) => t.id === v) ? (v as TopicId) : null);
const int = (v: unknown, max: number) => (typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

export function parseMode(v: unknown): FeedMode | null {
  if (!isObj(v)) return null;
  switch (v.kind) {
    case "discover":
      return { kind: "discover" };
    case "review":
      return { kind: "review" };
    case "format":
      // any well-formed template id; an unknown one just gives an empty feed
      return isId(v.format) ? { kind: "format", format: v.format } : null;
    case "topic": {
      const topic = parseTopic(v.topic);
      return topic ? { kind: "topic", topic } : null;
    }
    case "path":
      // any well-formed path id (paths are also made by import); an unknown one gives an empty feed
      return isId(v.pathId) ? { kind: "path", pathId: v.pathId } : null;
    case "single":
      return isId(v.postId) ? { kind: "single", postId: v.postId } : null;
    default:
      return null;
  }
}

export function parseInput(v: unknown): FeedInput | null {
  if (!isObj(v)) return null;
  const track = parseTrack(v.track);
  const level = v.level === 1 || v.level === 2 || v.level === 3 ? (v.level as Difficulty) : null;
  if (!track || !level) return null;
  return {
    track,
    level,
    interests: Array.isArray(v.interests) ? [...new Set(v.interests.map(parseTopic).filter((t): t is TopicId => !!t))] : [],
    seen: idList(v.seen),
    known: idList(v.known),
    due: idList(v.due),
    missed: idList(v.missed, MAX_MISSED),
  };
}

export interface FeedRequest {
  mode: FeedMode;
  input: FeedInput;
  seed: number;
  offset: number;
}

export function parseFeedRequest(v: unknown): FeedRequest | null {
  if (!isObj(v)) return null;
  const mode = parseMode(v.mode);
  const input = parseInput(v.input);
  const seed = int(v.seed, 2 ** 31 - 1);
  const offset = int(v.offset, 100_000);
  if (!mode || !input || seed === null || offset === null) return null;
  return { mode, input, seed, offset };
}

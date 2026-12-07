import { DEFAULT_STATE, type ConceptProgress, type UserState } from "./state";

/**
 * Merge two copies of a user's learning state (e.g. this device + the server).
 * Pure and deterministic, used on both client and server.
 *
 *  - settings: the side with the newer settingsChangedAt wins
 *  - per-concept progress: newer updatedAt wins for box/due/lastSeen/lastCorrect;
 *    firstSeen = earliest, timesSeen = max
 *  - bookmarks / known: per-item last-write-wins via flagChangedAt, so removals sync too
 *  - learning days: union
 *
 *  - reset: the newest resetAt wins, and anything older than it is dropped from the other copy,
 *    so a device that still has old data can't bring back progress the user reset
 *
 * Properties: merge(a, a) == a, and merging the result again changes nothing.
 */
export function mergeStates(x: UserState, y: UserState): UserState {
  const resetAt = Math.max(x.resetAt ?? 0, y.resetAt ?? 0);
  const a = (x.resetAt ?? 0) < resetAt ? dropBefore(x, resetAt) : x;
  const b = (y.resetAt ?? 0) < resetAt ? dropBefore(y, resetAt) : y;
  const settingsFrom = (b.settingsChangedAt ?? 0) > (a.settingsChangedAt ?? 0) ? b : a;

  // progress
  const progress: Record<string, ConceptProgress> = {};
  for (const id of new Set([...Object.keys(a.progress), ...Object.keys(b.progress)])) {
    const pa = a.progress[id];
    const pb = b.progress[id];
    if (!pa || !pb) {
      progress[id] = (pa ?? pb)!;
      continue;
    }
    const newer = (pb.updatedAt ?? pb.lastSeen) > (pa.updatedAt ?? pa.lastSeen) ? pb : pa;
    progress[id] = {
      ...newer,
      firstSeen: Math.min(pa.firstSeen, pb.firstSeen),
      timesSeen: Math.max(pa.timesSeen, pb.timesSeen),
    };
  }

  // flags (bookmarks, known)
  const flagChangedAt: Record<string, number> = { ...a.flagChangedAt };
  for (const [k, t] of Object.entries(b.flagChangedAt ?? {})) flagChangedAt[k] = Math.max(flagChangedAt[k] ?? 0, t);

  const mergeFlag = (prefix: "b" | "k", la: string[], lb: string[]) => {
    const sa = new Set(la);
    const sb = new Set(lb);
    const out: string[] = [];
    // keep a's order first (most recent bookmarks are at the front), then b's extras
    for (const id of [...la, ...lb.filter((x) => !sa.has(x))]) {
      const ta = a.flagChangedAt?.[`${prefix}:${id}`] ?? 0;
      const tb = b.flagChangedAt?.[`${prefix}:${id}`] ?? 0;
      const present = tb > ta ? sb.has(id) : ta > tb ? sa.has(id) : sa.has(id) || sb.has(id);
      if (present && !out.includes(id)) out.push(id);
    }
    return out;
  };

  // days
  const days: Record<string, string[]> = {};
  for (const d of new Set([...Object.keys(a.days), ...Object.keys(b.days)])) {
    days[d] = [...new Set([...(a.days[d] ?? []), ...(b.days[d] ?? [])])];
  }

  return {
    onboarded: a.onboarded || b.onboarded,
    track: settingsFrom.track ?? DEFAULT_STATE.track,
    level: settingsFrom.level,
    dailyGoal: settingsFrom.dailyGoal,
    interests: settingsFrom.interests,
    settingsChangedAt: Math.max(a.settingsChangedAt ?? 0, b.settingsChangedAt ?? 0),
    bookmarks: mergeFlag("b", a.bookmarks, b.bookmarks),
    known: mergeFlag("k", a.known, b.known),
    flagChangedAt,
    progress,
    days,
    resetAt,
  };
}

/** Keep only what changed after a reset at time `cut`. */
function dropBefore(s: UserState, cut: number): UserState {
  const progress = Object.fromEntries(Object.entries(s.progress).filter(([, p]) => (p.updatedAt ?? p.lastSeen) > cut));
  const flagChangedAt = Object.fromEntries(Object.entries(s.flagChangedAt ?? {}).filter(([, t]) => t > cut));
  const keptFlag = (prefix: string) => (id: string) => (flagChangedAt[`${prefix}:${id}`] ?? 0) > cut;
  const days: Record<string, string[]> = {};
  for (const [d, ids] of Object.entries(s.days)) {
    const kept = ids.filter((id) => progress[id]);
    if (kept.length) days[d] = kept;
  }
  const settingsKept = (s.settingsChangedAt ?? 0) > cut;
  return {
    ...(settingsKept
      ? s
      : { ...s, track: DEFAULT_STATE.track, level: DEFAULT_STATE.level, dailyGoal: DEFAULT_STATE.dailyGoal, interests: DEFAULT_STATE.interests, onboarded: false }),
    settingsChangedAt: settingsKept ? s.settingsChangedAt : 0,
    bookmarks: s.bookmarks.filter(keptFlag("b")),
    known: s.known.filter(keptFlag("k")),
    flagChangedAt,
    progress,
    days,
    resetAt: cut,
  };
}

/** Stable comparison used to avoid pointless sync requests. */
export function sameState(a: UserState, b: UserState) {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function normalize(s: UserState) {
  const sortObj = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).sort(([x], [y]) => x.localeCompare(y)));
  return {
    ...s,
    progress: sortObj(s.progress),
    flagChangedAt: sortObj(s.flagChangedAt ?? {}),
    days: sortObj(Object.fromEntries(Object.entries(s.days).map(([d, ids]) => [d, [...ids].sort()]))),
    bookmarks: [...s.bookmarks].sort(),
    known: [...s.known].sort(),
    interests: [...s.interests].sort(),
  };
}

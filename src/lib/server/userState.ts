import "server-only";
import { eq, sql } from "drizzle-orm";
import type { DB } from "@/db";
import { learningDays, userConcepts, userSettings } from "@/db/schema";
import type { Difficulty, TopicId } from "@/content/types";
import { mergeStates } from "../merge";
import { DEFAULT_STATE, type UserState } from "../state";
import { parseTrack } from "./contentInput";

/** Either the database or an open transaction. */
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
type Executor = DB | Tx;

/**
 * Merge a device's copy into the account in one transaction.
 * The user's settings row is locked (SELECT … FOR UPDATE), so two devices syncing at the
 * same moment are applied one after the other and neither change is lost.
 */
export async function syncUserState(
  db: DB,
  userId: string,
  incoming: UserState,
  /** tests only: runs between reading and writing, to force overlapping syncs */
  testHook?: { afterRead?: () => Promise<void> },
): Promise<UserState> {
  return db.transaction(async (tx) => {
    await tx.insert(userSettings).values({ userId }).onConflictDoNothing();
    await tx.select({ userId: userSettings.userId }).from(userSettings).where(eq(userSettings.userId, userId)).for("update");
    const stored = await loadUserState(tx, userId);
    await testHook?.afterRead?.();
    const merged = mergeStates(stored, incoming);
    await writeUserState(tx, userId, merged);
    return merged;
  });
}

/** Map the relational tables to the client's UserState shape. */
export async function loadUserState(db: Executor, userId: string): Promise<UserState> {
  const [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  const concepts = await db.select().from(userConcepts).where(eq(userConcepts.userId, userId));
  const dayRows = await db.select().from(learningDays).where(eq(learningDays.userId, userId));

  const state: UserState = {
    ...DEFAULT_STATE,
    progress: {},
    days: {},
    flagChangedAt: {},
    bookmarks: [],
    known: [],
  };
  if (settings) {
    state.onboarded = settings.onboarded;
    state.track = parseTrack(settings.track) ?? "se";
    state.level = settings.level as Difficulty;
    state.dailyGoal = settings.dailyGoal;
    state.interests = settings.interests as TopicId[];
    state.settingsChangedAt = settings.changedAt;
    state.resetAt = settings.resetAt;
  }

  // bookmarks: most recently bookmarked first, matching the client
  const sorted = [...concepts].sort((a, b) => b.bookmarkChangedAt - a.bookmarkChangedAt);
  for (const c of sorted) {
    if (c.firstSeen !== null && c.lastSeen !== null) {
      state.progress[c.conceptId] = {
        firstSeen: c.firstSeen,
        lastSeen: c.lastSeen,
        timesSeen: c.timesSeen,
        box: c.box,
        due: c.due ?? undefined,
        lastCorrect: c.lastCorrect ?? undefined,
        updatedAt: c.updatedAt ?? c.lastSeen,
      };
    }
    if (c.bookmarked) state.bookmarks.push(c.conceptId);
    if (c.known) state.known.push(c.conceptId);
    if (c.bookmarkChangedAt) state.flagChangedAt[`b:${c.conceptId}`] = c.bookmarkChangedAt;
    if (c.knownChangedAt) state.flagChangedAt[`k:${c.conceptId}`] = c.knownChangedAt;
  }
  for (const d of dayRows) (state.days[d.day] ??= []).push(d.conceptId);
  return state;
}

/** Write a (merged) UserState back to the tables in one transaction. */
export async function saveUserState(db: DB, userId: string, s: UserState) {
  await db.transaction((tx) => writeUserState(tx, userId, s));
}

async function writeUserState(tx: Executor, userId: string, s: UserState) {
  {
    // A newer reset means the stored rows are stale: clear them before writing the merged state.
    const [current] = await tx.select({ resetAt: userSettings.resetAt }).from(userSettings).where(eq(userSettings.userId, userId));
    if (s.resetAt > (current?.resetAt ?? 0)) {
      await tx.delete(userConcepts).where(eq(userConcepts.userId, userId));
      await tx.delete(learningDays).where(eq(learningDays.userId, userId));
    }

    await tx
      .insert(userSettings)
      .values({
        userId,
        onboarded: s.onboarded,
        track: s.track,
        level: s.level,
        dailyGoal: s.dailyGoal,
        interests: s.interests,
        changedAt: s.settingsChangedAt,
        resetAt: s.resetAt,
      })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: {
          onboarded: s.onboarded,
          track: s.track,
          level: s.level,
          dailyGoal: s.dailyGoal,
          interests: s.interests,
          changedAt: s.settingsChangedAt,
          resetAt: s.resetAt,
        },
      });

    const ids = new Set<string>([
      ...Object.keys(s.progress),
      ...s.bookmarks,
      ...s.known,
      ...Object.keys(s.flagChangedAt).map((k) => k.slice(2)),
    ]);
    const bookmarked = new Set(s.bookmarks);
    const known = new Set(s.known);
    const rows = [...ids].map((conceptId) => {
      const p = s.progress[conceptId];
      return {
        userId,
        conceptId,
        firstSeen: p?.firstSeen ?? null,
        lastSeen: p?.lastSeen ?? null,
        updatedAt: p?.updatedAt ?? null,
        timesSeen: p?.timesSeen ?? 0,
        box: p?.box ?? 0,
        due: p?.due ?? null,
        lastCorrect: p?.lastCorrect ?? null,
        bookmarked: bookmarked.has(conceptId),
        bookmarkChangedAt: s.flagChangedAt[`b:${conceptId}`] ?? 0,
        known: known.has(conceptId),
        knownChangedAt: s.flagChangedAt[`k:${conceptId}`] ?? 0,
      };
    });
    for (let i = 0; i < rows.length; i += 500) {
      await tx
        .insert(userConcepts)
        .values(rows.slice(i, i + 500))
        .onConflictDoUpdate({
          target: [userConcepts.userId, userConcepts.conceptId],
          set: {
            firstSeen: sql`excluded.first_seen`,
            lastSeen: sql`excluded.last_seen`,
            updatedAt: sql`excluded.updated_at`,
            timesSeen: sql`excluded.times_seen`,
            box: sql`excluded.box`,
            due: sql`excluded.due`,
            lastCorrect: sql`excluded.last_correct`,
            bookmarked: sql`excluded.bookmarked`,
            bookmarkChangedAt: sql`excluded.bookmark_changed_at`,
            known: sql`excluded.known`,
            knownChangedAt: sql`excluded.known_changed_at`,
          },
        });
    }

    const dayRows = Object.entries(s.days).flatMap(([day, list]) => list.map((conceptId) => ({ userId, day, conceptId })));
    for (let i = 0; i < dayRows.length; i += 1000) {
      await tx.insert(learningDays).values(dayRows.slice(i, i + 1000)).onConflictDoNothing();
    }
  }
}

/** Hard reset from the server side: same effect as a "Reset progress" from a device. */
export async function deleteUserState(db: DB, userId: string) {
  await syncUserState(db, userId, { ...DEFAULT_STATE, resetAt: Date.now() });
}

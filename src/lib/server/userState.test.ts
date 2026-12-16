import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { mergeStates, sameState } from "../merge";
import { DEFAULT_STATE, type UserState } from "../state";
import { deleteUserState, loadUserState, saveUserState, syncUserState } from "./userState";

// Integration test: needs a migrated Postgres in DATABASE_URL (CI provides one). Skipped otherwise.
const run = process.env.DATABASE_URL ? describe : describe.skip;

run("user state persistence", () => {
  const userId = randomUUID();

  beforeAll(async () => {
    await getDb().insert(users).values({ id: userId, email: `${userId}@test.local` });
  });
  afterAll(async () => {
    await getDb().delete(users).where(eq(users.id, userId));
  });

  const sample: UserState = {
    ...DEFAULT_STATE,
    onboarded: true,
    track: "jee",
    level: 2,
    dailyGoal: null,
    interests: ["backend", "databases"],
    settingsChangedAt: 1000,
    bookmarks: ["acid", "caching"],
    known: ["rest"],
    flagChangedAt: { "b:acid": 30, "b:caching": 20, "k:rest": 10, "b:old": 5 },
    progress: {
      acid: { firstSeen: 1, lastSeen: 2, timesSeen: 2, box: 1, due: 500, lastCorrect: true, updatedAt: 3 },
      rest: { firstSeen: 4, lastSeen: 5, timesSeen: 1, box: 4, due: 900, updatedAt: 5 },
    },
    days: { "2026-12-01": ["acid", "rest"], "2026-12-02": ["acid"] },
  };

  it("round-trips the full state", async () => {
    const db = getDb();
    await saveUserState(db, userId, sample);
    const loaded = await loadUserState(db, userId);
    expect(sameState(loaded, sample)).toBe(true);
    expect(loaded.bookmarks).toEqual(["acid", "caching"]); // newest bookmark first
    expect(loaded.track).toBe("jee");
  });

  it("merging a second device keeps both devices' progress", async () => {
    const db = getDb();
    const phone: UserState = {
      ...DEFAULT_STATE,
      bookmarks: [],
      flagChangedAt: { "b:caching": 40 }, // un-bookmarked on the phone later
      progress: { "big-o": { firstSeen: 7, lastSeen: 7, timesSeen: 1, box: 1, updatedAt: 7 } },
      days: { "2026-12-03": ["big-o"] },
    };
    const merged = mergeStates(await loadUserState(db, userId), phone);
    await saveUserState(db, userId, merged);
    const loaded = await loadUserState(db, userId);
    expect(loaded.bookmarks).toEqual(["acid"]);
    expect(Object.keys(loaded.progress).sort()).toEqual(["acid", "big-o", "rest"]);
    expect(Object.keys(loaded.days).sort()).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(loaded.level).toBe(2);
  });

  it("a reset clears the stored rows, and old data from another device can't come back", async () => {
    const db = getDb();
    const before = await loadUserState(db, userId);
    await saveUserState(db, userId, mergeStates(before, { ...DEFAULT_STATE, resetAt: Date.now() }));
    let loaded = await loadUserState(db, userId);
    expect(loaded.bookmarks).toEqual([]);
    expect(loaded.progress).toEqual({});
    expect(loaded.onboarded).toBe(false);

    // a stale device syncs its old copy afterwards
    await saveUserState(db, userId, mergeStates(loaded, before));
    loaded = await loadUserState(db, userId);
    expect(loaded.progress).toEqual({});
    expect(loaded.days).toEqual({});
  });

  it("two devices syncing at the same moment never lose a change", async () => {
    const db = getDb();
    for (let round = 0; round < 6; round++) {
      const t = Date.now() + round * 1000; // newer than any earlier reset in this file
      // server: bookmarked at t
      await syncUserState(db, userId, { ...DEFAULT_STATE, bookmarks: ["rest"], flagChangedAt: { "b:rest": t } });
      // phone A removes it (newer); phone B sends an older copy that still has it — at the same time
      const phoneA: UserState = { ...DEFAULT_STATE, bookmarks: [], flagChangedAt: { "b:rest": t + 500 } };
      const phoneB: UserState = { ...DEFAULT_STATE, bookmarks: ["rest"], flagChangedAt: { "b:rest": t } };
      // pause each sync after it has read, so they overlap unless the row lock serializes them
      const pause = { afterRead: () => new Promise<void>((r) => setTimeout(r, 50)) };
      const [mergedA, mergedB] = await Promise.all([syncUserState(db, userId, phoneA, pause), syncUserState(db, userId, phoneB, pause)]);
      const stored = await loadUserState(db, userId);
      expect(stored.bookmarks).toEqual([]);
      // whichever ran second saw the other's change
      expect(mergedA.bookmarks.length === 0 || mergedB.bookmarks.length === 0).toBe(true);
    }
  });

  it("hard delete from the server behaves like a reset", async () => {
    const db = getDb();
    const now = Date.now();
    await syncUserState(db, userId, {
      ...DEFAULT_STATE,
      bookmarks: ["acid"],
      flagChangedAt: { "b:acid": now },
      progress: { acid: { firstSeen: now, lastSeen: now, timesSeen: 1, box: 1, updatedAt: now } },
    });
    expect(Object.keys((await loadUserState(db, userId)).progress)).toEqual(["acid"]); // something to delete
    await deleteUserState(db, userId);
    const loaded = await loadUserState(db, userId);
    expect(loaded.progress).toEqual({});
    expect(loaded.bookmarks).toEqual([]);
    expect(loaded.resetAt).toBeGreaterThan(0);
  });

  it("keeps every track, including finance and ai", async () => {
    const db = getDb();
    for (const track of ["finance", "ai"] as const) {
      const before = await loadUserState(db, userId);
      await saveUserState(db, userId, { ...before, track, settingsChangedAt: before.settingsChangedAt + 1 });
      expect((await loadUserState(db, userId)).track).toBe(track);
    }
  });
});

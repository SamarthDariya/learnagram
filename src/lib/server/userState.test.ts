import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import { mergeStates, sameState } from "../merge";
import { DEFAULT_STATE, type UserState } from "../state";
import { deleteUserState, loadUserState, saveUserState } from "./userState";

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

  it("hard delete from the server behaves like a reset", async () => {
    const db = getDb();
    await saveUserState(db, userId, mergeStates(await loadUserState(db, userId), sample));
    await deleteUserState(db, userId);
    const loaded = await loadUserState(db, userId);
    expect(loaded.progress).toEqual({});
    expect(loaded.resetAt).toBeGreaterThan(0);
  });
});

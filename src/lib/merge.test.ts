import { describe, expect, it } from "vitest";
import { mergeStates, sameState } from "./merge";
import { DEFAULT_STATE, type UserState } from "./state";
import { sanitizeState } from "./validate";

const base = (over: Partial<UserState> = {}): UserState => ({ ...DEFAULT_STATE, progress: {}, days: {}, flagChangedAt: {}, ...over });

describe("mergeStates", () => {
  it("is idempotent and stable", () => {
    const a = base({
      bookmarks: ["caching"],
      flagChangedAt: { "b:caching": 5 },
      progress: { caching: { firstSeen: 1, lastSeen: 2, timesSeen: 1, box: 1, updatedAt: 2 } },
      days: { "2026-12-01": ["caching"] },
    });
    expect(sameState(mergeStates(a, a), a)).toBe(true);
    const m = mergeStates(a, base());
    expect(sameState(mergeStates(m, a), m)).toBe(true);
  });

  it("brings anonymous device progress into an empty account", () => {
    const device = base({
      onboarded: true,
      level: 2,
      settingsChangedAt: 10,
      bookmarks: ["acid"],
      flagChangedAt: { "b:acid": 3 },
      progress: { acid: { firstSeen: 1, lastSeen: 1, timesSeen: 1, box: 1, updatedAt: 1 } },
      days: { "2026-12-02": ["acid"] },
    });
    const merged = mergeStates(base(), device);
    expect(merged.onboarded).toBe(true);
    expect(merged.level).toBe(2);
    expect(merged.bookmarks).toEqual(["acid"]);
    expect(merged.progress.acid.timesSeen).toBe(1);
    expect(merged.days["2026-12-02"]).toEqual(["acid"]);
  });

  it("takes the track from the newer settings and resets it with the other settings", () => {
    const phone = base({ track: "jee", settingsChangedAt: 20 });
    const laptop = base({ track: "se", settingsChangedAt: 10 });
    expect(mergeStates(phone, laptop).track).toBe("jee");
    expect(mergeStates(laptop, phone).track).toBe("jee");
    // a reset after the switch brings back the default (the user picks again at onboarding)
    expect(mergeStates(phone, base({ resetAt: 30 })).track).toBe("se");
  });

  it("syncs a bookmark removal when it is newer than the add", () => {
    const phone = base({ bookmarks: [], flagChangedAt: { "b:rest": 200 } }); // removed at t=200
    const server = base({ bookmarks: ["rest"], flagChangedAt: { "b:rest": 100 } }); // added at t=100
    expect(mergeStates(server, phone).bookmarks).toEqual([]);
    expect(mergeStates(phone, server).bookmarks).toEqual([]);
  });

  it("keeps a bookmark added after an older removal", () => {
    const a = base({ bookmarks: [], flagChangedAt: { "b:rest": 100 } });
    const b = base({ bookmarks: ["rest"], flagChangedAt: { "b:rest": 300 } });
    expect(mergeStates(a, b).bookmarks).toEqual(["rest"]);
  });

  it("takes review state from the most recently updated copy, keeps earliest firstSeen and max timesSeen", () => {
    const a = base({ progress: { cap: { firstSeen: 5, lastSeen: 50, timesSeen: 4, box: 3, due: 999, lastCorrect: true, updatedAt: 50 } } });
    const b = base({ progress: { cap: { firstSeen: 2, lastSeen: 60, timesSeen: 2, box: 0, due: 70, lastCorrect: false, updatedAt: 60 } } });
    const m = mergeStates(a, b).progress.cap;
    expect(m).toMatchObject({ firstSeen: 2, timesSeen: 4, box: 0, due: 70, lastCorrect: false });
  });

  it("uses the newest settings and unions learning days", () => {
    const a = base({ level: 1, dailyGoal: 5, settingsChangedAt: 10, days: { "2026-12-01": ["a"] } });
    const b = base({ level: 3, dailyGoal: null, settingsChangedAt: 20, days: { "2026-12-01": ["b"], "2026-12-02": ["c"] } });
    const m = mergeStates(a, b);
    expect(m.level).toBe(3);
    expect(m.dailyGoal).toBeNull();
    expect(m.days["2026-12-01"].sort()).toEqual(["a", "b"]);
    expect(m.days["2026-12-02"]).toEqual(["c"]);
  });
});

describe("sanitizeState", () => {
  it("rejects non-objects", () => {
    expect(sanitizeState(null, Date.now())).toBeNull();
    expect(sanitizeState("x", Date.now())).toBeNull();
    expect(sanitizeState([], Date.now())).toBeNull();
  });

  it("drops invalid ids, dates, flags and values", () => {
    expect(sanitizeState({ track: "jee" }, Date.now())!.track).toBe("jee");
    const s = sanitizeState({
      track: "chemistry",
      level: 9,
      dailyGoal: -1,
      interests: ["backend", "nope"],
      bookmarks: ["ok-id", "Bad Id", "<script>", 5],
      flagChangedAt: { "b:ok-id": 1, "x:ok-id": 1, "b:BAD": 1 },
      progress: { "ok-id": { firstSeen: 1, lastSeen: 2, timesSeen: 1, box: 99 }, "bad id": { firstSeen: 1, lastSeen: 1 }, other: { lastSeen: 1 } },
      days: { "2026-12-01": ["ok-id", "BAD"], yesterday: ["ok-id"] },
    }, Date.now())!;
    expect(s.track).toBe("se");
    expect(s.level).toBe(1);
    expect(s.dailyGoal).toBe(10);
    expect(s.interests).toEqual(["backend"]);
    expect(s.bookmarks).toEqual(["ok-id"]);
    expect(s.flagChangedAt).toEqual({ "b:ok-id": 1 });
    expect(Object.keys(s.progress)).toEqual(["ok-id"]);
    expect(s.progress["ok-id"].box).toBe(10);
    expect(s.days).toEqual({ "2026-12-01": ["ok-id"] });
  });
});

describe("device clock running ahead", () => {
  const now = 1_800_000_000_000;
  const year = 365 * 24 * 3600 * 1000;

  it("caps future timestamps at server time", () => {
    const s = sanitizeState(
      {
        resetAt: now + year,
        settingsChangedAt: now + year,
        flagChangedAt: { "b:acid": now + year },
        progress: { acid: { firstSeen: now + year, lastSeen: now + year, updatedAt: now + year, timesSeen: 1, box: 1, due: now + 50 * year } },
      },
      now,
    )!;
    expect(s.resetAt).toBe(now);
    expect(s.settingsChangedAt).toBe(now);
    expect(s.flagChangedAt["b:acid"]).toBe(now);
    expect(s.progress.acid).toMatchObject({ firstSeen: now, lastSeen: now, updatedAt: now });
    expect(s.progress.acid.due).toBe(now + year);
  });

  it("keeps small clock differences as they are", () => {
    const s = sanitizeState({ resetAt: now + 30 * 60 * 1000 }, now)!;
    expect(s.resetAt).toBe(now + 30 * 60 * 1000);
  });

  it("a future reset from a skewed phone doesn't wipe changes made later on other devices", () => {
    const skewedReset = sanitizeState({ resetAt: now + year }, now)!; // clamped to now
    const laptop = base({
      bookmarks: ["rest"],
      flagChangedAt: { "b:rest": now + 60_000 },
      progress: { rest: { firstSeen: now + 60_000, lastSeen: now + 60_000, timesSeen: 1, box: 1, updatedAt: now + 60_000 } },
    });
    const m = mergeStates(skewedReset, laptop);
    expect(m.bookmarks).toEqual(["rest"]);
    expect(Object.keys(m.progress)).toEqual(["rest"]);
  });
});

describe("reset", () => {
  const old = base({
    onboarded: true,
    level: 3,
    settingsChangedAt: 10,
    bookmarks: ["acid"],
    flagChangedAt: { "b:acid": 10 },
    progress: { acid: { firstSeen: 1, lastSeen: 10, timesSeen: 3, box: 2, updatedAt: 10 } },
    days: { "2026-12-01": ["acid"] },
  });

  it("a device with old data can't bring back progress after a reset elsewhere", () => {
    const resetDevice = base({ resetAt: 100 });
    for (const m of [mergeStates(old, resetDevice), mergeStates(resetDevice, old)]) {
      expect(m.resetAt).toBe(100);
      expect(m.bookmarks).toEqual([]);
      expect(m.progress).toEqual({});
      expect(m.days).toEqual({});
      expect(m.onboarded).toBe(false);
      expect(m.level).toBe(1);
    }
  });

  it("keeps what was learned after the reset on either device", () => {
    const resetDevice = base({ resetAt: 100, onboarded: true, level: 2, settingsChangedAt: 120 });
    const other = {
      ...old,
      bookmarks: ["acid", "rest"],
      flagChangedAt: { ...old.flagChangedAt, "b:rest": 150 },
      progress: { ...old.progress, rest: { firstSeen: 150, lastSeen: 150, timesSeen: 1, box: 1, updatedAt: 150 } },
      days: { "2026-12-01": ["acid"], "2026-12-05": ["rest"] },
    };
    const m = mergeStates(resetDevice, other);
    expect(m.bookmarks).toEqual(["rest"]);
    expect(Object.keys(m.progress)).toEqual(["rest"]);
    expect(m.days).toEqual({ "2026-12-05": ["rest"] });
    expect(m.level).toBe(2);
    expect(m.onboarded).toBe(true);
  });

  it("stays idempotent after a reset", () => {
    const m = mergeStates(old, base({ resetAt: 100 }));
    expect(sameState(mergeStates(m, old), m)).toBe(true);
  });
});

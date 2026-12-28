import { describe, expect, it, vi } from "vitest";
import { CONCEPTS, POSTS } from "@/content/catalog";
import { PATHS, trackOfTopic } from "@/content/topics";
import type { SceneId } from "@/content/types";
import { buildFeed, feedInputFrom, MAX_MISSED, type FeedInput } from "@/lib/feed";
import { DEFAULT_STATE } from "@/lib/state";
import { SCENE_GROUP } from "@/visuals/registry";
import { feedPage, getPosts, indexCatalog, overlaySeed, PAGE_SIZE, publishedTracks, search, seedCatalog, suggestPaths, summary } from "./content";
import { parseFeedRequest } from "./contentInput";

const ix = indexCatalog(seedCatalog());
const fresh = (track: FeedInput["track"]): FeedInput => ({ track, level: 2, interests: [], seen: [], known: [], due: [] });

function wholeFeed(input: FeedInput, seed: number) {
  const ids: string[] = [];
  let offset: number | null = 0;
  let total = 0;
  while (offset !== null) {
    const page = feedPage(ix, { kind: "discover" }, input, seed, offset);
    expect(page.items.length).toBeLessThanOrEqual(PAGE_SIZE);
    ids.push(...page.items.map((i) => i.post.id));
    total = page.total;
    offset = page.next;
  }
  return { ids, total };
}

describe("feed pages", () => {
  it("pages through the whole track with no repeats or gaps", () => {
    for (const track of ["se", "jee"] as const) {
      const { ids, total } = wholeFeed(fresh(track), 42);
      const inTrack = CONCEPTS.filter((c) => trackOfTopic(c.topic) === track);
      // one post per concept, and every concept of the track appears
      expect(ids.length).toBe(total);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(getPosts(ix, ids).map((p) => p.conceptId))).toEqual(new Set(inTrack.map((c) => c.id)));
      expect(ids.length).toBe(inTrack.length);
    }
  });

  it("gives the same pages for the same input and seed", () => {
    expect(wholeFeed(fresh("jee"), 7).ids).toEqual(wholeFeed(fresh("jee"), 7).ids);
  });

  it("puts due reviews in and leaves known posts out", () => {
    const quiz = POSTS.filter((p) => p.question && trackOfTopic(CONCEPTS.find((c) => c.id === p.conceptId)!.topic) === "jee");
    const [dueOne, knownOne] = quiz;
    const page = feedPage(ix, { kind: "discover" }, { ...fresh("jee"), seen: [dueOne.conceptId], due: [dueOne.conceptId], known: [knownOne.conceptId] }, 1, 0, 30);
    expect(page.items.find((i) => i.post.id === dueOne.id)?.review).toBe(true);
    expect(page.items.some((i) => i.post.id === knownOne.id)).toBe(false);
  });

  it("serves imported paths next to the code's: only their published posts, in order", () => {
    const [a, b] = POSTS.filter((p) => p.status === "published" && trackOfTopic(CONCEPTS.find((c) => c.id === p.conceptId)!.topic) === "se");
    const imported = { id: "imported-path", creatorId: "learnagram", name: "Imported", topic: "system-design" as const, description: "From a batch", postIds: [b.id, "not-published-yet", a.id] };
    const withPath = indexCatalog(overlaySeed({ ...seedCatalog(), paths: [imported], versions: new Map(), studioEdited: new Set(), studioConcepts: new Set() }, seedCatalog()));
    const page = feedPage(withPath, { kind: "path", pathId: imported.id }, fresh("se"), 1, 0);
    expect(page.items.map((i) => i.post.id)).toEqual([b.id, a.id]);
    const s = summary(withPath, "se", [a.conceptId], []);
    expect(s.paths[imported.id]).toEqual({ total: 2, done: 1 });
    // code paths first, then imported ones; each lists only published posts, for opening offline
    expect(s.pathList.map((p) => p.id)).toEqual([...PATHS.filter((p) => trackOfTopic(p.topic) === "se").map((p) => p.id), imported.id]);
    expect(s.pathList.at(-1)).toEqual({ id: imported.id, name: "Imported", topic: "system-design", description: "From a batch", postIds: [b.id, a.id] });
    // a path with nothing published yet isn't listed
    const empty = indexCatalog(overlaySeed({ ...seedCatalog(), paths: [{ ...imported, postIds: ["not-published-yet"] }], versions: new Map(), studioEdited: new Set(), studioConcepts: new Set() }, seedCatalog()));
    expect(summary(empty, "se", [], []).pathList.some((p) => p.id === imported.id)).toBe(false);
    // a code path wins over an imported path with its id, with a warning
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const code = PATHS[0];
    const shadowed = overlaySeed({ ...seedCatalog(), paths: [{ ...imported, id: code.id }], versions: new Map(), studioEdited: new Set(), studioConcepts: new Set() }, seedCatalog());
    expect(shadowed.paths?.filter((p) => p.id === code.id)).toEqual([code]);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(code.id));
    warn.mockRestore();
    // an unknown path is an empty feed, not an error
    expect(feedPage(ix, { kind: "path", pathId: "no-such-path" }, fresh("se"), 1, 0).items).toEqual([]);
  });

  it("returns a whole path in one page", () => {
    const path = PATHS[0];
    const page = feedPage(ix, { kind: "path", pathId: path.id }, fresh(trackOfTopic(path.topic)), 1, 0);
    expect(page.items.map((i) => i.post.id)).toEqual(path.postIds);
    expect(page.next).toBeNull();
  });
});

describe("review session", () => {
  const withQuiz = (track: FeedInput["track"]) => ix.main.filter((p) => p.question && trackOfTopic(p.topic) === track).map((p) => p.conceptId);

  it("holds only the track's due reviews, in the order sent, and matches the count in Progress", () => {
    const due = [...withQuiz("se").slice(0, 12).reverse(), withQuiz("jee")[0], "no-such-concept"];
    const input = { ...fresh("se"), seen: due, due };
    const first = feedPage(ix, { kind: "review" }, input, 1, 0);
    const second = feedPage(ix, { kind: "review" }, input, 1, first.next!);
    const items = [...first.items, ...second.items];
    expect(items.map((i) => i.post.conceptId)).toEqual(due.slice(0, 12));
    expect(items.every((i) => i.review)).toBe(true);
    expect(second.next).toBeNull();
    expect(first.total).toBe(summary(ix, "se", due, due).due);
  });

  it("is empty when nothing is due", () => {
    expect(feedPage(ix, { kind: "review" }, fresh("se"), 1, 0)).toEqual({ items: [], total: 0, next: null });
  });

  it("sends the most overdue concepts first and leaves out those not due yet", () => {
    const p = (due: number) => ({ firstSeen: 1, lastSeen: 1, timesSeen: 1, box: 1, due });
    const state = { ...DEFAULT_STATE, progress: { b: p(200), later: p(900), a: p(100) } };
    expect(feedInputFrom(state, 500).due).toEqual(["a", "b"]);
  });

  it("is accepted by the feed API", () => {
    const req = parseFeedRequest({ mode: { kind: "review", startedAt: 5 }, input: fresh("se"), seed: 1, offset: 0 });
    expect(req?.mode).toEqual({ kind: "review" });
  });
});

describe("tracks, topics and formats with nothing published", () => {
  const { posts, ...rest } = seedCatalog();
  const trackOf = (conceptId: string) => trackOfTopic(CONCEPTS.find((c) => c.id === conceptId)!.topic);
  /** JEE has concepts, but its posts are all drafts */
  const noJee = indexCatalog({ ...rest, posts: posts.map((p) => (trackOf(p.conceptId) === "jee" ? { ...p, status: "draft" as const } : p)) });

  it("lists only tracks with a published post", () => {
    expect(publishedTracks(ix)).toEqual(expect.arrayContaining(["se", "jee"]));
    expect(publishedTracks(noJee)).toContain("se");
    expect(publishedTracks(noJee)).not.toContain("jee");
  });

  it("marks their empty feeds as unpublished", () => {
    for (const mode of [{ kind: "discover" }, { kind: "topic", topic: "electrostatics" }, { kind: "format", format: "concept" }] as const)
      expect(feedPage(noJee, mode, fresh("jee"), 1, 0), mode.kind).toEqual({ items: [], total: 0, next: null, unpublished: true });
  });

  it("doesn't mark a feed that is empty because the user knows everything in it", () => {
    const known = CONCEPTS.filter((c) => trackOfTopic(c.topic) === "jee").map((c) => c.id);
    expect(feedPage(ix, { kind: "discover" }, { ...fresh("jee"), seen: known, known }, 1, 0)).toEqual({ items: [], total: 0, next: null });
    expect(feedPage(ix, { kind: "discover" }, fresh("jee"), 1, 0)).not.toHaveProperty("unpublished");
  });
});

describe("paths suggested in onboarding", () => {
  const post = (id: string) => ix.byId.get(id)!;
  const inTopic = (topic: string, difficulty: number) => ix.main.filter((p) => p.topic === topic && p.difficulty === difficulty).map((p) => p.id);
  const imported = (id: string, topic: "databases" | "backend", postIds: string[]) => ({ id, creatorId: "learnagram", name: id, topic, description: "", postIds });
  const withPaths = (...paths: ReturnType<typeof imported>[]) => indexCatalog({ ...seedCatalog(), paths });

  it("suggests at most two of the track's paths, with published posts only", () => {
    const track = withPaths(imported("one", "databases", ["db-index", "not-published-yet"]), imported("empty", "backend", ["not-published-yet"]));
    expect(suggestPaths(track, fresh("se"))).toEqual([{ id: "one", name: "one", topic: "databases", description: "", postIds: ["db-index"] }]);
    for (const t of ["se", "jee"] as const) {
      const s = suggestPaths(ix, fresh(t));
      expect(s.length).toBe(2);
      expect(s.every((p) => trackOfTopic(p.topic) === t)).toBe(true);
    }
    expect(suggestPaths(track, fresh("jee"))).toEqual([]);
  });

  it("puts interests first, then the closest level, then the listed order", () => {
    const easy = inTopic("backend", 1).slice(0, 2);
    const hard = ix.main.filter((p) => p.difficulty === 3 && trackOfTopic(p.topic) === "se").slice(0, 2).map((p) => p.id);
    expect([easy.length, hard.length]).toEqual([2, 2]);
    const both = withPaths(imported("hard", "databases", hard), imported("easy", "backend", easy), imported("easy-2", "backend", easy));
    const first = (level: 1 | 3, interests: FeedInput["interests"] = []) => suggestPaths(both, { track: "se", level, interests })[0].id;
    expect(first(1)).toBe("easy");
    expect(first(3)).toBe("hard");
    expect(first(1, ["databases"])).toBe("hard");
  });

  it("offers a second topic when it can, but stays with the user's interests", () => {
    const id = [post("db-index").id];
    const three = withPaths(imported("db", "databases", id), imported("db-2", "databases", id), imported("be", "backend", id));
    const ids = (interests: FeedInput["interests"]) => suggestPaths(three, { track: "se", level: 1, interests }).map((p) => p.id);
    expect(ids([])).toEqual(["db", "be"]);
    expect(ids(["databases"])).toEqual(["db", "db-2"]);
    expect(ids(["databases", "backend"])).toEqual(["db", "be"]);
  });
});

describe("missed quick checks in For you", () => {
  const se = ix.main.filter((p) => trackOfTopic(p.topic) === "se");
  const linksOf = (p: (typeof se)[number]) => [...(p.prerequisites ?? []), ...(p.related ?? [])];
  /** the concept a post id belongs to */
  const conceptOf = (id: string) => ix.byId.get(id)!.conceptId;
  const jee = ix.main.filter((p) => trackOfTopic(p.topic) === "jee");
  /** the software posts in the content files have no prerequisites, so this one is from JEE */
  const withPrereq = jee.find((p) => p.prerequisites?.length)!;
  const input = (missed: string[], seen = missed): FeedInput => ({ ...fresh(trackOfTopic(ix.mainByConcept.get(missed[0])!.topic)), seen, missed });

  it("starts with an unseen prerequisite of the missed concept", () => {
    for (const seed of [1, 2, 3]) expect(wholeFeed(input([withPrereq.conceptId]), seed).ids[0]).toBe(withPrereq.prerequisites![0]);
  });

  it("doesn't bring forward what the user has already seen or knows", () => {
    const pre = withPrereq.prerequisites![0];
    const seen = input([withPrereq.conceptId], [withPrereq.conceptId, conceptOf(pre)]);
    // seen posts stay at the very end: these are the only two
    expect(wholeFeed(seen, 1).ids.slice(-2)).toContain(pre);
    const known = { ...input([withPrereq.conceptId]), known: [conceptOf(pre)] };
    expect(wholeFeed(known, 1).ids).not.toContain(pre);
  });

  it("never lets misses take over: at most two posts each, alternating with the usual ones", () => {
    const ordinary = (missed: string[]) => wholeFeed({ ...input(missed), missed: [] }, 5).ids;
    const one = se.find((p) => linksOf(p).length > 2)!;
    const moved = (missed: string[]) => {
      const before = ordinary(missed);
      const after = wholeFeed(input(missed), 5).ids;
      // posts that jumped ahead of the one that used to be first
      return after.slice(0, after.indexOf(before.find((id) => !missed.flatMap((m) => linksOf(ix.mainByConcept.get(m)!)).includes(id))!)).length;
    };
    expect(moved([one.conceptId])).toBeLessThanOrEqual(2);
    const many = se.filter((p) => linksOf(p).length).slice(0, 12).map((p) => p.conceptId);
    const links = new Set(many.flatMap((m) => linksOf(ix.mainByConcept.get(m)!)));
    const top = wholeFeed(input(many), 5).ids.slice(0, 12);
    expect(top.some((id) => !links.has(id))).toBe(true);
  });

  it("only reorders: every post once, the same order each time, and pages line up", () => {
    const missed = se.filter((p) => linksOf(p).length).slice(0, 5).map((p) => p.conceptId);
    const { ids, total } = wholeFeed(input(missed), 9);
    expect(ids).toHaveLength(total);
    expect([...ids].sort()).toEqual([...wholeFeed({ ...input(missed), missed: [] }, 9).ids].sort());
    expect(wholeFeed(input(missed), 9).ids).toEqual(ids);
    // offline, the phone runs the same function over the posts it has saved
    expect(buildFeed({ kind: "discover" }, input(missed), 9, ix.main).map((i) => i.post.id)).toEqual(ids);
  });

  it("works offline when the linked posts aren't saved on the phone", () => {
    const saved = jee.filter((p) => !linksOf(withPrereq).includes(p.id));
    const items = buildFeed({ kind: "discover" }, input([withPrereq.conceptId]), 1, saved);
    expect(items).toHaveLength(saved.length);
  });

  it("leaves topic feeds alone", () => {
    const mode = { kind: "topic", topic: withPrereq.topic } as const;
    const ids = (i: FeedInput) => feedPage(ix, mode, i, 4, 0, 30).items.map((x) => x.post.id);
    expect(ids(input([withPrereq.conceptId]))).toEqual(ids({ ...input([withPrereq.conceptId]), missed: [] }));
  });

  it("isn't crowded out by many newer misses in another track", () => {
    const others = se.slice(0, 25).map((p) => p.conceptId);
    expect(others.length).toBeGreaterThan(20);
    const mixed = { ...input([withPrereq.conceptId]), missed: [...others, withPrereq.conceptId] };
    expect(wholeFeed(mixed, 1).ids[0]).toBe(withPrereq.prerequisites![0]);
  });

  it("sends concepts last answered wrong, most recent first, without those marked known", () => {
    const p = (due: number, lastCorrect?: boolean) => ({ firstSeen: 1, lastSeen: 1, timesSeen: 1, box: 0, due, lastCorrect });
    const state = { ...DEFAULT_STATE, known: ["known"], progress: { old: p(10, false), right: p(40, true), unanswered: p(50), recent: p(30, false), known: p(60, false) } };
    expect(feedInputFrom(state).missed).toEqual(["recent", "old"]);
    const many = Object.fromEntries(Array.from({ length: MAX_MISSED + 5 }, (_, i) => [`c${i}`, p(i, false)]));
    expect(feedInputFrom({ ...DEFAULT_STATE, progress: many }).missed).toHaveLength(MAX_MISSED);
  });
});

describe("content lookups", () => {
  it("returns posts by id in order and skips unknown ids", () => {
    const [a, b] = POSTS;
    expect(getPosts(ix, [b.id, "no-such-post", a.id]).map((c) => c.id)).toEqual([b.id, a.id]);
  });

  it("searches only the chosen track", () => {
    expect(search(ix, "jee", "gauss").map((h) => h.id)).toContain("gauss-law");
    expect(search(ix, "se", "gauss")).toEqual([]);
    expect(search(ix, "jee", "   ")).toEqual([]);
  });

  it("joins each post with its concept and creator, and links posts", () => {
    const [v] = getPosts(ix, ["coulombs-law"]);
    expect(v.title).toBe("Coulomb's law");
    expect(v.topic).toBe("electrostatics");
    expect(v.creator.handle).toBe("learnagram");
    expect(v).not.toHaveProperty("status");
    for (const id of [...(v.related ?? []), ...(v.prerequisites ?? [])]) expect(getPosts(ix, [id])).toHaveLength(1);
  });

  it("counts topics, paths and due reviews for a track", () => {
    const s = summary(ix, "jee", ["coulombs-law", "load-balancer"], ["coulombs-law", "load-balancer"]);
    expect(s.topics.electrostatics?.done).toBe(1);
    expect(s.topics.backend).toBeUndefined();
    expect(s.due).toBe(1);
    expect(s.paths["jee-electrostatics"]).toEqual({ total: 4, done: 1 });
    expect(s.paths["system-design-101"]).toBeUndefined();
    const total = Object.values(s.topics).reduce((n, t) => n + (t?.total ?? 0), 0);
    expect(total).toBe(CONCEPTS.filter((c) => trackOfTopic(c.topic) === "jee").length);
  });
});

describe("missed quick checks in the summary", () => {
  it("keeps the track's own, in the order sent, with their post and title", () => {
    const quiz = (track: FeedInput["track"]) => ix.main.filter((p) => p.question && trackOfTopic(p.topic) === track);
    const [a, b] = quiz("se");
    const s = summary(ix, "se", [], [], [b.conceptId, quiz("jee")[0].conceptId, "no-such-concept", a.conceptId]);
    expect(s.missed).toEqual([b, a].map(({ id, conceptId, title, topic }) => ({ id, conceptId, title, topic })));
    expect(summary(ix, "se", [], []).missed).toEqual([]);
  });
});

describe("feed request validation", () => {
  const ok = { mode: { kind: "discover" }, input: fresh("se"), seed: 3, offset: 0 };
  it("accepts a valid request", () => expect(parseFeedRequest(ok)).not.toBeNull());
  it("rejects bad modes, tracks and numbers", () => {
    expect(parseFeedRequest({ ...ok, mode: { kind: "path", pathId: "Not An Id" } })).toBeNull();
    expect(parseFeedRequest({ ...ok, input: { ...ok.input, track: "maths" } })).toBeNull();
    expect(parseFeedRequest({ ...ok, offset: -1 })).toBeNull();
    expect(parseFeedRequest({ ...ok, seed: 1.5 })).toBeNull();
  });
  it("drops invalid ids", () => {
    const r = parseFeedRequest({ ...ok, input: { ...ok.input, seen: ["ok-id", "Bad Id", 5, "ok-id"] } });
    expect(r?.input.seen).toEqual(["ok-id"]);
  });
  it("accepts missed concepts, and older apps that don't send them", () => {
    const missed = (v?: unknown) => parseFeedRequest({ ...ok, input: { ...ok.input, missed: v } })?.input.missed;
    expect(missed(["a", "Bad Id", "a", "b"])).toEqual(["a", "b"]);
    expect(missed()).toEqual([]);
    expect(missed("a")).toEqual([]);
    expect(missed(Array.from({ length: MAX_MISSED + 50 }, (_, i) => `c${i}`))).toHaveLength(MAX_MISSED);
  });
});

describe("diagram code split", () => {
  it("can load every scene a post uses", async () => {
    const used = new Set(POSTS.flatMap((p) => (p.blocks.flatMap((b) => (b.type === "diagram" ? [b.scene] : [])))));
    for (const id of Object.keys(SCENE_GROUP) as SceneId[]) {
      const group = await SCENE_GROUP[id]();
      expect(group[id], id).toBeDefined();
      used.delete(id);
    }
    expect([...used]).toEqual([]);
  });
});

describe("post formats", () => {
  it("never puts two stories of the same format back to back in a fresh feed", () => {
    for (const seed of [1, 2, 3, 42, 99]) {
      const { ids } = wholeFeed(fresh("se"), seed);
      const formats = getPosts(ix, ids).map((p) => p.format.id);
      for (let i = 1; i < formats.length; i++) {
        if (formats[i] !== "concept") expect(formats[i], `seed ${seed}, position ${i}`).not.toBe(formats[i - 1]);
      }
    }
  });

  it("has a feed per format within the track", () => {
    const page = feedPage(ix, { kind: "format", format: "incident" }, fresh("se"), 1, 0, 30);
    expect(page.items.length).toBeGreaterThan(0);
    expect(page.items.every((i) => i.post.format.id === "incident")).toBe(true);
    expect(feedPage(ix, { kind: "format", format: "incident" }, fresh("jee"), 1, 0).items).toEqual([]);
  });

  it("counts formats per track", () => {
    const s = summary(ix, "se", [], []);
    const count = (id: string) => s.formats.find((f) => f.id === id)?.count;
    expect(count("incident")).toBe(3);
    expect(count("spot-the-bug")).toBe(3);
    // stories lead the Explore chips; plain concepts come last
    expect(s.formats.at(-1)?.id).toBe("concept");
    expect(s.formats[0]).toMatchObject({ emoji: expect.any(String), plural: expect.any(String) });
    expect(summary(ix, "jee", [], []).formats.map((f) => f.id)).toEqual(["concept"]);
  });

  it("accepts format feeds by template id and rejects malformed ids", () => {
    const base = { input: fresh("se"), seed: 1, offset: 0 };
    expect(parseFeedRequest({ ...base, mode: { kind: "format", format: "versus" } })?.mode).toEqual({ kind: "format", format: "versus" });
    expect(parseFeedRequest({ ...base, mode: { kind: "format", format: "Not An Id!" } })).toBeNull();
    // formats are data now, so an unknown one is just an empty feed
    expect(feedPage(ix, { kind: "format", format: "memes" }, fresh("se"), 1, 0).items).toEqual([]);
  });
});

describe("format mixing with reviews", () => {
  it("doesn't put a review next to a new post of the same format", () => {
    // every story with a quiz is due for review; the rest are new
    const stories = POSTS.filter((p) => p.templateId !== "concept" && p.question);
    const input = { ...fresh("se"), seen: stories.map((p) => p.conceptId), due: stories.map((p) => p.conceptId) };
    for (const seed of [1, 5, 9, 13]) {
      const page = feedPage(ix, { kind: "discover" }, input, seed, 0, 30);
      const formats = page.items.map((i) => i.post.format.id);
      expect(page.items.some((i) => i.review)).toBe(true);
      for (let i = 1; i < formats.length; i++) {
        if (formats[i] !== "concept") expect(formats[i], `seed ${seed}, position ${i}`).not.toBe(formats[i - 1]);
      }
    }
  });
});

describe("content files over the database (PR previews, before the seed runs)", () => {
  const files = seedCatalog();
  const [a, b, c] = files.posts;
  const stored = (posts: typeof files.posts, versions: [string, number][], studioEdited: string[] = []) => ({ ...files, posts, paths: [], versions: new Map(versions), studioEdited: new Set(studioEdited), studioConcepts: new Set<string>() });
  const ids = (cat: ReturnType<typeof overlaySeed>) => new Set(cat.posts.map((p) => p.id));

  it("shows every file post on an empty database", () => {
    expect(ids(overlaySeed(stored([], []), files))).toEqual(new Set(files.posts.filter((p) => p.status === "published").map((p) => p.id)));
  });

  it("changes nothing once the seed has run", () => {
    const seeded = stored(files.posts, files.posts.map((p) => [p.id, p.version]));
    expect(overlaySeed(seeded, files).posts).toEqual(files.posts);
  });

  it("takes a file fix with a higher version, keeps a newer database edit", () => {
    const fixed = { ...files, posts: files.posts.map((p) => (p.id === a.id ? { ...p, hook: "file fix", version: p.version + 1 } : p)) };
    const edited = { ...b, hook: "studio edit", version: b.version + 1 };
    const db = stored([a, edited, c], [[a.id, a.version], [b.id, edited.version], [c.id, c.version]]);
    const out = new Map(overlaySeed(db, fixed).posts.map((p) => [p.id, p]));
    expect(out.get(a.id)?.hook).toBe("file fix");
    expect(out.get(b.id)?.hook).toBe("studio edit");
  });

  it("never applies the files to a post edited in the Studio, whatever the file's version", () => {
    const fixed = { ...files, posts: files.posts.map((p) => (p.id === a.id ? { ...p, hook: "file fix", version: p.version + 5 } : p)) };
    const edited = { ...a, hook: "studio edit", version: a.version + 1 };
    const out = overlaySeed(stored([edited, b, c], [[a.id, edited.version], [b.id, b.version], [c.id, c.version]], [a.id]), fixed);
    expect(out.posts.find((p) => p.id === a.id)?.hook).toBe("studio edit");
  });

  it("doesn't bring back a post unpublished in the database, and retires one whose file says so", () => {
    // a: unpublished in the Studio (not served, same version); b: retired in the files with a version bump
    const retired = { ...files, posts: files.posts.map((p) => (p.id === b.id ? { ...p, status: "rejected" as const, version: p.version + 1 } : p)) };
    const db = stored(files.posts.filter((p) => p.id !== a.id), files.posts.map((p) => [p.id, p.version]));
    const out = ids(overlaySeed(db, retired));
    expect(out.has(a.id)).toBe(false);
    expect(out.has(b.id)).toBe(false);
    expect(out.has(c.id)).toBe(true);
  });

  it("keeps posts that only exist in the database (made in the Studio)", () => {
    const studio = { ...a, id: "studio-only-post" };
    expect(ids(overlaySeed(stored([...files.posts, studio], [[studio.id, 1]]), files)).has("studio-only-post")).toBe(true);
  });

  it("never replaces a concept made in the Studio", () => {
    const db = { ...stored(files.posts, []), concepts: files.concepts.map((k) => (k.id === a.conceptId ? { ...k, title: "studio title" } : k)), studioConcepts: new Set([a.conceptId]) };
    expect(overlaySeed(db, files).concepts.find((k) => k.id === a.conceptId)?.title).toBe("studio title");
  });

  it("leaves out a file concept that reuses a Studio concept's id, with its file posts, and says so", () => {
    // the Studio made a concept with the id of a file concept that isn't in the database yet
    const studioConcept = { id: a.conceptId, title: "studio idea", topic: files.concepts.find((k) => k.id === a.conceptId)!.topic };
    const studioPost = { ...a, id: "studio-post-on-clash", hook: "studio post" };
    const db = { ...stored([studioPost], []), concepts: [studioConcept], studioConcepts: new Set([a.conceptId]) };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = overlaySeed(db, files);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toContain(a.conceptId);
    warn.mockRestore();
    expect(out.concepts.find((k) => k.id === a.conceptId)?.title).toBe("studio idea");
    const served = out.posts.filter((p) => p.conceptId === a.conceptId).map((p) => p.id);
    expect(served).toEqual(["studio-post-on-clash"]); // no file post shows up under the Studio's concept
    const other = files.posts.find((p) => p.conceptId !== a.conceptId && p.status === "published")!;
    expect(ids(out).has(other.id)).toBe(true); // the files' other posts still show
  });

  it("uses the files' concepts", () => {
    const db = { ...stored(files.posts, []), concepts: files.concepts.map((k) => ({ ...k, title: "old title" })) };
    expect(overlaySeed(db, files).concepts.find((k) => k.id === a.conceptId)?.title).toBe(files.concepts.find((k) => k.id === a.conceptId)?.title);
  });
});

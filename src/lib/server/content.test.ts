import { describe, expect, it } from "vitest";
import { CONCEPTS } from "@/content/concepts";
import { PATHS, trackOfTopic } from "@/content/topics";
import type { SceneId } from "@/content/types";
import type { FeedInput } from "@/lib/feed";
import { SCENE_GROUP } from "@/visuals/registry";
import { feedPage, getPosts, PAGE_SIZE, search, summary } from "./content";
import { parseFeedRequest } from "./contentInput";

const fresh = (track: FeedInput["track"]): FeedInput => ({ track, level: 2, interests: [], seen: [], known: [], due: [] });

function wholeFeed(input: FeedInput, seed: number) {
  const ids: string[] = [];
  let offset: number | null = 0;
  let total = 0;
  while (offset !== null) {
    const page = feedPage({ kind: "discover" }, input, seed, offset);
    expect(page.items.length).toBeLessThanOrEqual(PAGE_SIZE);
    ids.push(...page.items.map((i) => i.concept.id));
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
      expect(ids.length).toBe(total);
      expect(new Set(ids).size).toBe(ids.length);
      expect(new Set(ids)).toEqual(new Set(inTrack.map((c) => c.id)));
    }
  });

  it("gives the same pages for the same input and seed", () => {
    expect(wholeFeed(fresh("jee"), 7).ids).toEqual(wholeFeed(fresh("jee"), 7).ids);
  });

  it("puts due reviews in and leaves known posts out", () => {
    const quiz = CONCEPTS.filter((c) => trackOfTopic(c.topic) === "jee" && c.question);
    const [dueOne, knownOne] = quiz;
    const page = feedPage({ kind: "discover" }, { ...fresh("jee"), seen: [dueOne.id], due: [dueOne.id], known: [knownOne.id] }, 1, 0, 30);
    expect(page.items.find((i) => i.concept.id === dueOne.id)?.review).toBe(true);
    expect(page.items.some((i) => i.concept.id === knownOne.id)).toBe(false);
  });

  it("returns a whole path in one page", () => {
    const path = PATHS[0];
    const page = feedPage({ kind: "path", pathId: path.id }, fresh(trackOfTopic(path.topic)), 1, 0);
    expect(page.items.map((i) => i.concept.id)).toEqual(path.conceptIds);
    expect(page.next).toBeNull();
  });
});

describe("content lookups", () => {
  it("returns posts by id in order and skips unknown ids", () => {
    const [a, b] = CONCEPTS;
    expect(getPosts([b.id, "no-such-post", a.id]).map((c) => c.id)).toEqual([b.id, a.id]);
  });

  it("searches only the chosen track", () => {
    expect(search("jee", "gauss").map((h) => h.id)).toContain("gauss-law");
    expect(search("se", "gauss")).toEqual([]);
    expect(search("jee", "   ")).toEqual([]);
  });

  it("counts topics and due reviews for a track", () => {
    const s = summary("jee", ["coulombs-law", "load-balancer"], ["coulombs-law", "load-balancer"]);
    expect(s.topics.electrostatics?.done).toBe(1);
    expect(s.topics.backend).toBeUndefined();
    expect(s.due).toBe(1);
    const total = Object.values(s.topics).reduce((n, t) => n + (t?.total ?? 0), 0);
    expect(total).toBe(CONCEPTS.filter((c) => trackOfTopic(c.topic) === "jee").length);
  });
});

describe("feed request validation", () => {
  const ok = { mode: { kind: "discover" }, input: fresh("se"), seed: 3, offset: 0 };
  it("accepts a valid request", () => expect(parseFeedRequest(ok)).not.toBeNull());
  it("rejects bad modes, tracks and numbers", () => {
    expect(parseFeedRequest({ ...ok, mode: { kind: "path", pathId: "nope" } })).toBeNull();
    expect(parseFeedRequest({ ...ok, input: { ...ok.input, track: "maths" } })).toBeNull();
    expect(parseFeedRequest({ ...ok, offset: -1 })).toBeNull();
    expect(parseFeedRequest({ ...ok, seed: 1.5 })).toBeNull();
  });
  it("drops invalid ids", () => {
    const r = parseFeedRequest({ ...ok, input: { ...ok.input, seen: ["ok-id", "Bad Id", 5, "ok-id"] } });
    expect(r?.input.seen).toEqual(["ok-id"]);
  });
});

describe("diagram code split", () => {
  it("can load every scene a post uses", async () => {
    const used = new Set(CONCEPTS.flatMap((c) => (c.visual ? [c.visual.scene] : [])));
    for (const id of Object.keys(SCENE_GROUP) as SceneId[]) {
      const group = await SCENE_GROUP[id]();
      expect(group[id], id).toBeDefined();
      used.delete(id);
    }
    expect([...used]).toEqual([]);
  });
});

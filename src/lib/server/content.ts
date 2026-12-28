import "server-only";
import * as seed from "@/content/catalog";
import { PATHS, TOPICS, topicById, TRACKS, trackOfTopic } from "@/content/topics";
import type { Concept, CreatorCard, FormatCard, LearningPath, PathCard, Post, PostTemplate, PostView, TopicId, TrackId } from "@/content/types";
import { getDb, isDbConfigured } from "@/db";
import { buildFeed, type FeedInput, type FeedItem, type FeedMode } from "@/lib/feed";
import { loadCatalog, type Catalog, type StoredCatalog } from "./contentStore";

/**
 * The only place the app reads content. Posts live in Postgres (written by the seed, and next the
 * Creator Studio and bulk import), with the content files laid over it (overlaySeed); without a
 * database (local dev, tests) the content files alone are used.
 * The phone fetches through /api/content/*, so content never ships in the page's JavaScript.
 * Only published posts are ever served.
 */

/** How long a loaded catalog is reused. A publish shows up within this (plus the CDN's cache). */
const CACHE_MS = 30_000;

export const seedCatalog = (): Catalog => ({ creators: seed.CREATORS, templates: seed.TEMPLATES, concepts: seed.CONCEPTS, posts: seed.POSTS, paths: PATHS });

/**
 * The database with the content files laid over it, by the same rules as the seed
 * (contentStore.seedContent): a file post wins when the database has no post with its id or an
 * older version, unless the post was edited in the Studio; built-in templates and concepts follow the files; missing creators are added.
 * A file concept whose id was already taken by a concept made in the Studio stops the seed; here it's
 * left out instead, with the file posts under it (otherwise they'd show under the Studio's concept).
 * After the seed has run this changes nothing. Before it (a PR preview: previews share the
 * production database and the seed only runs on main) it shows the PR's new and fixed posts.
 */
export function overlaySeed(db: StoredCatalog, files: Catalog): Catalog {
  const byId = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
  const templates = byId(db.templates);
  for (const t of files.templates) if (t.builtIn) templates.set(t.id, t);
  const concepts = byId(db.concepts);
  const clashes = new Set(files.concepts.filter((c) => db.studioConcepts.has(c.id)).map((c) => c.id));
  if (clashes.size) console.warn(`content files: these concept ids were already made in the Studio, so the files' concepts and their posts are left out until renamed: ${[...clashes].join(", ")}`);
  for (const c of files.concepts) if (!clashes.has(c.id)) concepts.set(c.id, c);
  const creators = byId(db.creators);
  for (const c of files.creators) if (!creators.has(c.id)) creators.set(c.id, c);
  const posts = byId(db.posts);
  for (const p of files.posts) {
    if (clashes.has(p.conceptId)) continue; // belongs to a file concept that lost its id to the Studio
    if (db.studioEdited.has(p.id)) continue; // edited in the Studio: the files no longer apply
    const stored = db.versions.get(p.id);
    if (stored !== undefined && stored >= p.version) continue;
    if (p.status === "published") posts.set(p.id, p);
    else posts.delete(p.id);
  }
  // the code's paths first, in their order, then the imported ones (an import can't take a code path's id)
  const codePaths = files.paths ?? [];
  const hidden = (db.paths ?? []).filter((p) => codePaths.some((c) => c.id === p.id)).map((p) => p.id);
  if (hidden.length) console.warn(`learning paths: these imported paths are hidden by a path in the code with the same id; rename the code's path: ${hidden.join(", ")}`);
  const paths = [...codePaths, ...(db.paths ?? []).filter((p) => !hidden.includes(p.id))];
  return { creators: [...creators.values()], templates: [...templates.values()], concepts: [...concepts.values()], posts: [...posts.values()], paths };
}

export interface ContentIndex {
  views: PostView[];
  byId: Map<string, PostView>;
  /** one post per concept, for the feed and counts */
  main: PostView[];
  mainByConcept: Map<string, PostView>;
  concepts: Concept[];
  conceptById: Map<string, Concept>;
  templates: PostTemplate[];
  /** every learning path; only its published posts are served */
  paths: LearningPath[];
}

/**
 * Joins published posts with their concept, creator and format. Linked concepts become the post
 * shown for them: the official LearnAgram post if there is one, otherwise the first published one.
 */
export function indexCatalog(c: Catalog): ContentIndex {
  const conceptById = new Map(c.concepts.map((x) => [x.id, x]));
  const creatorById = new Map(c.creators.map((x) => [x.id, x]));
  const templateById = new Map(c.templates.map((x) => [x.id, x]));
  const published = c.posts.filter((p) => p.status === "published" && conceptById.has(p.conceptId) && creatorById.has(p.creatorId) && templateById.has(p.templateId));

  const mainPost = new Map<string, Post>();
  for (const p of published) {
    const cur = mainPost.get(p.conceptId);
    const official = (x: Post) => creatorById.get(x.creatorId)?.kind === "official";
    if (!cur || (official(p) && !official(cur))) mainPost.set(p.conceptId, p);
  }
  const links = (ids?: string[]) => {
    const out = (ids ?? []).map((id) => mainPost.get(id)?.id).filter((id): id is string => !!id);
    return out.length ? out : undefined;
  };

  const views: PostView[] = published.map((p) => {
    const concept = conceptById.get(p.conceptId)!;
    const { handle, name, kind, verified, avatar } = creatorById.get(p.creatorId)!;
    const { id, plural, emoji, coverHint } = templateById.get(p.templateId)!;
    const creator: CreatorCard = { id: p.creatorId, handle, name, kind, verified, avatar };
    const format: FormatCard = { id, name: templateById.get(p.templateId)!.name, plural, emoji, coverHint };
    // status/creatorId/templateId are internal
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { status, creatorId, templateId, ...body } = p;
    return { ...body, format, title: concept.title, topic: concept.topic, creator, prerequisites: links(concept.prerequisites), related: links(concept.related) };
  });
  const byId = new Map(views.map((v) => [v.id, v]));
  const main = views.filter((v) => mainPost.get(v.conceptId)?.id === v.id);
  const paths = (c.paths ?? []).filter((p) => topicById(p.topic));
  return { views, byId, main, mainByConcept: new Map(main.map((v) => [v.conceptId, v])), concepts: c.concepts, conceptById, templates: c.templates, paths };
}

const RETRY_MS = 5_000;
const cache = globalThis as unknown as { __content?: { at: number; index: Promise<ContentIndex> } };

/** The current content, from Postgres (cached briefly) or the seed files. */
export function contentIndex(): Promise<ContentIndex> {
  const hit = cache.__content;
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.index;
  const fromSeed = () => indexCatalog(seedCatalog());
  const index = isDbConfigured()
    ? loadCatalog(getDb()).then(
        (c) => indexCatalog(overlaySeed(c, seedCatalog())),
        (err) => {
          // e.g. a preview build before its migration has run on the shared database:
          // serve the content files, and try the database again soon
          console.error("content: database load failed, serving the content files", err);
          const at = Date.now() - CACHE_MS + RETRY_MS;
          if (cache.__content?.index === index) cache.__content = { at, index };
          return fromSeed();
        },
      )
    : Promise.resolve(fromSeed());
  cache.__content = { at: Date.now(), index };
  return index;
}

/** Called after a publish so this server instance shows it straight away. */
export const forgetContent = () => {
  cache.__content = undefined;
};

/** Posts per feed page. Paths are short and always come whole. */
export const PAGE_SIZE = 10;
const MAX_PAGE = 30;
export const MAX_POSTS_PER_REQUEST = 50;
const MAX_SEARCH_RESULTS = 30;

export function getPosts(ix: ContentIndex, ids: string[]): PostView[] {
  return ids.map((id) => ix.byId.get(id)).filter((v): v is PostView => !!v);
}

export interface FeedPage {
  items: FeedItem[];
  /** length of the whole feed, for "you went through N concepts" */
  total: number;
  /** offset of the next page, or null when this was the last */
  next: number | null;
  /** nothing is published for this track, topic or format yet (rather than: the user has finished it) */
  unpublished?: boolean;
}

/**
 * One page of the feed. The phone sends the same input and seed for every page of
 * a feed (a snapshot taken when the feed started), so pages line up without repeats.
 */
export function feedPage(ix: ContentIndex, mode: FeedMode, input: FeedInput, seed: number, offset: number, limit = PAGE_SIZE): FeedPage {
  // Paths and single posts name posts directly; other feeds show one post per concept.
  const pool = mode.kind === "path" || mode.kind === "single" ? ix.views : ix.main;
  const all = buildFeed(mode, input, seed, pool, ix.paths);
  const size = mode.kind === "path" ? all.length : Math.min(Math.max(1, limit), MAX_PAGE);
  const items = all.slice(offset, offset + size);
  const end = offset + items.length;
  const page = { items, total: all.length, next: end < all.length ? end : null };
  return !all.length && !hasPublished(ix, mode, input.track) ? { ...page, unpublished: true } : page;
}

/** Does a "For you", topic or format feed have any published posts at all, whatever the user has done? */
function hasPublished(ix: ContentIndex, mode: FeedMode, track: TrackId): boolean {
  if (mode.kind === "discover") return ix.main.some((v) => trackOfTopic(v.topic) === track);
  if (mode.kind === "topic") return ix.main.some((v) => v.topic === mode.topic);
  if (mode.kind === "format") return ix.main.some((v) => trackOfTopic(v.topic) === track && v.format.id === mode.format);
  return true;
}

/** Tracks with at least one published post, in the order of TRACKS. */
export function publishedTracks(ix: ContentIndex): TrackId[] {
  const live = new Set(ix.main.map((v) => trackOfTopic(v.topic)));
  return TRACKS.map((t) => t.id).filter((id) => live.has(id));
}

const MAX_SUGGESTED_PATHS = 2;

/**
 * Where a new learner could start: paths about their interests first, then those whose posts are
 * closest to their level (a path's level is the average of its posts'), then the order they're
 * listed in, which starts with the basics. The second suggestion covers another topic if it can.
 */
export function suggestPaths(ix: ContentIndex, { track, level, interests }: Pick<FeedInput, "track" | "level" | "interests">): PathCard[] {
  const ranked = ix.paths
    .filter((p) => trackOfTopic(p.topic) === track)
    .map((p) => ({ p, posts: getPosts(ix, p.postIds) }))
    .filter(({ posts }) => posts.length)
    .map(({ p, posts }) => ({
      card: pathCard(p, posts),
      wanted: interests.includes(p.topic),
      // in half steps, so a tiny difference in the average doesn't outweigh the order
      gap: Math.round(Math.abs(posts.reduce((n, v) => n + v.difficulty, 0) / posts.length - level) * 2),
    }))
    .sort((a, b) => Number(b.wanted) - Number(a.wanted) || a.gap - b.gap);
  const [first, ...rest] = ranked;
  if (!first) return [];
  const others = rest.filter((r) => r.card.topic !== first.card.topic);
  // another topic, unless that means leaving the user's interests for it
  const second = others.find((r) => r.wanted === first.wanted) ?? rest[0];
  return [first, second].filter((r) => !!r).slice(0, MAX_SUGGESTED_PATHS).map((r) => r.card);
}

/** Only published post ids: the phone uses them to show the path offline. */
const pathCard = (p: LearningPath, published: PostView[]): PathCard => ({ id: p.id, name: p.name, topic: p.topic, description: p.description, postIds: published.map((v) => v.id) });

/** Explore search results: just what the result row shows. */
export interface SearchHit {
  /** post id */
  id: string;
  title: string;
  topic: TopicId;
  hook: string;
}

export function search(ix: ContentIndex, track: TrackId, q: string): SearchHit[] {
  const term = q.trim().toLowerCase().slice(0, 100);
  if (!term) return [];
  return ix.main
    .filter((v) => trackOfTopic(v.topic) === track)
    .filter((v) => [v.title, v.hook, v.summary, topicById(v.topic)?.name ?? ""].some((s) => s.toLowerCase().includes(term)))
    .sort((a, b) => Number(!a.title.toLowerCase().includes(term)) - Number(!b.title.toLowerCase().includes(term)))
    .slice(0, MAX_SEARCH_RESULTS)
    .map(({ id, title, topic, hook }) => ({ id, title, topic, hook }));
}

/** Counts for Explore and Progress, worked out from the concept ids the phone sends. */
export interface Summary {
  /** concepts per topic, and how many of them the user has seen */
  topics: Partial<Record<TopicId, { total: number; done: number }>>;
  /** posts per path, and how many of their concepts the user has seen */
  paths: Record<string, { total: number; done: number }>;
  /** the track's paths with at least one published post, in order (code paths first, then imported ones) */
  pathList: PathCard[];
  /** formats in this track with their post counts: stories first (most posts first), plain concepts last */
  formats: (FormatCard & { count: number })[];
  /** reviews due now in this track */
  due: number;
  /** the missed concepts sent by the phone that are in this track, in the same order, with their post */
  missed: MissedCard[];
}

/** One row of Progress's "Needs work" list. */
export interface MissedCard {
  /** post id */
  id: string;
  conceptId: string;
  title: string;
  topic: TopicId;
}

export function summary(ix: ContentIndex, track: TrackId, seen: string[], due: string[], missed: string[] = []): Summary {
  const seenSet = new Set(seen);
  const topics: Summary["topics"] = {};
  for (const t of TOPICS) if (t.track === track) topics[t.id] = { total: 0, done: 0 };
  for (const c of ix.concepts) {
    const t = topics[c.topic];
    if (!t || !ix.mainByConcept.has(c.id)) continue;
    t.total++;
    if (seenSet.has(c.id)) t.done++;
  }
  const paths: Summary["paths"] = {};
  const pathList: PathCard[] = [];
  for (const p of ix.paths) {
    if (trackOfTopic(p.topic) !== track) continue;
    const published = getPosts(ix, p.postIds);
    if (!published.length) continue;
    const ids = published.map((v) => v.conceptId);
    paths[p.id] = { total: ids.length, done: ids.filter((id) => seenSet.has(id)).length };
    pathList.push(pathCard(p, published));
  }
  const formats = new Map<string, FormatCard & { count: number }>();
  for (const v of ix.main) {
    if (trackOfTopic(v.topic) !== track) continue;
    const f = formats.get(v.format.id) ?? { ...v.format, count: 0 };
    f.count++;
    formats.set(v.format.id, f);
  }
  const dueCount = due.filter((id) => {
    const v = ix.mainByConcept.get(id);
    return v?.question && trackOfTopic(v.topic) === track;
  }).length;
  // without a question it could never be answered correctly, so it would stay listed for good
  const missedCards = missed
    .map((id) => ix.mainByConcept.get(id))
    .filter((v): v is PostView => !!v?.question && trackOfTopic(v.topic) === track)
    .map(({ id, conceptId, title, topic }) => ({ id, conceptId, title, topic }));
  return { topics, paths, pathList, missed: missedCards, formats: [...formats.values()].sort((a, b) => Number(a.id === "concept") - Number(b.id === "concept") || b.count - a.count), due: dueCount };
}

import type { Block, Concept, Difficulty, Post, QuickCheck, SceneId, Source, TopicId } from "./types";

/**
 * Turns untrusted JSON (the Studio editor, and next the bulk import) into a typed post draft,
 * keeping only known fields. This checks shape only: a draft may still be unfinished. Whether
 * it can be published is decided by postProblems (postRules.ts).
 */

/** The parts of a post its author controls. Status, version and creator are set by the server. */
export type PostDraft = Omit<Post, "status" | "version" | "creatorId">;

const MAX = { blocks: 20, items: 12, string: 6000 };

type Result<T> = { ok: true; value: T } | { ok: false; problems: string[] };

class Shape {
  problems: string[] = [];
  obj(v: unknown, where: string): Record<string, unknown> {
    if (v && typeof v === "object" && !Array.isArray(v)) return v as Record<string, unknown>;
    this.problems.push(`${where} must be an object`);
    return {};
  }
  str(v: unknown, where: string): string {
    if (typeof v === "string" && v.length <= MAX.string) return v;
    this.problems.push(typeof v === "string" ? `${where} is far too long` : `${where} must be text`);
    return "";
  }
  optStr(v: unknown, where: string): string | undefined {
    return v === undefined || v === null || v === "" ? undefined : this.str(v, where);
  }
  arr(v: unknown, where: string, max = MAX.items): unknown[] {
    if (Array.isArray(v) && v.length <= max) return v;
    this.problems.push(Array.isArray(v) ? `${where} can have at most ${max} entries` : `${where} must be a list`);
    return [];
  }
  strs(v: unknown, where: string): string[] {
    return this.arr(v, where).map((x, i) => this.str(x, `${where} ${i + 1}`));
  }
  int(v: unknown, where: string): number {
    if (typeof v === "number" && Number.isInteger(v)) return v;
    this.problems.push(`${where} must be a whole number`);
    return 0;
  }
  lineNumber(v: unknown, where: string): number {
    const n = this.int(v, where);
    if (Number.isInteger(v) && n < 1) this.problems.push(`${where} must be a line number (1 or more)`);
    return n;
  }
  bool(v: unknown): boolean | undefined {
    return v === true ? true : undefined;
  }
}

function block(s: Shape, raw: unknown, where: string): Block | undefined {
  const b = s.obj(raw, where);
  const label = () => s.str(b.label, `${where} label`);
  switch (b.type) {
    case "summary":
      return { type: "summary", label: label() };
    case "takeaway":
      return { type: "takeaway" };
    case "text":
      return { type: "text", label: label(), body: s.str(b.body, `${where} text`), showSource: s.bool(b.showSource) };
    case "list":
      return { type: "list", label: label(), items: s.strs(b.items, `${where} item`), showSource: s.bool(b.showSource) };
    case "timeline":
      return {
        type: "timeline",
        label: label(),
        items: s.arr(b.items, `${where} items`).map((x, i) => {
          const o = s.obj(x, `${where} item ${i + 1}`);
          return { time: s.str(o.time, `${where} time ${i + 1}`), event: s.str(o.event, `${where} event ${i + 1}`) };
        }),
      };
    case "stats":
      return {
        type: "stats",
        label: label(),
        items: s.arr(b.items, `${where} items`).map((x, i) => {
          const o = s.obj(x, `${where} item ${i + 1}`);
          return { value: s.str(o.value, `${where} value ${i + 1}`), label: s.str(o.label, `${where} label ${i + 1}`) };
        }),
      };
    case "code": {
      const highlight = b.highlight === undefined ? undefined : s.arr(b.highlight, `${where} highlight`, 50).map((n, i) => s.lineNumber(n, `${where} highlight ${i + 1}`));
      return {
        type: "code",
        label: label(),
        language: s.str(b.language, `${where} language`),
        code: s.str(b.code, `${where} code`),
        highlight: highlight?.length ? highlight : undefined,
        note: s.optStr(b.note, `${where} note`),
      };
    }
    case "compare":
      return {
        type: "compare",
        label: label(),
        sides: s.arr(b.sides, `${where} sides`, 3).map((x, i) => {
          const o = s.obj(x, `${where} side ${i + 1}`);
          return { name: s.str(o.name, `${where} side ${i + 1} name`), points: s.strs(o.points, `${where} side ${i + 1} point`) };
        }),
      };
    case "choice":
      return {
        type: "choice",
        label: label(),
        options: s.arr(b.options, `${where} options`, 3).map((x, i) => {
          const o = s.obj(x, `${where} option ${i + 1}`);
          return { name: s.str(o.name, `${where} option ${i + 1} name`), text: s.str(o.text, `${where} option ${i + 1} text`) };
        }),
      };
    case "diagram":
      return { type: "diagram", scene: s.str(b.scene, `${where} scene`) as SceneId, steps: s.strs(b.steps, `${where} caption`) };
    case "image":
      return { type: "image", src: s.str(b.src, `${where} source`), alt: s.str(b.alt, `${where} alt text`), caption: s.optStr(b.caption, `${where} caption`) };
    case "video":
      return { type: "video", src: s.str(b.src, `${where} source`), alt: s.str(b.alt, `${where} alt text`), poster: s.optStr(b.poster, `${where} poster`) };
    default:
      s.problems.push(`${where} has an unknown block type`);
      return undefined;
  }
}

/** Drops undefined fields so stored JSON stays clean and compares equal. */
const clean = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export function parsePostDraft(raw: unknown): Result<PostDraft> {
  const s = new Shape();
  const r = s.obj(raw, "post");
  let question: QuickCheck | undefined;
  if (r.question !== undefined && r.question !== null) {
    const q = s.obj(r.question, "quick check");
    question = { prompt: s.str(q.prompt, "quick check prompt"), options: s.strs(q.options, "quick check option"), answer: s.int(q.answer, "quick check answer"), why: s.str(q.why, "quick check explanation") };
  }
  let source: Source | undefined;
  if (r.source !== undefined && r.source !== null) {
    const o = s.obj(r.source, "source");
    source = { title: s.str(o.title, "source title"), url: s.str(o.url, "source link") };
  }
  const difficulty = s.int(r.difficulty, "difficulty");
  const blocks = s
    .arr(r.blocks, "blocks", MAX.blocks)
    .map((b, i) => block(s, b, `block ${i + 1}`))
    .filter((b): b is Block => !!b)
    .map(clean);
  const value = clean({
    id: s.str(r.id, "id"),
    conceptId: s.str(r.conceptId, "concept"),
    templateId: s.str(r.templateId, "format"),
    difficulty: difficulty as Difficulty,
    hook: s.str(r.hook, "hook"),
    summary: s.str(r.summary, "summary"),
    takeaway: s.str(r.takeaway, "takeaway"),
    deeper: s.optStr(r.deeper, "deeper"),
    question,
    source,
    blocks,
  });
  return s.problems.length ? { ok: false, problems: s.problems } : { ok: true, value };
}

export function parseConcept(raw: unknown, topics: readonly string[]): Result<Concept> {
  const s = new Shape();
  const r = s.obj(raw, "concept");
  const id = s.str(r.id, "id");
  const title = s.str(r.title, "title").trim();
  const topic = s.str(r.topic, "topic");
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) s.problems.push("id must be lowercase letters, digits and dashes");
  if (!title || title.length > 80) s.problems.push("title must be 1 to 80 characters");
  if (!topics.includes(topic)) s.problems.push("unknown topic");
  const related = r.related === undefined ? [] : s.strs(r.related, "related");
  const prerequisites = r.prerequisites === undefined ? [] : s.strs(r.prerequisites, "learn first");
  const value = clean({ id, title, topic: topic as TopicId, related: related.length ? related : undefined, prerequisites: prerequisites.length ? prerequisites : undefined });
  return s.problems.length ? { ok: false, problems: s.problems } : { ok: true, value };
}

/** A URL-safe id from a title: "Cache stampede!" → "cache-stampede". */
export const slugify = (title: string) =>
  title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);

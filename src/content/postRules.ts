import { SCENES } from "./scenes";
import type { Block, Post, PostTemplate, TemplateSlot } from "./types";
import { isHttps, isLocalPath } from "@/lib/urls";

/**
 * The one set of rules a post must pass before it's published. Used by the content tests,
 * the database seed, and (next) the Studio and bulk import, so every route checks the same way.
 * Returns human-readable problems; an empty list means the post is valid.
 */

const LIMITS = { hook: 160, summary: 1200, takeaway: 240, deeper: 3000, label: 60, text: 1400, item: 300, code: 4000, caption: 110 };
const ID = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** Characters per line of slide text on a ~360px-wide phone (17px font). */
const SLIDE_LINE_CHARS = 36;

/** Roughly how many lines a slide's text takes on a phone: each line break starts a line, an empty line counts as one. */
export function slideLines(text: string): number {
  return text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / SLIDE_LINE_CHARS)), 0);
}

function fitsSlide(errors: string[], where: string, value: string, slot?: TemplateSlot) {
  if (!slot?.maxLines) return;
  const lines = slideLines(value);
  if (lines > slot.maxLines) errors.push(`${where} is too long for one slide (about ${lines} lines, at most ${slot.maxLines}): continue on another slide`);
}


function text(errors: string[], where: string, value: unknown, max: number) {
  if (typeof value !== "string" || !value.trim()) errors.push(`${where} is empty`);
  else if (value.length > max) errors.push(`${where} is too long (${value.length}/${max} characters)`);
}

function itemCount(errors: string[], where: string, n: number, slot?: TemplateSlot) {
  if (n === 0) errors.push(`${where} has no items`);
  if (slot?.minItems && n < slot.minItems) errors.push(`${where} needs at least ${slot.minItems} items (has ${n})`);
  if (slot?.maxItems && n > slot.maxItems) errors.push(`${where} can have at most ${slot.maxItems} items (has ${n})`);
}

/** Checks one block on its own. `slot` adds the template's item limits. */
export function blockProblems(b: Block, where: string, slot?: TemplateSlot): string[] {
  const e: string[] = [];
  if ("label" in b) text(e, `${where} label`, b.label, LIMITS.label);
  switch (b.type) {
    case "summary":
    case "takeaway":
      break;
    case "text":
      text(e, `${where} text`, b.body, LIMITS.text);
      if (typeof b.body === "string") fitsSlide(e, `${where} text`, b.body, slot);
      break;
    case "list":
      itemCount(e, where, b.items.length, slot);
      b.items.forEach((it, i) => text(e, `${where} item ${i + 1}`, it, LIMITS.item));
      break;
    case "timeline":
      itemCount(e, where, b.items.length, slot);
      b.items.forEach((it, i) => {
        text(e, `${where} time ${i + 1}`, it.time, 40);
        text(e, `${where} event ${i + 1}`, it.event, LIMITS.item);
      });
      break;
    case "stats":
      itemCount(e, where, b.items.length, slot);
      b.items.forEach((it, i) => {
        text(e, `${where} value ${i + 1}`, it.value, 24);
        text(e, `${where} label ${i + 1}`, it.label, 120);
      });
      break;
    case "code": {
      text(e, `${where} code`, b.code, LIMITS.code);
      text(e, `${where} language`, b.language, 24);
      const lines = (b.code ?? "").split("\n").length;
      const shown = (b.code ?? "").trimEnd().split("\n").length;
      if (slot?.maxLines && shown > slot.maxLines) e.push(`${where} code is too long for one slide (${shown} lines, at most ${slot.maxLines})`);
      for (const n of b.highlight ?? []) if (!Number.isInteger(n) || n < 1 || n > lines) e.push(`${where} highlights line ${n}, but the code has ${lines} lines`);
      if (b.note !== undefined) text(e, `${where} note`, b.note, LIMITS.text);
      break;
    }
    case "compare":
      itemCount(e, where, b.sides.length, slot);
      b.sides.forEach((s, i) => {
        text(e, `${where} side ${i + 1} name`, s.name, 60);
        if (!s.points.length) e.push(`${where} side ${i + 1} has no points`);
        s.points.forEach((p, j) => text(e, `${where} side ${i + 1} point ${j + 1}`, p, 120));
      });
      break;
    case "choice":
      itemCount(e, where, b.options.length, slot);
      b.options.forEach((o, i) => {
        text(e, `${where} option ${i + 1} name`, o.name, 60);
        text(e, `${where} option ${i + 1} text`, o.text, LIMITS.item);
      });
      break;
    case "diagram": {
      const scene = SCENES[b.scene];
      if (!scene) e.push(`${where} uses an unknown diagram "${b.scene}"`);
      else if (b.steps.length !== scene.steps) e.push(`${where} needs exactly ${scene.steps} captions, one per step (has ${b.steps.length})`);
      b.steps.forEach((c, i) => text(e, `${where} caption ${i + 1}`, c, LIMITS.caption));
      break;
    }
    case "image":
    case "video":
      if (!isHttps(b.src) && !isLocalPath(b.src)) e.push(`${where} source must be an https URL`);
      if (b.type === "video" && b.poster !== undefined && !isHttps(b.poster) && !isLocalPath(b.poster)) e.push(`${where} poster must be an https URL`);
      text(e, `${where} alt text`, b.alt, 300);
      break;
    default:
      e.push(`${where} has an unknown block type "${(b as { type: string }).type}"`);
  }
  return e;
}

/**
 * Matches blocks to template slots in order. Optional slots may be skipped, repeat slots may
 * match several blocks in a row. A slot leaves a block alone when the block carries the label of a
 * later slot of the same type (so a missing slot is reported as missing, and the block is checked
 * against its own slot's rules). Returns the slot used for each block, or problems.
 */
export function matchTemplate(blocks: Block[], t: PostTemplate): { slots: (TemplateSlot | undefined)[]; problems: string[] } {
  const slots: (TemplateSlot | undefined)[] = [];
  const problems: string[] = [];
  let bi = 0;
  let missing = false;
  const labelOf = (b: Block) => ("label" in b ? b.label : undefined);
  const belongsLater = (si: number, b: Block) =>
    labelOf(b) !== t.slots[si].label && t.slots.slice(si + 1).some((s) => s.type === b.type && s.label !== undefined && s.label === labelOf(b));
  for (const [si, slot] of t.slots.entries()) {
    let used = 0;
    while (bi < blocks.length && blocks[bi].type === slot.type && (slot.repeat || used === 0) && !belongsLater(si, blocks[bi])) {
      slots[bi] = slot;
      bi++;
      used++;
    }
    const name = slot.label ? ` (${slot.label})` : "";
    if (!used && !slot.optional) {
      const where = bi < blocks.length ? `where block ${bi + 1} ("${blocks[bi].type}") is` : "at the end";
      problems.push(`missing a "${slot.type}" block${name} ${where}`);
      missing = true;
    } else if (used && slot.minRepeat && used < slot.minRepeat && !missing) {
      // after a missing block, the count of later slots is usually off for the same reason: report the cause only
      problems.push(`needs at least ${slot.minRepeat} "${slot.type}" blocks in a row${name}, has ${used}`);
    }
  }
  if (bi < blocks.length) problems.push(`block ${bi + 1} ("${blocks[bi].type}") doesn't fit the ${t.name} format here`);
  return { slots, problems };
}

/** Everything wrong with a post, given its template. */
export function postProblems(p: Post, t: PostTemplate | undefined): string[] {
  const e: string[] = [];
  if (!ID.test(p.id)) e.push(`id "${p.id}" must be lowercase letters, digits and dashes`);
  if (!t) return [...e, `unknown format "${p.templateId}"`];
  if (![1, 2, 3].includes(p.difficulty)) e.push("difficulty must be 1, 2 or 3");
  if (!Number.isInteger(p.version) || p.version < 1) e.push("version must be 1 or more");
  text(e, "hook", p.hook, LIMITS.hook);
  text(e, "summary", p.summary, LIMITS.summary);
  text(e, "takeaway", p.takeaway, LIMITS.takeaway);
  if (p.deeper !== undefined) text(e, "deeper", p.deeper, LIMITS.deeper);

  if (p.question) {
    const q = p.question;
    text(e, "quick check prompt", q.prompt, 300);
    text(e, "quick check explanation", q.why, 600);
    if (q.options.length < 2) e.push("quick check needs at least 2 options");
    if (new Set(q.options).size !== q.options.length) e.push("quick check has duplicate options");
    if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) e.push("quick check answer isn't one of the options");
  }

  if (p.source) {
    text(e, "source title", p.source.title, 200);
    if (!isHttps(p.source.url)) e.push("source must be an https link");
  } else if (t.requiresSource) e.push(`${t.name} posts must link their source`);
  if (p.blocks.some((b) => "showSource" in b && b.showSource) && !p.source) e.push("a block shows the source, but there is none");

  const { slots, problems } = matchTemplate(p.blocks, t);
  e.push(...problems);
  p.blocks.forEach((b, i) => e.push(...blockProblems(b, `block ${i + 1} (${b.type})`, slots[i])));
  // the summary slide shows the post's summary
  const summarySlot = slots[p.blocks.findIndex((b) => b.type === "summary")];
  if (typeof p.summary === "string") fitsSlide(e, "summary", p.summary, summarySlot);
  return e;
}

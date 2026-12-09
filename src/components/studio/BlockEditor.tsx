"use client";

import { useState } from "react";
import { SCENES } from "@/content/scenes";
import type { Block, BlockType, SceneId, TemplateSlot } from "@/content/types";

/** Names shown in the editor. */
export const BLOCK_NAME: Record<BlockType, string> = {
  summary: "Summary",
  takeaway: "Takeaway",
  text: "Text",
  list: "List",
  timeline: "Timeline",
  stats: "Numbers",
  code: "Code",
  compare: "Side by side",
  choice: "Choices",
  diagram: "Animated diagram",
  image: "Image",
  video: "Video",
};

/** A new, empty block for a template slot (with as many empty items as the slot needs). */
export function emptyBlock(slot: TemplateSlot): Block {
  const label = slot.label ?? BLOCK_NAME[slot.type];
  const n = Math.max(slot.minItems ?? 1, 1);
  const times = <T,>(make: () => T) => Array.from({ length: n }, make);
  switch (slot.type) {
    case "summary":
      return { type: "summary", label };
    case "takeaway":
      return { type: "takeaway" };
    case "text":
      return { type: "text", label, body: "" };
    case "list":
      return { type: "list", label, items: times(() => "") };
    case "timeline":
      return { type: "timeline", label, items: times(() => ({ time: "", event: "" })) };
    case "stats":
      return { type: "stats", label, items: times(() => ({ value: "", label: "" })) };
    case "code":
      return { type: "code", label, language: "", code: "" };
    case "compare":
      return { type: "compare", label, sides: Array.from({ length: Math.max(slot.minItems ?? 2, 2) }, () => ({ name: "", points: [""] })) };
    case "choice":
      return { type: "choice", label, options: Array.from({ length: Math.max(slot.minItems ?? 2, 2) }, () => ({ name: "", text: "" })) };
    case "diagram":
      return { type: "diagram", scene: "http-request", steps: Array.from({ length: SCENES["http-request"].steps }, () => "") };
    case "image":
      return { type: "image", src: "", alt: "" };
    case "video":
      return { type: "video", src: "", alt: "" };
  }
}

const input = "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1">
      <span className="text-xs font-medium text-muted">
        {label}
        {hint && <span className="font-normal opacity-70"> · {hint}</span>}
      </span>
      {children}
    </label>
  );
}

const parseLines = (v: string) =>
  v
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);

/**
 * Line numbers typed as "1, 2". Keeps the text as typed (so "1," stays while you type the next
 * number) and only takes the numbers from it. The text is reset only when the value changes from
 * outside (e.g. a post loads), never by comparing it with the text: a stored value the parser
 * would drop (0, -1) must not reset it on every render.
 */
function LineNumbersInput({ value, onChange }: { value: number[] | undefined; onChange: (v: number[] | undefined) => void }) {
  const key = (value ?? []).join(",");
  const [text, setText] = useState((value ?? []).join(", "));
  const [known, setKnown] = useState(key);
  if (key !== known) {
    setKnown(key);
    setText((value ?? []).join(", "));
  }
  return (
    <TextInput
      value={text}
      placeholder="e.g. 1, 2"
      onChange={(v) => {
        const nums = parseLines(v);
        setText(v);
        setKnown(nums.join(","));
        onChange(nums.length ? nums : undefined);
      }}
    />
  );
}

export function TextInput({ value, onChange, placeholder, mono }: { value: string; onChange: (v: string) => void; placeholder?: string; mono?: boolean }) {
  return <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${input} ${mono ? "font-mono" : ""}`} />;
}

export function TextArea({ value, onChange, rows = 3, placeholder, mono }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string; mono?: boolean }) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      rows={rows}
      placeholder={placeholder}
      spellCheck={!mono}
      className={`${input} resize-y leading-relaxed ${mono ? "font-mono text-[12.5px] whitespace-pre" : ""}`}
    />
  );
}

/** One entry per line. Empty lines are kept while typing and dropped when saving (see tidy). */
function Lines({ value, onChange, rows = 4, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows?: number; placeholder?: string }) {
  return <TextArea value={value.join("\n")} onChange={(v) => onChange(v.split("\n"))} rows={rows} placeholder={placeholder} />;
}

/** Rows of fields with add/remove, for timeline, numbers, sides and choices. */
function Rows<T>({ items, onChange, make, max, render }: { items: T[]; onChange: (v: T[]) => void; make: () => T; max?: number; render: (item: T, set: (v: T) => void) => React.ReactNode }) {
  return (
    <div className="grid gap-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className="grid min-w-0 flex-1 gap-2">{render(it, (v) => onChange(items.map((x, j) => (j === i ? v : x))))}</div>
          <button type="button" onClick={() => onChange(items.filter((_, j) => j !== i))} className="mt-1.5 rounded-lg px-2 py-1 text-muted hover:bg-surface-2 hover:text-bad" aria-label="Remove row">
            ✕
          </button>
        </div>
      ))}
      {(max === undefined || items.length < max) && (
        <button type="button" onClick={() => onChange([...items, make()])} className="justify-self-start rounded-lg border border-dashed border-line px-3 py-1 text-xs text-muted hover:text-fg">
          + Add
        </button>
      )}
    </div>
  );
}

function SourceToggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /> Show the source link on this slide
    </label>
  );
}

/** The form for one block. `slot` (from the template) gives item limits and help text. */
export function BlockFields({ block, slot, onChange }: { block: Block; slot?: TemplateSlot; onChange: (b: Block) => void }) {
  const items = slot?.minItems || slot?.maxItems ? `${slot.minItems ?? 1}–${slot.maxItems ?? "any"} items` : undefined;
  const label = "label" in block && (
    <Field label="Slide label">
      <TextInput value={block.label} onChange={(label) => onChange({ ...block, label })} />
    </Field>
  );
  switch (block.type) {
    case "summary":
      return (
        <div className="grid gap-3">
          {label}
          <p className="text-xs text-muted">Shows the post&apos;s summary (above).</p>
        </div>
      );
    case "takeaway":
      return <p className="text-xs text-muted">Shows the post&apos;s takeaway (above), big.</p>;
    case "text":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Text">
            <TextArea value={block.body} onChange={(body) => onChange({ ...block, body })} rows={4} />
          </Field>
          <SourceToggle checked={!!block.showSource} onChange={(v) => onChange({ ...block, showSource: v || undefined })} />
        </div>
      );
    case "list":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Items" hint={`one per line${items ? `, ${items}` : ""}`}>
            <Lines value={block.items} onChange={(v) => onChange({ ...block, items: v })} />
          </Field>
          <SourceToggle checked={!!block.showSource} onChange={(v) => onChange({ ...block, showSource: v || undefined })} />
        </div>
      );
    case "timeline":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Beats" hint={items}>
            <Rows
              items={block.items}
              max={slot?.maxItems}
              make={() => ({ time: "", event: "" })}
              onChange={(v) => onChange({ ...block, items: v })}
              render={(it, set) => (
                <div className="grid grid-cols-[7rem_1fr] gap-2">
                  <TextInput value={it.time} onChange={(time) => set({ ...it, time })} placeholder="~23:00" />
                  <TextInput value={it.event} onChange={(event) => set({ ...it, event })} placeholder="What happened" />
                </div>
              )}
            />
          </Field>
        </div>
      );
    case "stats":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Numbers" hint={items}>
            <Rows
              items={block.items}
              max={slot?.maxItems}
              make={() => ({ value: "", label: "" })}
              onChange={(v) => onChange({ ...block, items: v })}
              render={(it, set) => (
                <div className="grid grid-cols-[7rem_1fr] gap-2">
                  <TextInput value={it.value} onChange={(value) => set({ ...it, value })} placeholder="177 → 72" />
                  <TextInput value={it.label} onChange={(l) => set({ ...it, label: l })} placeholder="database nodes" />
                </div>
              )}
            />
          </Field>
        </div>
      );
    case "code":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Language" hint={'"text" for plain output or worked numbers'}>
            <TextInput value={block.language} onChange={(language) => onChange({ ...block, language })} placeholder="js" />
          </Field>
          <Field label="Code">
            <TextArea value={block.code} onChange={(code) => onChange({ ...block, code })} rows={8} mono />
          </Field>
          <Field label="Highlight lines" hint="e.g. 2, 3">
            <LineNumbersInput value={block.highlight} onChange={(highlight) => onChange({ ...block, highlight })} />
          </Field>
          <Field label="Note under the code" hint="optional">
            <TextArea value={block.note ?? ""} onChange={(note) => onChange({ ...block, note: note || undefined })} rows={2} />
          </Field>
        </div>
      );
    case "compare":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Sides" hint={items}>
            <Rows
              items={block.sides}
              max={3}
              make={() => ({ name: "", points: [""] })}
              onChange={(v) => onChange({ ...block, sides: v })}
              render={(side, set) => (
                <>
                  <TextInput value={side.name} onChange={(name) => set({ ...side, name })} placeholder="Name" />
                  <Lines value={side.points} onChange={(points) => set({ ...side, points })} rows={3} placeholder="Points, one per line" />
                </>
              )}
            />
          </Field>
        </div>
      );
    case "choice":
      return (
        <div className="grid gap-3">
          {label}
          <Field label="Choices" hint={items}>
            <Rows
              items={block.options}
              max={3}
              make={() => ({ name: "", text: "" })}
              onChange={(v) => onChange({ ...block, options: v })}
              render={(o, set) => (
                <>
                  <TextInput value={o.name} onChange={(name) => set({ ...o, name })} placeholder="Name" />
                  <TextArea value={o.text} onChange={(text) => set({ ...o, text })} rows={2} placeholder="Pick it when…" />
                </>
              )}
            />
          </Field>
        </div>
      );
    case "diagram": {
      const steps = SCENES[block.scene]?.steps ?? block.steps.length;
      return (
        <div className="grid gap-3">
          <Field label="Diagram">
            <select
              value={block.scene}
              onChange={(e) => {
                const scene = e.target.value as SceneId;
                const n = SCENES[scene].steps;
                onChange({ ...block, scene, steps: Array.from({ length: n }, (_, i) => block.steps[i] ?? "") });
              }}
              className={input}
            >
              {Object.entries(SCENES).map(([id, s]) => (
                <option key={id} value={id}>
                  {s.name} ({s.steps} steps)
                </option>
              ))}
            </select>
          </Field>
          {Array.from({ length: steps }, (_, i) => (
            <Field key={i} label={`Caption for step ${i + 1}`} hint="short">
              <TextInput value={block.steps[i] ?? ""} onChange={(v) => onChange({ ...block, steps: Array.from({ length: steps }, (_, j) => (j === i ? v : (block.steps[j] ?? ""))) })} />
            </Field>
          ))}
        </div>
      );
    }
    case "image":
    case "video":
      return (
        <div className="grid gap-3">
          <p className="text-xs text-muted">Uploads come with #27. For now, paste an https link to the file.</p>
          <Field label="File link">
            <TextInput value={block.src} onChange={(src) => onChange({ ...block, src })} placeholder="https://…" />
          </Field>
          <Field label="Description for screen readers">
            <TextInput value={block.alt} onChange={(alt) => onChange({ ...block, alt })} />
          </Field>
          {block.type === "image" ? (
            <Field label="Caption" hint="optional">
              <TextInput value={block.caption ?? ""} onChange={(caption) => onChange({ ...block, caption: caption || undefined })} />
            </Field>
          ) : (
            <Field label="Poster image link" hint="optional">
              <TextInput value={block.poster ?? ""} onChange={(poster) => onChange({ ...block, poster: poster || undefined })} />
            </Field>
          )}
        </div>
      );
  }
}

/** Drops empty lines and rows the editor keeps while typing, so saved posts are clean. */
export function tidyBlock(b: Block): Block {
  const filled = (s: string) => s.trim() !== "";
  switch (b.type) {
    case "list":
      return { ...b, items: b.items.filter(filled) };
    case "compare":
      return { ...b, sides: b.sides.map((s) => ({ ...s, points: s.points.filter(filled) })) };
    case "timeline":
      return { ...b, items: b.items.filter((x) => filled(x.time) || filled(x.event)) };
    case "stats":
      return { ...b, items: b.items.filter((x) => filled(x.value) || filled(x.label)) };
    default:
      return b;
  }
}

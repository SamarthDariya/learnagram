"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { slugify, type PostDraft } from "@/content/parsePost";
import { matchTemplate, postProblems } from "@/content/postRules";
import { levelLabel, TOPICS, topicById } from "@/content/topics";
import type { Block, Concept, CreatorCard, Difficulty, PostStatus, PostTemplate, PostView, QuickCheck, TopicId } from "@/content/types";
import { STATUS_LABEL, STATUS_STYLE, studio, type Loaded } from "./api";
import { BLOCK_NAME, BlockFields, emptyBlock, Field, TextArea, TextInput, tidyBlock } from "./BlockEditor";
import { Preview } from "./Preview";

/** Studio posts are LearnAgram's own until creator accounts exist (#12). */
const OFFICIAL: CreatorCard = { id: "learnagram", handle: "learnagram", name: "LearnAgram", kind: "official", verified: true };

const REASON: Record<string, string> = {
  wrong: "Wrong fact or number",
  diagram: "Diagram is wrong",
  quiz: "Quick-check answer is wrong",
  unclear: "Confusing",
  typo: "Typo",
};

type Notice = { kind: "ok" | "error"; text: string; problems?: string[] } | null;

/** After the first save the post has a real address; change it without reloading the editor. */
const toEditUrl = (id: string) => window.history.replaceState(null, "", `/studio/${encodeURIComponent(id)}`);

/** Removes what the editor keeps only while typing (empty lines and rows). */
const tidy = (d: PostDraft): PostDraft => ({ ...d, blocks: d.blocks.map(tidyBlock) });

const newDraft = (t: PostTemplate, c: Concept): PostDraft => ({
  id: c.id,
  conceptId: c.id,
  templateId: t.id,
  difficulty: 1,
  hook: "",
  summary: "",
  takeaway: "",
  // a repeated slot that needs several blocks (minRepeat) starts with that many
  blocks: t.slots.filter((s) => !s.optional).flatMap((s) => Array.from({ length: s.repeat ? Math.max(1, s.minRepeat ?? 1) : 1 }, () => emptyBlock(s))),
});

/** Where a new block for the template's slot number `slot` goes: after every block that fills an earlier
 *  or the same slot (the blocks are matched to slots the way postProblems does). */
function insertAt(blocks: Block[], slot: number, t: PostTemplate): number {
  const matched = matchTemplate(blocks, t).slots.map((s) => (s ? t.slots.indexOf(s) : -1));
  let at = blocks.length;
  for (let i = blocks.length - 1; i >= 0; i--) {
    if (matched[i] > slot) at = i;
    else break;
  }
  return at;
}

/** The "Add a slide" buttons: one per block type, or one per slot when a type fills several slots
 *  (e.g. an interview problem's estimate and its design slides). */
function addButtons(t: PostTemplate): { slot: number; label: string }[] {
  const count = (type: Block["type"]) => t.slots.filter((s) => s.type === type).length;
  const seen = new Set<Block["type"]>();
  return t.slots.flatMap((s, slot) => {
    if (count(s.type) > 1) return [{ slot, label: s.label ? `${BLOCK_NAME[s.type]}: ${s.label}` : BLOCK_NAME[s.type] }];
    if (seen.has(s.type)) return [];
    seen.add(s.type);
    return [{ slot, label: BLOCK_NAME[s.type] }];
  });
}

export function StudioEditor({ id }: { id?: string }) {
  const [templates, setTemplates] = useState<PostTemplate[] | null>(null);
  const [concepts, setConcepts] = useState<Concept[]>([]);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [draft, setDraft] = useState<PostDraft | null>(null);
  const [base, setBase] = useState<string | null>(null);
  const [status, setStatus] = useState<PostStatus>("draft");
  const [version, setVersion] = useState(1);
  const [saved, setSaved] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [focus, setFocus] = useState(0);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    studio.meta().then((r) => {
      if (!r.ok) return setLoadError(r.problems[0] ?? r.error);
      setTemplates(r.data.templates);
      setConcepts(r.data.concepts);
    });
    if (!id) return;
    studio.get(id).then((r) => {
      if (!r.ok) return setLoadError(r.status === 404 ? "No post with this id." : (r.problems[0] ?? r.error));
      const p = r.data.post;
      const d: PostDraft = { id: p.id, conceptId: p.conceptId, templateId: p.templateId, difficulty: p.difficulty, hook: p.hook, summary: p.summary, takeaway: p.takeaway, deeper: p.deeper, question: p.question, source: p.source, blocks: p.blocks };
      setLoaded(r.data);
      setDraft(d);
      setBase(r.data.updatedAt);
      setStatus(p.status);
      setVersion(p.version);
      setSaved(JSON.stringify(tidy(d)));
    });
  }, [id]);

  const clean = useMemo(() => (draft ? tidy(draft) : null), [draft]);
  const dirty = !!clean && JSON.stringify(clean) !== saved;

  // don't lose edits by closing the tab
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const template = templates?.find((t) => t.id === draft?.templateId);
  const concept = concepts.find((c) => c.id === draft?.conceptId);
  const problems = useMemo(
    () => (clean ? [...(concept ? [] : ["pick a concept"]), ...postProblems({ ...clean, creatorId: OFFICIAL.id, status: "published", version }, template)] : []),
    [clean, concept, template, version],
  );
  const view: PostView | null = useMemo(
    () =>
      clean && template
        ? {
            ...clean,
            version,
            format: { id: template.id, name: template.name, plural: template.plural, emoji: template.emoji, coverHint: template.coverHint },
            title: concept?.title || "Concept title",
            topic: concept?.topic ?? "backend",
            creator: OFFICIAL,
          }
        : null,
    [clean, template, concept, version],
  );

  if (loadError)
    return (
      <main className="mx-auto max-w-xl px-4 py-10">
        <p className="text-bad">{loadError}</p>
        <Link href="/studio" className="mt-4 inline-block text-sm text-muted underline">
          ← All posts
        </Link>
      </main>
    );
  if (!templates || (id && !draft)) return <p className="px-4 py-10 text-center text-muted">Loading…</p>;
  if (!draft || !clean)
    return (
      <Setup
        templates={templates}
        concepts={concepts}
        onConcept={(c) => setConcepts((cs) => [...cs, c].sort((a, b) => a.title.localeCompare(b.title)))}
        onStart={(t, c) => setDraft(newDraft(t, c))}
      />
    );

  const set = (patch: Partial<PostDraft>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const setBlock = (i: number, b: Block) => set({ blocks: draft.blocks.map((x, j) => (j === i ? b : x)) });
  const isNew = !base;
  const published = status === "published";

  const after = (r: { ok: true; data: { updatedAt: string } } | { ok: false; error: string; problems: string[] }, done: string, next?: Partial<{ status: PostStatus; version: number }>) => {
    if (!r.ok) {
      setNotice({ kind: "error", text: r.error === "not_ready" ? "Not ready to publish yet:" : r.error === "unchanged" ? "Nothing to publish:" : "Couldn't save:", problems: r.problems });
      return false;
    }
    setBase(r.data.updatedAt);
    setSaved(JSON.stringify(clean));
    if (next?.status) setStatus(next.status);
    if (next?.version) setVersion(next.version);
    setNotice({ kind: "ok", text: done });
    // refresh the versions and reports panels
    studio.get(clean.id).then((g) => g.ok && setLoaded(g.data));
    return true;
  };

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
    } finally {
      setBusy(false);
    }
  };

  const save = () =>
    run(async () => {
      if (isNew) {
        const r = await studio.create(clean);
        if (after(r, "Draft created.")) toEditUrl(clean.id);
      } else after(await studio.save(clean, base), "Draft saved.");
    });

  const publish = () =>
    run(async () => {
      let b = base;
      if (isNew) {
        const r = await studio.create(clean);
        if (!after(r, "Draft created.")) return;
        b = r.ok ? r.data.updatedAt : b;
        toEditUrl(clean.id);
      }
      const r = await studio.publish(clean, b!);
      after(r, r.ok ? `Published as version ${r.data.version}. Readers see it within about two minutes.` : "", r.ok ? { status: "published", version: r.data.version } : undefined);
    });

  const move = (to: PostStatus, done: string) => run(async () => void after(await studio.setStatus(draft.id, to, base!), done, { status: to }));

  const addBlock = (slot: number) => {
    if (!template) return;
    const at = insertAt(draft.blocks, slot, template);
    set({ blocks: [...draft.blocks.slice(0, at), emptyBlock(template.slots[slot]), ...draft.blocks.slice(at)] });
    setFocus(at + 1);
  };
  const slotOf = (b: Block) => template?.slots.find((s) => s.type === b.type && (!("label" in b) || !s.label || s.label === b.label)) ?? template?.slots.find((s) => s.type === b.type);
  const q = draft.question;
  const setQ = (patch: Partial<QuickCheck>) => set({ question: { ...(q ?? { prompt: "", options: ["", ""], answer: 0, why: "" }), ...patch } });

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <div className="grid min-w-0 content-start gap-5">
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/studio" className="text-sm text-muted hover:text-fg">
            ← Posts
          </Link>
          <span className={`rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[status]}`}>{isNew ? "New" : STATUS_LABEL[status]}</span>
          {!isNew && <span className="text-xs text-muted">v{version}</span>}
          {dirty && <span className="text-xs text-accent-2">Unsaved changes</span>}
        </div>
        <h1 className="text-2xl font-bold">
          {template?.emoji} {concept?.title ?? "New post"}
        </h1>

        <Section title="Post">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Post id" hint={isNew ? "can't change after saving" : "never changes"}>
              <TextInput value={draft.id} onChange={(v) => isNew && set({ id: slugify(v) || v.toLowerCase() })} mono />
            </Field>
            <Field label="Level">
              <select value={draft.difficulty} onChange={(e) => set({ difficulty: Number(e.target.value) as Difficulty })} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm">
                {[1, 2, 3].map((d) => (
                  <option key={d} value={d}>
                    {levelLabel(concept?.topic ?? "backend", d as Difficulty)}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Concept">
              <select value={draft.conceptId} onChange={(e) => set({ conceptId: e.target.value })} disabled={published} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm">
                {concepts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({topicById(c.topic)?.name})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Format">
              <input value={template ? `${template.emoji} ${template.name}` : draft.templateId} disabled className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-muted" />
            </Field>
          </div>
          <Field label="Hook" hint="the question or line on the cover">
            <TextInput value={draft.hook} onChange={(hook) => set({ hook })} />
          </Field>
          <Field label="Summary" hint="50–120 words; shown by the summary slide, the detail sheet and search">
            <TextArea value={draft.summary} onChange={(summary) => set({ summary })} rows={5} />
          </Field>
          <Field label="Takeaway" hint="one sentence">
            <TextInput value={draft.takeaway} onChange={(takeaway) => set({ takeaway })} />
          </Field>
          <Field label="Going deeper" hint='optional, shown in "Teach me more"'>
            <TextArea value={draft.deeper ?? ""} onChange={(v) => set({ deeper: v || undefined })} rows={3} />
          </Field>
          {(template?.requiresSource || draft.source) ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Source title" hint={template?.requiresSource ? "required for this format" : undefined}>
                <TextInput value={draft.source?.title ?? ""} onChange={(title) => set({ source: { url: draft.source?.url ?? "", title } })} />
              </Field>
              <Field label="Source link" hint="https">
                <TextInput value={draft.source?.url ?? ""} onChange={(url) => set({ source: { title: draft.source?.title ?? "", url } })} />
              </Field>
              {!template?.requiresSource && (
                <button type="button" onClick={() => set({ source: undefined, blocks: draft.blocks.map((b) => ("showSource" in b ? { ...b, showSource: undefined } : b)) })} className="justify-self-start text-xs text-muted underline">
                  Remove source
                </button>
              )}
            </div>
          ) : (
            <button type="button" onClick={() => set({ source: { title: "", url: "" } })} className="justify-self-start text-xs text-muted underline">
              + Add a source
            </button>
          )}
        </Section>

        <Section title="Slides">
          <p className="-mt-2 text-xs text-muted">The cover comes first, then these, then the quick check. Click a slide to see it in the preview.</p>
          {draft.blocks.map((b, i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-4" onFocusCapture={() => setFocus(i + 1)} onClick={() => setFocus(i + 1)}>
              <div className="mb-3 flex items-center gap-2">
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-muted tabular-nums">{i + 2}</span>
                <span className="text-sm font-semibold">{BLOCK_NAME[b.type]}</span>
                {slotOf(b)?.hint && <span className="truncate text-xs text-muted">· {slotOf(b)?.hint}</span>}
                <span className="ml-auto flex gap-1">
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => set({ blocks: swap(draft.blocks, i, i - 1) })}>
                    ↑
                  </IconBtn>
                  <IconBtn label="Move down" disabled={i === draft.blocks.length - 1} onClick={() => set({ blocks: swap(draft.blocks, i, i + 1) })}>
                    ↓
                  </IconBtn>
                  <IconBtn label="Remove slide" onClick={() => set({ blocks: draft.blocks.filter((_, j) => j !== i) })}>
                    ✕
                  </IconBtn>
                </span>
              </div>
              <BlockFields block={b} slot={slotOf(b)} onChange={(nb) => setBlock(i, nb)} />
            </div>
          ))}
          {template && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted">Add a slide:</span>
              {addButtons(template).map(({ slot, label }) => (
                <button key={slot} type="button" onClick={() => addBlock(slot)} className="rounded-full border border-dashed border-line px-3 py-1 text-xs text-muted hover:text-fg">
                  + {label}
                </button>
              ))}
            </div>
          )}
        </Section>

        <Section title="Quick check">
          {q ? (
            <>
              <Field label="Question">
                <TextInput value={q.prompt} onChange={(prompt) => setQ({ prompt })} />
              </Field>
              <div className="grid gap-2">
                <span className="text-xs font-medium text-muted">Options · pick the right one</span>
                {q.options.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="radio" name="answer" checked={q.answer === i} onChange={() => setQ({ answer: i })} aria-label={`Option ${i + 1} is correct`} />
                    <div className="flex-1">
                      <TextInput value={o} onChange={(v) => setQ({ options: q.options.map((x, j) => (j === i ? v : x)) })} />
                    </div>
                    <IconBtn label="Remove option" disabled={q.options.length <= 2} onClick={() => setQ({ options: q.options.filter((_, j) => j !== i), answer: q.answer > i ? q.answer - 1 : q.answer === i ? 0 : q.answer })}>
                      ✕
                    </IconBtn>
                  </div>
                ))}
                {q.options.length < 5 && (
                  <button type="button" onClick={() => setQ({ options: [...q.options, ""] })} className="justify-self-start rounded-lg border border-dashed border-line px-3 py-1 text-xs text-muted hover:text-fg">
                    + Add option
                  </button>
                )}
              </div>
              <Field label="Why" hint="shown after answering">
                <TextArea value={q.why} onChange={(why) => setQ({ why })} rows={2} />
              </Field>
              <button type="button" onClick={() => set({ question: undefined })} className="justify-self-start text-xs text-muted underline">
                Remove quick check
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setQ({})} className="justify-self-start text-sm text-muted underline">
              + Add a quick check
            </button>
          )}
        </Section>

        {/* actions */}
        <div className="sticky bottom-0 z-10 -mx-4 grid gap-2 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur" style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}>
          {notice && (
            <div className={`text-sm ${notice.kind === "ok" ? "text-good" : "text-bad"}`} role="status">
              {notice.text}
              {notice.problems && notice.problems.length > 0 && (
                <ul className="mt-1 list-disc pl-5 text-xs">
                  {notice.problems.slice(0, 8).map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {!published && (
              <Btn onClick={save} disabled={busy || (!dirty && !isNew)}>
                {isNew ? "Save draft" : dirty ? "Save draft" : "Saved"}
              </Btn>
            )}
            {status !== "rejected" && (
              <Btn primary onClick={publish} disabled={busy || problems.length > 0 || (published && !dirty)} title={problems.length ? "Fix the problems listed first" : undefined}>
                {published ? "Publish update" : "Publish"}
              </Btn>
            )}
            {!isNew && status === "draft" && (
              <Btn onClick={() => move("in_review", "Marked ready for review.")} disabled={busy || dirty}>
                Ready for review
              </Btn>
            )}
            {!isNew && (status === "in_review" || status === "rejected") && (
              <Btn onClick={() => move("draft", "Back to draft.")} disabled={busy || dirty}>
                Back to draft
              </Btn>
            )}
            {!isNew && (status === "draft" || status === "in_review") && (
              <Btn onClick={() => move("rejected", "Rejected.")} disabled={busy || dirty}>
                Reject
              </Btn>
            )}
            {published && (
              <Btn onClick={() => move("draft", "Unpublished. Readers stop seeing it within about two minutes.")} disabled={busy || dirty}>
                Unpublish
              </Btn>
            )}
          </div>
        </div>
      </div>

      <aside className="grid content-start gap-5 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto">
        {view && <Preview view={view} focus={focus} />}
        {view?.deeper && (
          <Section title="Teach me more (Going deeper)">
            <p className="max-h-80 overflow-y-auto text-sm leading-relaxed whitespace-pre-line">{view.deeper}</p>
          </Section>
        )}
        <Section title={problems.length ? `To fix before publishing (${problems.length})` : "Checks"}>
          {problems.length ? (
            <ul className="grid gap-1 text-xs text-bad">
              {problems.map((p, i) => (
                <li key={i}>• {p}</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-good">✓ Ready to publish</p>
          )}
        </Section>
        {loaded && (
          <Section title={`Mistake reports (${loaded.reports.length})`}>
            {loaded.reports.length ? (
              <ul className="grid gap-1.5 text-xs">
                {loaded.reports.map((r, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-muted tabular-nums">{r.at.slice(0, 10)}</span>
                    <span className="flex-1">
                      {REASON[r.reason] ?? r.reason}
                      {r.slide && <span className="text-muted"> · on {r.slide}</span>}
                    </span>
                    <span className={r.v === version ? "text-bad" : "text-muted"} title={r.v === version ? "About the live version" : "About an older version"}>
                      v{r.v ?? "?"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">None yet.</p>
            )}
          </Section>
        )}
        {loaded && loaded.versions.length > 0 && (
          <Section title="Published versions">
            <ul className="grid gap-1 text-xs text-muted">
              {loaded.versions.map((v) => (
                <li key={v.version}>
                  v{v.version} · {v.createdAt.slice(0, 10)} · {v.publishedBy ?? "from the content files"}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </aside>
    </main>
  );
}

/** New post: pick a format and a concept (or create the concept). */
function Setup({ templates, concepts, onConcept, onStart }: { templates: PostTemplate[]; concepts: Concept[]; onConcept: (c: Concept) => void; onStart: (t: PostTemplate, c: Concept) => void }) {
  const [templateId, setTemplateId] = useState(templates.find((t) => t.id === "concept")?.id ?? templates[0]?.id);
  const [conceptId, setConceptId] = useState("");
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState<TopicId>("backend");
  const [error, setError] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const t = templates.find((x) => x.id === templateId);
  const c = concepts.find((x) => x.id === conceptId);
  const shown = concepts.filter((x) => !q.trim() || x.title.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 50);

  const create = async () => {
    setBusy(true);
    const r = await studio.createConcept({ id: slugify(title), title: title.trim(), topic });
    setBusy(false);
    if (!r.ok) return setError(r.problems.length ? r.problems : [r.error]);
    onConcept(r.data.concept);
    setConceptId(r.data.concept.id);
    setCreating(false);
    setError([]);
  };

  return (
    <main className="mx-auto grid max-w-3xl gap-6 px-4 py-6">
      <Link href="/studio" className="text-sm text-muted hover:text-fg">
        ← Posts
      </Link>
      <h1 className="text-2xl font-bold">New post</h1>
      <Section title="1. Format">
        <div className="grid gap-2 sm:grid-cols-2">
          {templates.map((x) => (
            <button
              key={x.id}
              type="button"
              onClick={() => setTemplateId(x.id)}
              aria-pressed={templateId === x.id}
              className={`rounded-2xl border p-3 text-left ${templateId === x.id ? "border-accent bg-accent/10" : "border-line bg-surface"}`}
            >
              <span className="font-semibold">
                {x.emoji} {x.name}
              </span>
              <span className="block text-xs text-muted">
                {x.coverHint} · {x.slots.map((s) => BLOCK_NAME[s.type]).join(" → ")}
              </span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="2. Concept">
        <p className="-mt-2 text-xs text-muted">The syllabus idea this post explains. Progress and reviews are per concept.</p>
        {!creating ? (
          <>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search concepts" className="rounded-lg border border-line bg-bg px-3 py-2 text-sm" />
            <div className="grid max-h-64 gap-1 overflow-y-auto">
              {shown.map((x) => (
                <button key={x.id} type="button" onClick={() => setConceptId(x.id)} className={`rounded-lg px-3 py-2 text-left text-sm ${conceptId === x.id ? "bg-accent/15" : "hover:bg-surface-2"}`}>
                  {topicById(x.topic)?.emoji} {x.title} <span className="text-xs text-muted">· {x.id}</span>
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setCreating(true)} className="justify-self-start text-sm text-accent underline">
              + New concept
            </button>
          </>
        ) : (
          <div className="grid gap-3">
            <Field label="Title" hint={title ? `id: ${slugify(title)}` : undefined}>
              <TextInput value={title} onChange={setTitle} placeholder="Cache stampede" />
            </Field>
            <Field label="Topic">
              <select value={topic} onChange={(e) => setTopic(e.target.value as TopicId)} className="rounded-lg border border-line bg-bg px-3 py-2 text-sm">
                {TOPICS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.emoji} {x.name} ({x.track})
                  </option>
                ))}
              </select>
            </Field>
            {error.length > 0 && <p className="text-xs text-bad">{error.join(" · ")}</p>}
            <div className="flex gap-2">
              <Btn primary onClick={create} disabled={busy || !title.trim()}>
                Create concept
              </Btn>
              <Btn onClick={() => setCreating(false)}>Cancel</Btn>
            </div>
          </div>
        )}
      </Section>
      <Btn primary onClick={() => t && c && onStart(t, c)} disabled={!t || !c}>
        Start writing{c ? `: ${c.title}` : ""}
      </Btn>
    </main>
  );
}

function swap<T>(a: T[], i: number, j: number): T[] {
  const b = [...a];
  [b[i], b[j]] = [b[j], b[i]];
  return b;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-3">
      <h2 className="text-sm font-semibold tracking-wider text-muted uppercase">{title}</h2>
      {children}
    </section>
  );
}

function Btn({ children, onClick, disabled, primary, title }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`rounded-full px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${primary ? "brand-gradient text-white" : "border border-line bg-surface hover:bg-surface-2"}`}
    >
      {children}
    </button>
  );
}

function IconBtn({ children, onClick, disabled, label }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="rounded-lg px-2 py-1 text-sm text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-30"
    >
      {children}
    </button>
  );
}

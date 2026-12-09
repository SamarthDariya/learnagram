"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { topicById } from "@/content/topics";
import type { PostStatus } from "@/content/types";
import { STATUS_LABEL, STATUS_STYLE, studio, type BulkPublishResult, type ListItem } from "./api";

/** Posts that can be published from the list: drafts and posts ready for review. */
const publishable = (p: ListItem) => p.status === "draft" || p.status === "in_review";

const FILTERS: (PostStatus | "all" | "reported")[] = ["all", "draft", "in_review", "published", "rejected", "reported"];
const filterLabel = (f: (typeof FILTERS)[number]) => (f === "all" ? "All" : f === "reported" ? "Reported" : STATUS_LABEL[f]);

/** Every post, whatever its status: search, filter, open to edit. */
export function StudioList() {
  const [posts, setPosts] = useState<ListItem[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [format, setFormat] = useState("all");

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ published: number; failed: Extract<BulkPublishResult, { ok: false }>[] } | null>(null);

  const load = () => studio.list().then((r) => (r.ok ? setPosts(r.data.posts) : setError(r.problems[0] ?? r.error)));
  useEffect(() => {
    load();
  }, []);

  const formats = useMemo(() => [...new Set((posts ?? []).map((p) => p.templateId))].sort(), [posts]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (posts ?? []).filter(
      (p) =>
        (filter === "all" || (filter === "reported" ? p.reports > 0 : p.status === filter)) &&
        (format === "all" || p.templateId === format) &&
        (!needle || `${p.id} ${p.title} ${p.hook}`.toLowerCase().includes(needle)),
    );
  }, [posts, q, filter, format]);
  const selectable = shown.filter(publishable);
  // only what's visible and publishable now counts: posts hidden by a filter, or published since,
  // are never sent, even if they were ticked earlier
  const chosen = selectable.filter((p) => selected.has(p.id));
  const allShownSelected = selectable.length > 0 && chosen.length === selectable.length;
  const toggle = (id: string) =>
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const toggleAll = () =>
    setSelected((cur) => {
      const next = new Set(cur);
      for (const p of selectable) {
        if (allShownSelected) next.delete(p.id);
        else next.add(p.id);
      }
      return next;
    });

  const publishSelected = async () => {
    const items = chosen.map((p) => ({ id: p.id, base: p.updatedAt }));
    if (!items.length) return setConfirming(false);
    setBusy(true);
    const r = await studio.publishMany(items);
    setBusy(false);
    setConfirming(false);
    if (!r.ok) {
      // some posts may have gone live before the failure: show what the server has now
      load();
      return setOutcome({ published: 0, failed: [{ id: "", ok: false, problems: r.problems.length ? r.problems : [r.error] }] });
    }
    const failed = r.data.results.filter((x): x is Extract<BulkPublishResult, { ok: false }> => !x.ok);
    setOutcome({ published: r.data.results.length - failed.length, failed });
    setSelected(new Set(failed.map((x) => x.id)));
    load();
  };

  const count = (f: (typeof FILTERS)[number]) => (posts ?? []).filter((p) => (f === "all" ? true : f === "reported" ? p.reports > 0 : p.status === f)).length;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Posts</h1>
        <Link href="/studio/import" className="ml-auto rounded-full border border-line px-4 py-2 text-sm font-semibold hover:bg-surface-2">
          Import
        </Link>
        <Link href="/studio/new" className="brand-gradient rounded-full px-4 py-2 text-sm font-semibold text-white">
          + New post
        </Link>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title, id or hook"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
        />
        <select value={format} onChange={(e) => setFormat(e.target.value)} className="rounded-xl border border-line bg-surface px-3 py-2 text-sm" aria-label="Format">
          <option value="all">All formats</option>
          {formats.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>
      <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
        {FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            aria-pressed={filter === f}
            className={`shrink-0 rounded-full border px-3 py-1.5 text-sm ${filter === f ? "border-accent bg-accent/15 text-fg" : "border-line text-muted"}`}
          >
            {filterLabel(f)} <span className="tabular-nums opacity-70">{count(f)}</span>
          </button>
        ))}
      </div>

      {error && <p className="mt-6 text-bad">{error}</p>}
      {!posts && !error && <p className="mt-6 text-muted">Loading…</p>}
      {posts && (
        <ul className="mt-4 divide-y divide-line overflow-hidden rounded-2xl border border-line">
          {selectable.length > 0 && (
            <li className="flex items-center gap-3 bg-surface-2 px-4 py-2 text-sm">
              <input type="checkbox" checked={allShownSelected} onChange={toggleAll} className="h-4 w-4 accent-[var(--accent)]" aria-label="Select all drafts shown" />
              <span className="text-muted">
                Select all {selectable.length} draft{selectable.length === 1 ? "" : "s"} shown
              </span>
            </li>
          )}
          {shown.map((p) => (
            <li key={p.id} className="flex items-center bg-surface">
              <span className="flex w-11 shrink-0 justify-center self-stretch">
                {publishable(p) && (
                  <input
                    type="checkbox"
                    checked={selected.has(p.id)}
                    onChange={() => toggle(p.id)}
                    className="h-4 w-4 self-center accent-[var(--accent)]"
                    aria-label={`Select ${p.title}`}
                  />
                )}
              </span>
              <Link href={`/studio/${encodeURIComponent(p.id)}`} className="flex min-w-0 flex-1 items-center gap-3 py-3 pr-4 hover:bg-surface-2">
                <span className="text-lg" aria-hidden>
                  {topicById(p.topic)?.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{p.title}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.templateId} · v{p.version} · {p.id}
                  </span>
                </span>
                {p.reports > 0 && (
                  <span className="rounded-full bg-bad/20 px-2 py-0.5 text-xs text-bad" title="Mistake reports in the last 30 days">
                    ⚑ {p.reports}
                  </span>
                )}
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${STATUS_STYLE[p.status]}`}>{STATUS_LABEL[p.status]}</span>
              </Link>
            </li>
          ))}
          {!shown.length && <li className="bg-surface px-4 py-6 text-center text-muted">No posts match.</li>}
        </ul>
      )}

      {outcome && (
        <div className="mt-4 rounded-xl border border-line bg-surface p-3 text-sm" role="status">
          {outcome.published > 0 && (
            <p className="text-good">
              Published {outcome.published} post{outcome.published === 1 ? "" : "s"}. Readers see {outcome.published === 1 ? "it" : "them"} within about a minute.
            </p>
          )}
          {outcome.failed.length > 0 && (
            <>
              <p className="mt-1 font-semibold text-bad">
                {outcome.failed.length} not published{outcome.failed.some((f) => f.id) ? " (still selected): open each to fix it" : ""}:
              </p>
              <ul className="mt-1 list-disc pl-5 text-xs">
                {outcome.failed.map((f, i) => (
                  <li key={f.id || i}>
                    {f.id && <span className="font-mono">{f.id}</span>}
                    {f.id && ": "}
                    {f.problems.slice(0, 3).join("; ")}
                    {f.problems.length > 3 && ` (+${f.problems.length - 3} more)`}
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" onClick={() => setOutcome(null)} className="mt-2 text-xs text-muted underline underline-offset-2">
            Dismiss
          </button>
        </div>
      )}

      {chosen.length > 0 && (
        <div
          className="sticky bottom-0 z-10 -mx-4 mt-4 flex flex-wrap items-center gap-2 border-t border-line bg-bg/95 px-4 py-3 backdrop-blur"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <span className="text-sm">{chosen.length} selected</span>
          {confirming ? (
            <>
              <button type="button" onClick={publishSelected} disabled={busy} className="brand-gradient ml-auto rounded-full px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
                {busy ? "Publishing…" : `Yes, publish ${chosen.length}`}
              </button>
              <button type="button" onClick={() => setConfirming(false)} disabled={busy} className="rounded-full border border-line px-4 py-2 text-sm">
                Cancel
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => setSelected(new Set())} className="ml-auto rounded-full border border-line px-4 py-2 text-sm">
                Clear
              </button>
              <button type="button" onClick={() => setConfirming(true)} className="brand-gradient rounded-full px-4 py-2 text-sm font-semibold text-white">
                Publish selected
              </button>
            </>
          )}
        </div>
      )}
    </main>
  );
}

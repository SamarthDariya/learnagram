"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { topicById } from "@/content/topics";
import type { PostStatus } from "@/content/types";
import { STATUS_LABEL, STATUS_STYLE, studio, type ListItem } from "./api";

const FILTERS: (PostStatus | "all" | "reported")[] = ["all", "draft", "in_review", "published", "rejected", "reported"];
const filterLabel = (f: (typeof FILTERS)[number]) => (f === "all" ? "All" : f === "reported" ? "Reported" : STATUS_LABEL[f]);

/** Every post, whatever its status: search, filter, open to edit. */
export function StudioList() {
  const [posts, setPosts] = useState<ListItem[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [format, setFormat] = useState("all");

  useEffect(() => {
    studio.list().then((r) => (r.ok ? setPosts(r.data.posts) : setError(r.problems[0] ?? r.error)));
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
          {shown.map((p) => (
            <li key={p.id}>
              <Link href={`/studio/${encodeURIComponent(p.id)}`} className="flex items-center gap-3 bg-surface px-4 py-3 hover:bg-surface-2">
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
    </main>
  );
}

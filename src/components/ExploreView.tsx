"use client";

import { useEffect, useState } from "react";
import { PATHS, topicById, topicsIn, trackById, trackOfTopic } from "@/content/topics";
import type { PathCard, TopicId } from "@/content/types";
import type { FeedMode } from "@/lib/feed";
import { searchPosts, type SearchHit } from "@/lib/content";
import { openedPaths, pathToContinue } from "@/lib/openedPaths";
import { useStore } from "@/lib/store";
import { SearchIcon } from "./icons";
import { useSummary } from "./useSummary";
import { TOPIC_COLOR } from "./topicStyle";


/** wait this long after the last keystroke before searching */
const SEARCH_DELAY_MS = 250;

export function ExploreView({
  active,
  onTopic,
  onPath,
  onFormat,
  onOpenConcept,
}: {
  active: boolean;
  onTopic: (t: TopicId) => void;
  onPath: (mode: Extract<FeedMode, { kind: "path" }>) => void;
  onFormat: (formatId: string) => void;
  onOpenConcept: (id: string) => void;
}) {
  const { state } = useStore();
  const [q, setQ] = useState("");

  const summary = useSummary(active);
  // read on every render: opening a path always leaves this screen, and coming back renders it again
  const current = summary?.pathList && pathToContinue(summary.pathList, summary.paths, openedPaths());
  const openPath = (p: PathCard) => onPath({ kind: "path", pathId: p.id, name: p.name, postIds: p.postIds });
  const term = q.trim();
  /** results for `key` (track + term), so stale answers are never shown for a newer search */
  const [found, setFound] = useState<{ key: string; hits: SearchHit[] | "error" } | null>(null);
  const key = `${state.track}:${term}`;
  useEffect(() => {
    if (!term) return;
    let live = true;
    const t = setTimeout(() => {
      searchPosts(state.track, term)
        .then((hits) => live && setFound({ key, hits }))
        .catch(() => live && setFound({ key, hits: "error" }));
    }, SEARCH_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [key, term, state.track]);
  const results = found?.key === key ? found.hits : null;

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pt-4 pb-6">
      <div className="mx-auto max-w-xl">
        <label className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3 focus-within:border-accent">
          <SearchIcon className="h-5 w-5 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={trackById(state.track).searchHint}
            className="w-full bg-transparent text-base outline-none placeholder:text-muted"
            type="search"
            enterKeyHint="search"
          />
        </label>

        {q.trim() ? (
          <div className="mt-4 grid gap-2">
            {results === null && <p className="py-8 text-center text-muted">Searching…</p>}
            {results === "error" && <p className="py-8 text-center text-muted">Search needs a connection. Try again when you&apos;re online.</p>}
            {results?.length === 0 && <p className="py-8 text-center text-muted">Nothing matches “{q}” yet.</p>}
            {Array.isArray(results) && results.map((c) => (
              <button key={c.id} onClick={() => onOpenConcept(c.id)} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
                <p className="text-xs font-semibold" style={{ color: TOPIC_COLOR[c.topic] }}>
                  {topicById(c.topic)?.name}
                </p>
                <p className="font-semibold">{c.title}</p>
                <p className="line-clamp-1 text-sm text-muted">{c.hook}</p>
              </button>
            ))}
          </div>
        ) : (
          <>
            {summary && current && (
              <button onClick={() => openPath(current)} className="mt-5 w-full rounded-2xl border border-accent bg-accent/15 p-4 text-left">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-accent">Continue</p>
                    <p className="mt-0.5 font-semibold">{current.name}</p>
                    <p className="mt-0.5 text-sm text-muted tabular-nums">
                      {summary.paths[current.id].done} of {summary.paths[current.id].total} done
                    </p>
                  </div>
                  <span className="brand-gradient shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-white" aria-hidden>
                    Resume
                  </span>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
                  <div className="brand-gradient h-full rounded-full" style={{ width: `${(summary.paths[current.id].done / summary.paths[current.id].total) * 100}%` }} />
                </div>
              </button>
            )}

            {/* story formats, shown once the track has any */}
            {summary?.formats?.some((f) => f.id !== "concept") && (
              <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4">
                {summary.formats.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => onFormat(f.id)}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-2 text-sm hover:border-accent"
                  >
                    <span>{f.emoji}</span>
                    <span className="font-medium">{f.plural}</span>
                    <span className="text-xs text-muted tabular-nums">{f.count}</span>
                  </button>
                ))}
              </div>
            )}

            <h2 className="mt-6 mb-3 text-lg font-bold">Learning paths</h2>
            <div className="grid gap-3">
              {(summary?.pathList ?? PATHS.filter((p) => trackOfTopic(p.topic) === state.track)).map((p) => {
                // Counts come from the server: it maps the path's published posts to their concepts, which the
                // phone can't do on its own (a post id isn't a concept id, and unpublished posts don't count).
                // Until they arrive, show a neutral placeholder rather than an empty bar that reads as 0.
                const counts = summary?.paths[p.id];
                return (
                  <button key={p.id} onClick={() => openPath(p)} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold">{p.name}</p>
                      <span className="text-xs text-muted tabular-nums">{counts ? `${counts.done}/${counts.total}` : "\u00a0"}</span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{p.description}</p>
                    <div className={`mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2${counts ? "" : " animate-pulse"}`}>
                      {counts && (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${counts.total ? (counts.done / counts.total) * 100 : 0}%`, background: TOPIC_COLOR[p.topic] }}
                        />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            <h2 className="mt-8 mb-3 text-lg font-bold">Topics</h2>
            <div className="grid grid-cols-2 gap-3">
              {topicsIn(state.track).map((t) => {
                const count = summary?.topics[t.id]?.total;
                return (
                  <button
                    key={t.id}
                    onClick={() => onTopic(t.id)}
                    className="rounded-2xl border border-line p-4 text-left hover:border-accent"
                    style={{ background: `linear-gradient(160deg, ${TOPIC_COLOR[t.id]}22, transparent 70%)` }}
                  >
                    <div className="text-2xl">{t.emoji}</div>
                    <p className="mt-2 font-semibold">{t.name}</p>
                    <p className="text-xs text-muted">{count === undefined ? "\u00a0" : `${count} concepts`}</p>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

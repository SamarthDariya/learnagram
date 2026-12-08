"use client";

import { useEffect, useState } from "react";
import { PATHS, topicById, topicsIn, trackOfTopic } from "@/content/topics";
import type { PostFormat, TopicId } from "@/content/types";
import { searchPosts, type SearchHit } from "@/lib/content";
import { FORMAT_LABEL } from "@/lib/slides";
import { useStore } from "@/lib/store";
import { SearchIcon } from "./icons";
import { useSummary } from "./useSummary";
import { TOPIC_COLOR } from "./topicStyle";

const FORMATS: PostFormat[] = ["incident", "case-study", "spot-the-bug", "versus", "concept"];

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
  onPath: (id: string) => void;
  onFormat: (f: PostFormat) => void;
  onOpenConcept: (id: string) => void;
}) {
  const { state } = useStore();
  const [q, setQ] = useState("");

  const summary = useSummary(active);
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
            placeholder={state.track === "jee" ? "Search, like Gauss or capacitor" : "Search concepts or topics, like caching"}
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
            {/* story formats, shown once the track has any */}
            {summary && Object.keys(summary.formats ?? {}).some((f) => f !== "concept") && (
              <div className="no-scrollbar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4">
                {FORMATS.filter((f) => summary.formats?.[f]).map((f) => (
                  <button
                    key={f}
                    onClick={() => onFormat(f)}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-2 text-sm hover:border-accent"
                  >
                    <span>{FORMAT_LABEL[f].emoji}</span>
                    <span className="font-medium">{FORMAT_LABEL[f].plural}</span>
                    <span className="text-xs text-muted tabular-nums">{summary.formats[f]}</span>
                  </button>
                ))}
              </div>
            )}

            <h2 className="mt-6 mb-3 text-lg font-bold">Learning paths</h2>
            <div className="grid gap-3">
              {PATHS.filter((p) => trackOfTopic(p.topic) === state.track).map((p) => {
                // counts come from the server (posts → concepts); the bar stays empty until they arrive
                const { done, total } = summary?.paths[p.id] ?? { done: 0, total: p.postIds.length };
                return (
                  <button key={p.id} onClick={() => onPath(p.id)} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold">{p.name}</p>
                      <span className="text-xs text-muted tabular-nums">
                        {done}/{total}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{p.description}</p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full" style={{ width: `${total ? (done / total) * 100 : 0}%`, background: TOPIC_COLOR[p.topic] }} />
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

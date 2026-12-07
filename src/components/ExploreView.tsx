"use client";

import { useMemo, useState } from "react";
import { CONCEPTS } from "@/content/concepts";
import { PATHS, topicById, topicsIn, trackOfTopic } from "@/content/topics";
import type { TopicId } from "@/content/types";
import { useStore } from "@/lib/store";
import { SearchIcon } from "./icons";
import { TOPIC_COLOR } from "./topicStyle";

export function ExploreView({
  onTopic,
  onPath,
  onOpenConcept,
}: {
  onTopic: (t: TopicId) => void;
  onPath: (id: string) => void;
  onOpenConcept: (id: string) => void;
}) {
  const { state } = useStore();
  const [q, setQ] = useState("");

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    return CONCEPTS.filter((c) => trackOfTopic(c.topic) === state.track).filter((c) =>
      [c.title, c.hook, c.explanation, topicById(c.topic)?.name ?? ""].some((s) => s.toLowerCase().includes(term)),
    ).sort((a, b) => Number(!a.title.toLowerCase().includes(term)) - Number(!b.title.toLowerCase().includes(term)));
  }, [q, state.track]);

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
            {results.length === 0 && <p className="py-8 text-center text-muted">No concepts match “{q}” yet.</p>}
            {results.map((c) => (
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
            <h2 className="mt-6 mb-3 text-lg font-bold">Learning paths</h2>
            <div className="grid gap-3">
              {PATHS.filter((p) => trackOfTopic(p.topic) === state.track).map((p) => {
                const done = p.conceptIds.filter((id) => state.progress[id]).length;
                return (
                  <button key={p.id} onClick={() => onPath(p.id)} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-semibold">{p.name}</p>
                      <span className="text-xs text-muted tabular-nums">
                        {done}/{p.conceptIds.length}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted">{p.description}</p>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
                      <div className="h-full rounded-full" style={{ width: `${(done / p.conceptIds.length) * 100}%`, background: TOPIC_COLOR[p.topic] }} />
                    </div>
                  </button>
                );
              })}
            </div>

            <h2 className="mt-8 mb-3 text-lg font-bold">Topics</h2>
            <div className="grid grid-cols-2 gap-3">
              {topicsIn(state.track).map((t) => {
                const count = CONCEPTS.filter((c) => c.topic === t.id).length;
                return (
                  <button
                    key={t.id}
                    onClick={() => onTopic(t.id)}
                    className="rounded-2xl border border-line p-4 text-left hover:border-accent"
                    style={{ background: `linear-gradient(160deg, ${TOPIC_COLOR[t.id]}22, transparent 70%)` }}
                  >
                    <div className="text-2xl">{t.emoji}</div>
                    <p className="mt-2 font-semibold">{t.name}</p>
                    <p className="text-xs text-muted">{count} concepts</p>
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

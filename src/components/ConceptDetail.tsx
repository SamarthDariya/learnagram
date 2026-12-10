"use client";

import { topicById } from "@/content/topics";
import type { PostView } from "@/content/types";
import { usePosts } from "@/lib/content";
import { safeLink } from "@/lib/urls";
import { useStore } from "@/lib/store";
import { BookmarkIcon } from "./icons";
import { QuickCheck } from "./QuickCheck";
import { TOPIC_COLOR } from "./topicStyle";

/** Expanded view used by "Teach me more", Saved and Search. */
export function ConceptDetail({ concept, onOpen }: { concept: PostView; onOpen: (id: string) => void }) {
  const { state, toggleBookmark, recordAnswer } = useStore();
  const bookmarked = state.bookmarks.includes(concept.id);
  const color = TOPIC_COLOR[concept.topic];
  // Only titles are shown, but posts are small and this also caches them for when they're tapped.
  const prereqIds = concept.prerequisites ?? [];
  const { posts: links } = usePosts([...prereqIds, ...(concept.related ?? [])]);
  const prereqs = links.filter((c) => prereqIds.includes(c.id));
  const related = links.filter((c) => !prereqIds.includes(c.id));

  const lastCode = concept.blocks.findLast((b) => b.type === "code");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold" style={{ color }}>
            {topicById(concept.topic)?.emoji} {topicById(concept.topic)?.name}
          </p>
          <h3 className="mt-1 text-xl font-bold">{concept.hook}</h3>
        </div>
        <button
          onClick={() => toggleBookmark(concept.id)}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? "Remove bookmark" : "Bookmark"}
          className={`shrink-0 rounded-full border border-line p-2.5 ${bookmarked ? "text-accent-2" : "text-muted"}`}
        >
          <BookmarkIcon className="h-5 w-5" filled={bookmarked} />
        </button>
      </div>

      <p className="text-[15px] leading-relaxed whitespace-pre-line text-fg/90">{concept.summary}</p>

      {concept.deeper && (
        <div className="rounded-2xl bg-surface-2 p-4">
          <p className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">Going deeper</p>
          <p className="text-[15px] leading-relaxed whitespace-pre-line">{concept.deeper}</p>
        </div>
      )}

      {/* the post's key blocks, compact: the last code (the fix or example), numbers, comparisons */}
      {lastCode && (
        <pre className="no-scrollbar overflow-x-auto rounded-2xl border border-line bg-black/40 p-4 font-mono text-[12px] leading-relaxed">
          {lastCode.code}
        </pre>
      )}

      <div className="rounded-2xl border-l-4 bg-surface-2 p-4 text-sm font-medium" style={{ borderColor: color }}>
        💡 {concept.takeaway}
      </div>

      {concept.blocks.map((b, i) => {
        if (b.type === "stats")
          return (
            <div key={i} className="grid grid-cols-2 gap-2">
              {b.items.map((n, j) => (
                <div key={j} className="rounded-2xl bg-surface-2 p-3">
                  <p className="text-lg leading-tight font-extrabold" style={{ color }}>
                    {n.value}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">{n.label}</p>
                </div>
              ))}
            </div>
          );
        if (b.type === "compare" || b.type === "choice") {
          const rows = b.type === "compare" ? b.sides.map((s) => ({ name: s.name, points: s.points })) : b.options.map((o) => ({ name: o.name, points: [o.text] }));
          return (
            <div key={i} className="grid gap-2">
              {rows.map((side, j) => (
                <div key={j} className="rounded-2xl border-l-4 bg-surface-2 p-4" style={{ borderColor: j === 0 ? color : "var(--accent-2)" }}>
                  <p className="text-sm font-bold">{side.name}</p>
                  <ul className="mt-1 grid gap-0.5 text-[14px] text-fg/90">
                    {side.points.map((pt, k) => (
                      <li key={k}>{b.type === "compare" ? `• ${pt}` : pt}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          );
        }
        return null;
      })}

      {concept.source && safeLink(concept.source.url) && (
        <a href={safeLink(concept.source.url)} target="_blank" rel="noopener noreferrer" className="text-sm text-muted underline underline-offset-2">
          Source: {concept.source.title} ↗
        </a>
      )}

      {concept.question && <QuickCheck key={concept.id} q={concept.question} onAnswer={(ok) => recordAnswer(concept.conceptId, ok)} />}

      {prereqs.length > 0 && <ConceptLinks label="Learn first" items={prereqs} onOpen={onOpen} />}
      {related.length > 0 && <ConceptLinks label="Learn next" items={related} onOpen={onOpen} />}
    </div>
  );
}

function ConceptLinks({ label, items, onOpen }: { label: string; items: PostView[]; onOpen: (id: string) => void }) {
  return (
    <div>
      <p className="mb-2 text-xs font-semibold tracking-wider text-muted uppercase">{label}</p>
      <div className="flex flex-wrap gap-2">
        {items.map((c) => (
          <button key={c.id} onClick={() => onOpen(c.id)} className="rounded-full border border-line px-3 py-1.5 text-sm hover:border-accent">
            {c.title} →
          </button>
        ))}
      </div>
    </div>
  );
}

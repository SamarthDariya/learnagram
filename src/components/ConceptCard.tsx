"use client";

import { useEffect, useRef, useState } from "react";
import type { Concept } from "@/content/types";
import { topicById } from "@/content/topics";
import { useStore } from "@/lib/store";
import { BookmarkIcon, CheckIcon, ChevronUpIcon, PlusIcon } from "./icons";
import { QuickCheck } from "./QuickCheck";
import { LEVEL_LABEL, TOPIC_COLOR } from "./topicStyle";

/** ms a card must stay on screen to count as "learned" */
const SEEN_AFTER_MS = 2500;

export function ConceptCard({
  concept,
  review,
  step,
  showSwipeHint,
  onMore,
  onKnown,
}: {
  concept: Concept;
  review: boolean;
  step?: { index: number; total: number };
  showSwipeHint: boolean;
  onMore: () => void;
  onKnown: () => void;
}) {
  const { state, toggleBookmark, markSeen, recordAnswer } = useStore();
  const ref = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const [popKey, setPopKey] = useState(0);
  const [moreBelow, setMoreBelow] = useState(false);

  // Show a fade + hint when the card body has more content than fits on screen.
  const checkOverflow = () => {
    const el = body.current;
    if (el) setMoreBelow(el.scrollHeight - el.scrollTop - el.clientHeight > 8);
  };
  useEffect(() => {
    checkOverflow();
    const el = body.current;
    if (!el) return;
    const ro = new ResizeObserver(checkOverflow);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const bookmarked = state.bookmarks.includes(concept.id);
  const known = state.known.includes(concept.id);
  const topic = topicById(concept.topic);
  const color = TOPIC_COLOR[concept.topic];

  // Count the concept as learned once it has been on screen for a moment.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      ([entry]) => {
        clearTimeout(timer);
        if (entry.isIntersecting) timer = setTimeout(() => markSeen(concept.id), SEEN_AFTER_MS);
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      clearTimeout(timer);
      io.disconnect();
    };
  }, [concept.id, markSeen]);

  return (
    <article
      ref={ref}
      data-concept={concept.id}
      className="relative flex h-full snap-start snap-always flex-col overflow-hidden"
      style={{ background: `radial-gradient(120% 45% at 50% 0%, ${color}26, transparent 70%)` }}
    >
      {/* scrollable body for small screens; most cards fit without scrolling */}
      <div ref={body} onScroll={checkOverflow} className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-5 pt-5 pb-3">
        <div className="mx-auto flex max-w-xl flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span className="rounded-full px-2.5 py-1" style={{ background: `${color}22`, color }}>
              {topic?.emoji} {topic?.name}
            </span>
            <span className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">{LEVEL_LABEL[concept.difficulty]}</span>
            {review && <span className="rounded-full bg-accent/20 px-2.5 py-1 text-accent">↻ Review</span>}
            {step && (
              <span className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">
                Step {step.index + 1} of {step.total}
              </span>
            )}
          </div>

          <h2 className="text-[clamp(1.3rem,3.4dvh,1.9rem)] leading-tight font-bold tracking-tight text-balance">{concept.hook}</h2>

          {/* On review cards, recall comes before the explanation */}
          {review && concept.question && (
            <QuickCheck q={concept.question} startOpen onAnswer={(ok) => recordAnswer(concept.id, ok)} />
          )}

          <div>
            <p className="mb-1 text-xs font-semibold tracking-wider text-muted uppercase">{concept.title}</p>
            <p className="text-[15px] leading-relaxed text-fg/90">{concept.explanation}</p>
          </div>

          <pre className="no-scrollbar overflow-x-auto rounded-2xl border border-line bg-black/40 p-4 font-mono text-[12px] leading-relaxed text-fg/85">
            {concept.example.content}
          </pre>

          <div className="rounded-2xl border-l-4 bg-surface-2 p-4 text-sm font-medium" style={{ borderColor: color }}>
            💡 {concept.takeaway}
          </div>

          {!review && concept.question && (
            <QuickCheck q={concept.question} onAnswer={(ok) => recordAnswer(concept.id, ok)} />
          )}
        </div>
      </div>

      {moreBelow && (
        <div className="pointer-events-none relative -mt-12 flex h-12 items-end justify-center bg-gradient-to-t from-bg to-transparent pb-1 text-[11px] font-medium text-muted">
          scroll to read more ↓
        </div>
      )}

      {/* action bar */}
      <div className="mx-auto flex w-full max-w-xl items-center gap-2 px-5 pt-1 pb-3">
        <button
          onClick={() => {
            toggleBookmark(concept.id);
            setPopKey((k) => k + 1);
          }}
          aria-pressed={bookmarked}
          aria-label={bookmarked ? "Remove bookmark" : "Bookmark"}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line ${bookmarked ? "text-accent-2" : "text-muted"}`}
        >
          <span key={popKey} className={popKey ? "anim-pop" : ""}>
            <BookmarkIcon className="h-5 w-5" filled={bookmarked} />
          </span>
        </button>
        <button
          onClick={onKnown}
          disabled={known}
          className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full border border-line text-sm font-medium text-muted disabled:opacity-50"
        >
          <CheckIcon className="h-4 w-4" /> {known ? "Marked known" : "I know this"}
        </button>
        <button
          onClick={onMore}
          className="brand-gradient flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-white"
        >
          <PlusIcon className="h-4 w-4" /> Teach me more
        </button>
      </div>

      {showSwipeHint && (
        <div className="pointer-events-none flex flex-col items-center pb-2 text-xs text-muted">
          <ChevronUpIcon className="anim-nudge h-5 w-5" />
          Swipe up for the next concept
        </div>
      )}
    </article>
  );
}

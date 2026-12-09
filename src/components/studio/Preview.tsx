"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PostView } from "@/content/types";
import { buildSlides } from "@/lib/slides";
import { SlideBody } from "../Slides";
import { TOPIC_COLOR } from "../topicStyle";

/**
 * The post as a phone shows it, drawn with the feed's own slide code (Slides.tsx).
 * `focus` jumps to a slide: 0 is the cover, then one per block, then the quick check.
 */
export function Preview({ view, focus }: { view: PostView; focus: number }) {
  const slides = useMemo(() => buildSlides(view, false), [view]);
  const [slide, setSlide] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const color = TOPIC_COLOR[view.topic];
  const current = Math.min(slide, slides.length - 1);

  const goTo = (i: number, smooth = true) => {
    const el = strip.current;
    const n = Math.max(0, Math.min(slides.length - 1, i));
    if (el) el.scrollTo({ left: n * el.clientWidth, behavior: smooth ? "smooth" : "auto" });
    setSlide(n);
  };
  useEffect(() => goTo(focus), [focus]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mx-auto w-[360px] max-w-full">
      <div className="relative h-[600px] overflow-hidden rounded-3xl border border-line" style={{ background: `radial-gradient(130% 70% at 50% 0%, ${color}2e, var(--surface) 70%)` }}>
        <div
          ref={strip}
          onScroll={(e) => setSlide(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
          className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
        >
          {slides.map((s, i) => (
            <section key={i} className="h-full w-full shrink-0 snap-center">
              <SlideBody slide={s} post={view} color={color} active={current === i} review={false} firstPost={false} onAnswer={() => {}} />
            </section>
          ))}
        </div>
        <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/50 px-2.5 py-0.5 text-xs text-white tabular-nums">
          {current + 1}/{slides.length}
        </span>
      </div>
      <div className="mt-3 flex items-center justify-center gap-3">
        <button type="button" onClick={() => goTo(current - 1)} disabled={current === 0} className="rounded-full border border-line px-3 py-1 text-sm disabled:opacity-40" aria-label="Previous slide">
          ‹
        </button>
        <div className="flex gap-1.5" aria-hidden>
          {slides.map((_, i) => (
            <span key={i} className="h-1.5 rounded-full" style={{ width: i === current ? 16 : 6, background: i === current ? color : "var(--border)" }} />
          ))}
        </div>
        <button type="button" onClick={() => goTo(current + 1)} disabled={current === slides.length - 1} className="rounded-full border border-line px-3 py-1 text-sm disabled:opacity-40" aria-label="Next slide">
          ›
        </button>
      </div>
    </div>
  );
}

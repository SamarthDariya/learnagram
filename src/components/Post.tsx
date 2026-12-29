"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { levelLabel, topicById } from "@/content/topics";
import type { PostView } from "@/content/types";
import { DOUBLE_TAP_MS } from "@/lib/gestures";
import { buildSlides, slideName } from "@/lib/slides";
import { postPath } from "@/lib/excerpt";
import { useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { BookmarkIcon, CheckIcon, MoreIcon, PlusIcon, ShareIcon } from "./icons";
import { ReportSheet } from "./ReportSheet";
import { SlideBody } from "./Slides";
import { TOPIC_COLOR } from "./topicStyle";

/** ms on a slide past the cover before the concept counts as "learned" */
const SEEN_AFTER_MS = 2500;
const SCROLL_SETTLE_MS = 90;

/**
 * One post (a creator's explanation of a concept), Instagram-style: swipe up/down between posts,
 * swipe sideways through its slides. Double-tap saves it.
 */
export function Post({
  post,
  review,
  step,
  firstPost,
  onMore,
  onKnown,
  onAnswer,
  toast,
}: {
  post: PostView;
  review: boolean;
  step?: { index: number; total: number };
  firstPost: boolean;
  onMore: () => void;
  onKnown: () => void;
  /** the quick check was answered (already recorded in the store) */
  onAnswer?: (correct: boolean) => void;
  toast: (msg: string) => void;
}) {
  const { state, toggleBookmark, markSeen, recordAnswer } = useStore();
  const ref = useRef<HTMLElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const slides = useMemo(() => buildSlides(post, review), [post, review]);
  const [onScreen, setOnScreen] = useState(false);
  const [slide, setSlide] = useState(0);
  const [burst, setBurst] = useState(0);
  const [popKey, setPopKey] = useState(0);
  const [reporting, setReporting] = useState(false);
  const lastTap = useRef(0);
  const seenSlides = useRef(new Set<number>());

  const bookmarked = state.bookmarks.includes(post.id);
  const known = state.known.includes(post.conceptId);
  const topic = topicById(post.topic);
  const color = TOPIC_COLOR[post.topic];
  const author = post.creator;

  // Is this post on screen? (plays the reel, enables arrow keys)
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting), { threshold: 0.6 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Count as learned only after a moment on a slide past the cover. The cover is just the
  // hook, so scrolling past covers must not mark concepts learned, schedule reviews or fill
  // the daily goal.
  useEffect(() => {
    if (!onScreen || slide === 0) return;
    const timer = setTimeout(() => markSeen(post.conceptId), SEEN_AFTER_MS);
    return () => clearTimeout(timer);
  }, [onScreen, slide, post.conceptId, markSeen]);

  // How far people swipe through a post (are the slides read?).
  useEffect(() => {
    if (!onScreen || seenSlides.current.has(slide)) return;
    seenSlides.current.add(slide);
    if (slide > 0) track("slide_view", { conceptId: post.conceptId, props: { post: post.id, format: post.format.id, index: slide, kind: slideName(slides[slide]), of: slides.length } });
  }, [onScreen, slide, slides, post.id, post.conceptId, post.format.id]);

  // Read the current slide once a swipe settles, not on every scroll event during it.
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onStripScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const el = strip.current;
      if (el) setSlide(Math.round(el.scrollLeft / el.clientWidth));
    }, SCROLL_SETTLE_MS);
  };
  useEffect(() => () => clearTimeout(settle.current), []);

  const goTo = (i: number) => {
    const el = strip.current;
    if (el) el.scrollTo({ left: Math.max(0, Math.min(slides.length - 1, i)) * el.clientWidth, behavior: "smooth" });
  };

  // Desktop: left/right arrows move through the slides of the post on screen.
  useEffect(() => {
    if (!onScreen) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, [role=dialog]")) return;
      if (e.key === "ArrowRight" || e.key === "l") goTo(slide + 1);
      else if (e.key === "ArrowLeft" || e.key === "h") goTo(slide - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const save = () => {
    toggleBookmark(post.id);
    setPopKey((k) => k + 1);
  };

  // Double-tap the slides to save (like Instagram's double-tap to like). Only adds, never removes.
  const onTap = (e: React.PointerEvent) => {
    // Buttons, links and code keep their own taps. The diagram is fine: it waits to see if
    // a second tap follows before pausing (see Reel).
    if ((e.target as HTMLElement).closest("button, a, input, pre")) return;
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (!bookmarked) save();
      setBurst((b) => b + 1);
    } else lastTap.current = now;
  };

  const share = async () => {
    const url = `${window.location.origin}${postPath(post.id)}`;
    const text = `${post.hook} · ${post.title} on LearnAgram`;
    track("share", { conceptId: post.conceptId, props: { post: post.id } });
    try {
      if (navigator.share) await navigator.share({ title: post.title, text, url });
      else {
        await navigator.clipboard.writeText(`${text} ${url}`);
        toast("Link copied");
      }
    } catch {
      // share sheet closed
    }
  };

  return (
    <article
      ref={ref}
      data-post={post.id}
      className="relative mx-auto flex h-full max-w-xl snap-start snap-always flex-col"
    >
      {/* header */}
      <div className="flex items-center gap-2.5 px-4 pt-2 pb-2">
        <div className="brand-gradient flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm" aria-hidden>
          {topic?.emoji}
        </div>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-sm font-semibold">
            {author.handle}
            {author.verified && (
              <span className="ml-1 text-accent" title={author.kind === "official" ? "Made by the LearnAgram team" : "Verified creator"} aria-label="verified">
                ✓
              </span>
            )}
          </p>
          <p className="truncate text-xs text-muted">
            {topic?.name} · {levelLabel(post.topic, post.difficulty)}
          </p>
        </div>
        {review && <span className="rounded-full bg-accent/20 px-2.5 py-1 text-xs font-medium text-accent">↻ Review</span>}
        {step && (
          <span className="rounded-full bg-surface-2 px-2.5 py-1 text-xs text-muted">
            {step.index + 1}/{step.total}
          </span>
        )}
        <button onClick={() => setReporting(true)} aria-label="More options" title="Report a mistake" className="-mr-2 rounded-full p-2 text-muted hover:bg-surface-2">
          <MoreIcon className="h-5 w-5" />
        </button>
      </div>
      <ReportSheet
        open={reporting}
        onClose={() => setReporting(false)}
        post={post}
        slide={slideName(slides[slide])}
        onSent={() => toast("Thanks! We'll check it.")}
      />

      {/* slides */}
      <div
        className="relative mx-3 min-h-0 flex-1 overflow-hidden rounded-3xl border border-line"
        style={{ background: `radial-gradient(130% 70% at 50% 0%, ${color}2e, var(--surface) 70%)` }}
        onPointerUp={onTap}
      >
        <div
          ref={strip}
          onScroll={onStripScroll}
          className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain"
        >
          {slides.map((s, i) => (
            <section key={i} className="h-full w-full shrink-0 snap-center snap-always" aria-roledescription="slide" aria-label={`${i + 1} of ${slides.length}`}>
              <SlideBody
                slide={s}
                post={post}
                color={color}
                active={onScreen && slide === i}
                review={review}
                firstPost={firstPost}
                onAnswer={(ok) => {
                  recordAnswer(post.conceptId, ok);
                  onAnswer?.(ok);
                }}
              />
            </section>
          ))}
        </div>

        <span className="pointer-events-none absolute top-3 right-3 rounded-full bg-black/50 px-2.5 py-0.5 text-xs font-medium text-white tabular-nums">
          {slide + 1}/{slides.length}
        </span>

        {/* desktop arrows */}
        {slide > 0 && (
          <button onClick={() => goTo(slide - 1)} aria-label="Previous slide" className="absolute top-1/2 left-2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-neutral-900 [@media(pointer:fine)]:flex">
            ‹
          </button>
        )}
        {slide < slides.length - 1 && (
          <button onClick={() => goTo(slide + 1)} aria-label="Next slide" className="absolute top-1/2 right-2 hidden h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-neutral-900 [@media(pointer:fine)]:flex">
            ›
          </button>
        )}

        {burst > 0 && (
          <div key={burst} className="anim-burst pointer-events-none absolute inset-0 flex items-center justify-center text-white drop-shadow-[0_4px_24px_rgba(0,0,0,0.5)]">
            <BookmarkIcon className="h-24 w-24" filled />
          </div>
        )}
      </div>

      {/* dots */}
      <div className="flex justify-center gap-1.5 pt-2.5" aria-hidden>
        {slides.map((_, i) => (
          <span key={i} className="h-1.5 rounded-full transition-all" style={{ width: i === slide ? 16 : 6, background: i === slide ? color : "var(--border)" }} />
        ))}
      </div>

      {/* actions */}
      <div className="flex items-center gap-1 px-2 pt-1">
        <IconButton label={bookmarked ? "Remove from saved" : "Save"} pressed={bookmarked} onClick={save} className={bookmarked ? "text-accent-2" : ""}>
          <span key={popKey} className={popKey ? "anim-pop" : ""}>
            <BookmarkIcon className="h-6 w-6" filled={bookmarked} />
          </span>
        </IconButton>
        <IconButton label={known ? "Marked as known" : "I know this"} onClick={onKnown} disabled={known} className={known ? "text-good" : ""}>
          <CheckIcon className="h-6 w-6" />
        </IconButton>
        <IconButton label="Share" onClick={share}>
          <ShareIcon className="h-6 w-6" />
        </IconButton>
        <button onClick={onMore} className="brand-gradient ml-auto flex h-9 items-center gap-1 rounded-full px-4 text-sm font-semibold text-white">
          <PlusIcon className="h-4 w-4" /> Teach me more
        </button>
      </div>

      {/* caption */}
      <p className="truncate px-4 pt-1 pb-3 text-sm">
        {firstPost ? (
          <span className="text-muted">Swipe → for slides · swipe ↑ for the next concept</span>
        ) : (
          <>
            <span className="font-semibold">{author.handle}</span> <span className="text-fg/85">{post.title}</span>
          </>
        )}
      </p>
    </article>
  );
}

function IconButton({
  label,
  onClick,
  pressed,
  disabled,
  className = "",
  children,
}: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`flex h-10 w-10 items-center justify-center rounded-full hover:bg-surface-2 disabled:cursor-default ${className}`}
    >
      {children}
    </button>
  );
}

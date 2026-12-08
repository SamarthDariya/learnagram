"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { levelLabel, topicById } from "@/content/topics";
import type { MediaItem, PostView, Source } from "@/content/types";
import { DOUBLE_TAP_MS } from "@/lib/gestures";
import { buildSlides, FORMAT_LABEL, type Slide } from "@/lib/slides";
import { useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { BookmarkIcon, CheckIcon, MoreIcon, PlusIcon, ShareIcon } from "./icons";
import { QuickCheck } from "./QuickCheck";
import { Reel } from "./Reel";
import { ReportSheet } from "./ReportSheet";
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
  toast,
}: {
  post: PostView;
  review: boolean;
  step?: { index: number; total: number };
  firstPost: boolean;
  onMore: () => void;
  onKnown: () => void;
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
    if (slide > 0) track("slide_view", { conceptId: post.conceptId, props: { post: post.id, format: post.format, index: slide, kind: slides[slide].kind, of: slides.length } });
  }, [onScreen, slide, slides, post.id, post.conceptId, post.format]);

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
    const url = `${window.location.origin}/?c=${encodeURIComponent(post.id)}`;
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
        slide={slides[slide]?.kind ?? "cover"}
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
                onAnswer={(ok) => recordAnswer(post.conceptId, ok)}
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

function SlideBody({
  slide,
  post,
  color,
  active,
  review,
  firstPost,
  onAnswer,
}: {
  slide: Slide;
  post: PostView;
  color: string;
  active: boolean;
  review: boolean;
  firstPost: boolean;
  onAnswer: (ok: boolean) => void;
}) {
  const pad = "no-scrollbar flex h-full flex-col overflow-y-auto px-5 pt-5 pb-4";
  switch (slide.kind) {
    case "cover":
      return (
        <div className="flex h-full flex-col justify-between px-6 pt-8 pb-5">
          <div>
            {post.format !== "concept" && (
              <span className="mb-2 inline-block rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase" style={{ background: `${color}26`, color }}>
                {FORMAT_LABEL[post.format].emoji} {FORMAT_LABEL[post.format].name}
              </span>
            )}
            <p className="text-xs font-semibold tracking-widest uppercase" style={{ color }}>
              {post.title}
            </p>
          </div>
          <h2 className="text-[clamp(1.6rem,4.6dvh,2.4rem)] leading-[1.12] font-extrabold tracking-tight text-balance">{post.hook}</h2>
          <div className="flex items-center justify-between gap-2 text-sm text-muted">
            <span>
              {review && post.question ? "Recall first, then review" : post.visual ? "▶ Animated diagram inside" : `${countLabel(post)}`}
            </span>
            <span className={`font-medium ${firstPost ? "anim-nudge-x text-fg" : ""}`}>Swipe →</span>
          </div>
        </div>
      );
    case "reel":
      return <div className="h-full px-3 pt-11 pb-4">{post.visual && <Reel visual={post.visual} color={color} active={active} />}</div>;
    case "media":
      return <MediaSlide item={slide.item} active={active} />;
    case "explain":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{post.format === "incident" ? "What happened" : "How it works"}</SlideLabel>
          <p className="my-auto text-[17px] leading-relaxed text-fg/95">{post.explanation}</p>
        </div>
      );
    case "example":
      return (
        <div className={pad}>
          <SlideLabel color={color}>Example</SlideLabel>
          <pre className="no-scrollbar my-auto overflow-x-auto rounded-2xl border border-line bg-black/45 p-4 font-mono text-[12.5px] leading-relaxed text-fg/90">
            {post.example?.content}
          </pre>
        </div>
      );
    case "takeaway":
      return (
        <div className="flex h-full flex-col items-center justify-center gap-5 px-7 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full text-2xl" style={{ background: `${color}30` }}>
            💡
          </div>
          <p className="text-[clamp(1.25rem,3.4dvh,1.7rem)] leading-snug font-bold text-balance">{post.takeaway}</p>
          <p className="text-xs tracking-widest text-muted uppercase">Takeaway</p>
        </div>
      );
    case "text":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{slide.label}</SlideLabel>
          <p className="my-auto text-[17px] leading-relaxed text-fg/95">{slide.body}</p>
          {slide.source && <SourceLink source={slide.source} />}
        </div>
      );
    case "list":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{slide.label}</SlideLabel>
          <ul className="my-auto grid gap-3">
            {slide.items.map((item, i) => (
              <li key={i} className="flex gap-3 text-[16px] leading-snug">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: `${color}30`, color }}>
                  {i + 1}
                </span>
                <span className="text-fg/95">{item}</span>
              </li>
            ))}
          </ul>
          {slide.source && <SourceLink source={slide.source} />}
        </div>
      );
    case "timeline":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{slide.label}</SlideLabel>
          <ol className="my-auto grid gap-0">
            {slide.items.map((item, i) => (
              <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                <div className="flex flex-col items-center">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                  {i < slide.items.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
                </div>
                <div>
                  <p className="text-xs font-semibold tabular-nums" style={{ color }}>
                    {item.time}
                  </p>
                  <p className="text-[15px] leading-snug text-fg/95">{item.event}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      );
    case "stats":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{slide.label}</SlideLabel>
          <div className="my-auto grid grid-cols-2 gap-3">
            {slide.items.map((item, i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface-2 p-3">
                <p className="text-[clamp(1.2rem,3.2dvh,1.6rem)] leading-tight font-extrabold" style={{ color }}>
                  {item.value}
                </p>
                <p className="mt-1 text-xs leading-snug text-muted">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      );
    case "code":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{slide.label}</SlideLabel>
          <pre className="no-scrollbar overflow-x-auto rounded-2xl border border-line bg-black/45 py-3 font-mono text-[12.5px] leading-relaxed text-fg/90" aria-label={`${slide.language} code`}>
            {slide.code.split("\n").map((line, i) => {
              const hot = slide.highlight?.includes(i + 1);
              return (
                <div key={i} className={`px-4 ${hot ? "bg-bad/20" : slide.highlight ? "opacity-60" : ""}`} style={hot ? { boxShadow: "inset 3px 0 0 var(--bad)" } : undefined}>
                  {line || " "}
                </div>
              );
            })}
          </pre>
          {slide.note && <p className="mt-4 text-[15px] leading-relaxed text-fg/90">{slide.note}</p>}
        </div>
      );
    case "compare": {
      const v = post.versus!;
      return (
        <div className={pad}>
          <SlideLabel color={color}>Side by side</SlideLabel>
          <div className="my-auto grid grid-cols-2 gap-3">
            {[v.left, v.right].map((side, i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface-2 p-3">
                <p className="mb-2 text-sm leading-tight font-bold" style={{ color: i === 0 ? color : "var(--accent-2)" }}>
                  {side.name}
                </p>
                <ul className="grid gap-1.5 text-[13px] leading-snug text-fg/90">
                  {side.points.map((pt, j) => (
                    <li key={j}>• {pt}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case "pick": {
      const v = post.versus!;
      return (
        <div className={pad}>
          <SlideLabel color={color}>When to pick which</SlideLabel>
          <div className="my-auto grid gap-3">
            {[v.left, v.right].map((side, i) => (
              <div key={i} className="rounded-2xl border-l-4 bg-surface-2 p-4" style={{ borderColor: i === 0 ? color : "var(--accent-2)" }}>
                <p className="text-sm font-bold">{side.name}</p>
                <p className="mt-1 text-[15px] leading-snug text-fg/90">Pick it when {side.pickWhen}</p>
              </div>
            ))}
          </div>
        </div>
      );
    }
    case "quiz":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{review ? "Do you remember?" : "Quick check"}</SlideLabel>
          <div className="my-auto">{post.question && <QuickCheck q={post.question} startOpen onAnswer={onAnswer} />}</div>
        </div>
      );
  }
}

const countLabel = (c: PostView) => {
  if (c.format === "incident") return "A real outage, retold";
  if (c.format === "case-study") return `How ${c.caseStudy?.company ?? "they"} did it`;
  if (c.format === "spot-the-bug") return "Can you find it?";
  if (c.format === "versus") return "Which would you pick?";
  return c.question ? "Ends with a quick check" : "A 30-second read";
};

function SourceLink({ source }: { source: Source }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => e.stopPropagation()}
      className="mt-4 block truncate text-xs text-muted underline underline-offset-2"
    >
      Source: {source.title} ↗
    </a>
  );
}

function SlideLabel({ color, children }: { color: string; children: React.ReactNode }) {
  return (
    <p className="mb-3 text-xs font-semibold tracking-widest uppercase" style={{ color }}>
      {children}
    </p>
  );
}

/** Image or video slide from a file (creator content, later). Videos play muted only while on screen. */
function MediaSlide({ item, active }: { item: MediaItem; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) v.play().catch(() => {});
    else v.pause();
  }, [active]);
  if (item.kind === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.src} alt={item.alt} className="h-full w-full object-cover" loading="lazy" />;
  }
  return <video ref={video} src={item.src} poster={item.poster} aria-label={item.alt} className="h-full w-full object-cover" muted loop playsInline preload="metadata" />;
}

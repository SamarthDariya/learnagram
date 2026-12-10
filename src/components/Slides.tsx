"use client";

import { useEffect, useRef } from "react";
import type { PostView, Source } from "@/content/types";
import type { Slide } from "@/lib/slides";
import { safeLink, safeMedia } from "@/lib/urls";
import { QuickCheck } from "./QuickCheck";
import { Reel } from "./Reel";

/**
 * Draws one slide of a post. Shared by the feed (Post.tsx) and the Studio preview, so what a
 * creator previews is exactly what readers get.
 */
export function SlideBody({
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
  if (slide.kind === "cover") {
    const hasDiagram = post.blocks.some((b) => b.type === "diagram");
    const hint =
      review && post.question
        ? "Recall first, then review"
        : post.format.id !== "concept"
          ? post.format.coverHint
          : hasDiagram
            ? "▶ Animated diagram inside"
            : post.question
              ? "Ends with a quick check"
              : post.format.coverHint;
    return (
      <div className="flex h-full flex-col justify-between px-6 pt-8 pb-5">
        <div>
          {post.format.id !== "concept" && (
            <span className="mb-2 inline-block rounded-full px-2.5 py-1 text-[11px] font-bold tracking-wider uppercase" style={{ background: `${color}26`, color }}>
              {post.format.emoji} {post.format.name}
            </span>
          )}
          <p className="text-xs font-semibold tracking-widest uppercase" style={{ color }}>
            {post.title}
          </p>
        </div>
        <h2 className="text-[clamp(1.6rem,4.6dvh,2.4rem)] leading-[1.12] font-extrabold tracking-tight text-balance">{post.hook}</h2>
        <div className="flex items-center justify-between gap-2 text-sm text-muted">
          <span>{hint}</span>
          <span className={`font-medium ${firstPost ? "anim-nudge-x text-fg" : ""}`}>Swipe →</span>
        </div>
      </div>
    );
  }
  if (slide.kind === "quiz") {
    return (
      <div className={pad}>
        <SlideLabel color={color}>{review ? "Do you remember?" : "Quick check"}</SlideLabel>
        <div className="my-auto">{post.question && <QuickCheck q={post.question} startOpen onAnswer={onAnswer} />}</div>
      </div>
    );
  }
  const b = slide.block;
  switch (b.type) {
    case "diagram":
      return (
        <div className="h-full px-3 pt-11 pb-4">
          <Reel visual={b} color={color} active={active} />
        </div>
      );
    case "image":
      return (
        <figure className="relative h-full w-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={safeMedia(b.src)} alt={b.alt} className="h-full w-full object-cover" loading="lazy" />
          {b.caption && <figcaption className="absolute inset-x-0 bottom-0 bg-black/55 px-4 py-3 text-sm text-white">{b.caption}</figcaption>}
        </figure>
      );
    case "video":
      return <VideoSlide src={safeMedia(b.src)} alt={b.alt} poster={safeMedia(b.poster)} active={active} />;
    case "summary":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <p className="my-auto text-[17px] leading-relaxed whitespace-pre-line text-fg/95">{post.summary}</p>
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
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <p className="my-auto text-[17px] leading-relaxed whitespace-pre-line text-fg/95">{b.body}</p>
          {b.showSource && post.source && <SourceLink source={post.source} />}
        </div>
      );
    case "list":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <ul className="my-auto grid gap-3">
            {b.items.map((item, i) => (
              <li key={i} className="flex gap-3 text-[16px] leading-snug">
                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold" style={{ background: `${color}30`, color }}>
                  {i + 1}
                </span>
                <span className="text-fg/95">{item}</span>
              </li>
            ))}
          </ul>
          {b.showSource && post.source && <SourceLink source={post.source} />}
        </div>
      );
    case "timeline":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <ol className="my-auto grid gap-0">
            {b.items.map((item, i) => (
              <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
                <div className="flex flex-col items-center">
                  <span className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
                  {i < b.items.length - 1 && <span className="mt-1 w-px flex-1 bg-line" />}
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
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <div className="my-auto grid grid-cols-2 gap-3">
            {b.items.map((item, i) => (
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
          <SlideLabel color={color}>{b.label}</SlideLabel>
          {/* the code and its note are centred together, like every other slide */}
          <div className="my-auto">
            <pre
              className="no-scrollbar overflow-x-auto rounded-2xl border border-line bg-black/45 py-3 font-mono text-[12.5px] leading-relaxed text-fg/90"
              aria-label={b.language === "text" ? undefined : `${b.language} code`}
            >
              {b.code.split("\n").map((line, i) => {
                const hot = b.highlight?.includes(i + 1);
                return (
                  <div key={i} className={`px-4 ${hot ? "bg-bad/20" : b.highlight ? "opacity-60" : ""}`} style={hot ? { boxShadow: "inset 3px 0 0 var(--bad)" } : undefined}>
                    {line || " "}
                  </div>
                );
              })}
            </pre>
            {b.note && <p className="mt-4 text-[15px] leading-relaxed text-fg/90">{b.note}</p>}
          </div>
        </div>
      );
    case "compare":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <div className={`my-auto grid gap-3 ${b.sides.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
            {b.sides.map((side, i) => (
              <div key={i} className="rounded-2xl border border-line bg-surface-2 p-3">
                <p className="mb-2 text-sm leading-tight font-bold" style={{ color: sideColor(i, color) }}>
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
    case "choice":
      return (
        <div className={pad}>
          <SlideLabel color={color}>{b.label}</SlideLabel>
          <div className="my-auto grid gap-3">
            {b.options.map((opt, i) => (
              <div key={i} className="rounded-2xl border-l-4 bg-surface-2 p-4" style={{ borderColor: sideColor(i, color) }}>
                <p className="text-sm font-bold">{opt.name}</p>
                <p className="mt-1 text-[15px] leading-snug text-fg/90">{opt.text}</p>
              </div>
            ))}
          </div>
        </div>
      );
  }
}

const sideColor = (i: number, color: string) => (i === 0 ? color : i === 1 ? "var(--accent-2)" : "var(--accent)");

function SourceLink({ source }: { source: Source }) {
  const href = safeLink(source.url);
  if (!href) return <p className="mt-4 truncate text-xs text-muted">Source: {source.title}</p>;
  return (
    <a
      href={href}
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

/** A video slide from a file (creator uploads, #27). Plays muted only while on screen. */
function VideoSlide({ src, alt, poster, active }: { src?: string; alt: string; poster?: string; active: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (active) v.play().catch(() => {});
    else v.pause();
  }, [active]);
  return <video ref={video} src={src} poster={poster} aria-label={alt} className="h-full w-full object-cover" muted loop playsInline preload="metadata" />;
}

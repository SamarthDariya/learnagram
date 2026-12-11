"use client";

import { useEffect, useRef } from "react";
import { useBackHandler } from "@/lib/backStack";
import { CloseIcon } from "./icons";

/** How far (px) a downward swipe must go, or how fast (px/ms), to close the sheet. */
const CLOSE_DISTANCE = 110;
const CLOSE_SPEED = 0.6;
/** A fast flick still has to travel this far (px), so a tiny twitch before scrolling doesn't close it (#55). */
const FLICK_MIN = 48;

/**
 * Swipe down to close, like a native bottom sheet. Starts only when the sheet's content is
 * scrolled to the top (otherwise a downward swipe scrolls the content), follows the finger,
 * then closes or springs back. Touch only; desktop keeps the X, Escape and the backdrop.
 */
function useSwipeToClose(onClose: () => void) {
  const panel = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; t: number; dy: number; active: boolean } | null>(null);

  const move = (dy: number, animate: boolean) => {
    const el = panel.current;
    if (!el) return;
    el.style.transition = animate ? "transform 200ms ease-out" : "none";
    el.style.transform = dy ? `translateY(${dy}px)` : "";
  };

  return {
    panel,
    scroller,
    handlers: {
      onTouchStart: (e: React.TouchEvent) => {
        const inContent = scroller.current?.contains(e.target as Node);
        // inside the content, only when it's scrolled to the top
        if (inContent && (scroller.current?.scrollTop ?? 0) > 0) return (drag.current = null);
        drag.current = { y: e.touches[0].clientY, t: e.timeStamp, dy: 0, active: false };
      },
      onTouchMove: (e: React.TouchEvent) => {
        const d = drag.current;
        if (!d) return;
        const dy = e.touches[0].clientY - d.y;
        if (!d.active) {
          if (dy < 8) {
            if (dy < 0) drag.current = null; // an upward swipe scrolls the content
            return;
          }
          d.active = true;
        }
        d.dy = Math.max(0, dy);
        move(d.dy, false);
      },
      onTouchEnd: (e: React.TouchEvent) => {
        const d = drag.current;
        drag.current = null;
        if (!d?.active) return;
        const speed = d.dy / Math.max(1, e.timeStamp - d.t);
        if (d.dy > CLOSE_DISTANCE || (d.dy >= FLICK_MIN && speed > CLOSE_SPEED)) onClose();
        else move(0, true);
      },
      onTouchCancel: () => {
        drag.current = null;
        move(0, true);
      },
    },
  };
}

/** Bottom sheet on phones, centered panel on wider screens. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: React.ReactNode }) {
  // the phone's back button closes the sheet first
  useBackHandler(open, onClose, 1);
  const swipe = useSwipeToClose(onClose);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <button className="anim-fade absolute inset-0 bg-black/60 backdrop-blur-sm" aria-label="Close" onClick={onClose} />
      <div ref={swipe.panel} {...swipe.handlers} className="anim-rise relative flex max-h-[88dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-line bg-surface sm:rounded-3xl">
        <div className="flex shrink-0 items-center justify-between px-5 pt-3 pb-2">
          <div className="mx-auto h-1 w-10 rounded-full bg-line sm:hidden" />
        </div>
        <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-muted hover:bg-surface-2" aria-label="Close">
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        {/* min-h-0 + flex-1 bound the scroll area to the panel; pan-y lets the browser scroll it natively (#48) */}
        <div ref={swipe.scroller} className="no-scrollbar min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain px-5 pb-[calc(env(safe-area-inset-bottom)+24px)]">{children}</div>
      </div>
    </div>
  );
}

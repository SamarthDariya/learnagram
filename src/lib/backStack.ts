"use client";

import { useEffect, useRef } from "react";

/**
 * The phone's back button (#16). Screens are React state, so the browser has no history of its own.
 *
 * Approach: whenever anything other than the home feed is showing (another tab, a topic/path feed,
 * an open sheet), we keep exactly ONE extra history entry on top of the page's own entry, never one
 * per screen. Each such screen registers a back handler; sheets outrank screens, and among equals
 * the latest wins.
 * - The user presses back: the browser pops our entry (popstate). We run the top handler (close the
 *   sheet, or go to the home feed); if something is still showing (e.g. a sheet closed over Explore),
 *   we push the entry again, so the next back goes home.
 * - The app returns home by itself (tab bar, a sheet's close button): we call `history.back()` to
 *   take our entry off again and ignore the popstate that follows. `replaceState` would not do:
 *   the extra entry would stay, and the next back on home would land on it instead of leaving.
 * - On home with nothing registered there is no extra entry, so back leaves the app as before.
 */

export const BACK_KEY = "learnagramBack";

export type BackPriority = 0 | 1; // 0 = screen, 1 = sheet

export interface BackHistory {
  /** push our entry (same URL) */
  push(): void;
  /** go back one entry */
  back(): void;
}

interface Handler {
  run: () => void;
  priority: BackPriority;
  order: number;
}

export class BackStack {
  private handlers = new Set<Handler>();
  private order = 0;
  /** our entry is in the history above the page's own entry */
  private pushed = false;
  /** we called back() and wait for its popstate */
  private pending = false;
  private scheduled = false;

  constructor(
    private history: BackHistory,
    private schedule: (fn: () => void) => void = queueMicrotask,
  ) {}

  /** The page loaded on our entry (reload while away): the screen is home again, so take it off. */
  adoptCurrent(onOurEntry: boolean) {
    if (onOurEntry && !this.pending) {
      this.pushed = true;
      this.request();
    }
  }

  add(run: () => void, priority: BackPriority): () => void {
    const h: Handler = { run, priority, order: ++this.order };
    this.handlers.add(h);
    this.request();
    return () => {
      this.handlers.delete(h);
      this.request();
    };
  }

  /** popstate; `onOurEntry` says whether the entry now showing is ours (e.g. after forward). */
  onPop(onOurEntry: boolean) {
    const wasPushed = this.pushed;
    this.pushed = onOurEntry;
    if (this.pending) {
      this.pending = false;
    } else if (wasPushed && !onOurEntry) {
      this.top()?.run();
    }
    // let React apply the handler's state change (and its effects) before deciding to push again
    this.request();
  }

  private top(): Handler | undefined {
    let best: Handler | undefined;
    for (const h of this.handlers) {
      if (!best || h.priority > best.priority || (h.priority === best.priority && h.order > best.order)) best = h;
    }
    return best;
  }

  private request() {
    if (this.scheduled) return;
    this.scheduled = true;
    this.schedule(() => {
      this.scheduled = false;
      this.sync();
    });
  }

  /** Bring the history in line with whether anything is registered. */
  sync() {
    if (this.pending) return; // decide again once our back() has landed
    const away = this.handlers.size > 0;
    if (away && !this.pushed) {
      this.history.push();
      this.pushed = true;
    } else if (!away && this.pushed) {
      this.pending = true;
      this.pushed = false;
      this.history.back();
    }
  }
}

let shared: BackStack | null = null;

function stack(): BackStack {
  if (shared) return shared;
  const s = new BackStack(
    {
      // Next.js copies its own router state into ours, so it treats the entry as a same-page step.
      push: () => window.history.pushState({ [BACK_KEY]: true }, ""),
      back: () => window.history.back(),
    },
    // after React's effects for this update have run (a state change in a handler re-renders first)
    (fn) => setTimeout(fn, 0),
  );
  const ours = () => !!(window.history.state as Record<string, unknown> | null)?.[BACK_KEY];
  window.addEventListener("popstate", () => s.onPop(ours()));
  s.adoptCurrent(ours());
  shared = s;
  return s;
}

/** While `active`, the back button calls `onBack` (instead of leaving the app). */
export function useBackHandler(active: boolean, onBack: () => void, priority: BackPriority = 0) {
  const ref = useRef(onBack);
  useEffect(() => {
    ref.current = onBack;
  });
  useEffect(() => {
    stack(); // start listening from the first render, so a reload on our entry is tidied up
  }, []);
  useEffect(() => {
    if (!active) return;
    return stack().add(() => ref.current(), priority);
  }, [active, priority]);
}

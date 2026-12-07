"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { buildFeed, feedTitle, type FeedItem, type FeedMode } from "@/lib/feed";
import { computeStreak, todayKey, useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { GoogleButton, SignInTerms, useAccount } from "./Account";
import { Post } from "./Post";
import { ArrowLeftIcon, FlameIcon } from "./icons";

export function Feed({
  mode,
  onBackToDiscover,
  onExplore,
  onOpenConcept,
  toast,
}: {
  mode: FeedMode;
  onBackToDiscover: () => void;
  onExplore: () => void;
  onOpenConcept: (id: string) => void;
  toast: (msg: string) => void;
}) {
  const { state, hydrated, markKnown } = useStore();
  const account = useAccount();
  const scroller = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [seed, setSeed] = useState(() => Date.now() % 100000);
  const [scrolled, setScrolled] = useState(false);
  const startIndex = useRef(0);

  // Build the feed only when the mode, seed or track changes, not on every state update,
  // so cards don't reshuffle under the user's thumb.
  const stateRef = useRef(state);
  stateRef.current = state;
  const modeKey = JSON.stringify(mode);
  useEffect(() => {
    if (!hydrated) return;
    const next = buildFeed(mode, stateRef.current, seed);
    // Learning paths resume at the first concept you haven't seen.
    let start = 0;
    if (mode.kind === "path") {
      const i = next.findIndex((it) => !stateRef.current.progress[it.concept.id]);
      start = i === -1 ? 0 : i;
    }
    startIndex.current = start;
    setItems(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeKey, seed, hydrated, state.track]);

  // Position the feed before paint whenever a new list arrives. Without this the
  // browser's scroll-snap keeps whichever card was snapped before (e.g. the end card).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && items) el.scrollTo({ top: startIndex.current * el.clientHeight });
  }, [items]);

  const scrollBy = useCallback((dir: 1 | -1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ top: dir * el.clientHeight, behavior: "smooth" });
  }, []);

  // Desktop: arrow keys / j k move between cards.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input, textarea, [role=dialog]")) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        scrollBy(1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        scrollBy(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scrollBy]);

  // Daily goal celebration.
  const todayCount = state.days[todayKey()]?.length ?? 0;
  const goal = state.dailyGoal;
  const prevCount = useRef(todayCount);
  useEffect(() => {
    if (goal && prevCount.current < goal && todayCount >= goal) {
      toast(`🎉 Daily goal reached: ${goal} concepts today`);
      track("daily_goal_reached", { props: { goal } });
    }
    prevCount.current = todayCount;
  }, [todayCount, goal, toast]);

  const streak = computeStreak(state.days);
  const pct = goal ? Math.min(100, Math.round((todayCount / goal) * 100)) : 100;
  const isPath = mode.kind === "path";

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 px-4">
        {mode.kind !== "discover" ? (
          <button onClick={onBackToDiscover} className="-ml-2 rounded-full p-2 text-muted" aria-label="Back to For you">
            <ArrowLeftIcon className="h-5 w-5" />
          </button>
        ) : (
          <span className="brand-text text-lg font-extrabold tracking-tight">LearnAgram</span>
        )}
        {mode.kind !== "discover" && <span className="truncate font-semibold">{feedTitle(mode)}</span>}
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1 font-semibold text-orange-400" title="Day streak">
            <FlameIcon className="h-4 w-4" /> {streak}
          </span>
          <div className="flex items-center gap-2" title="Today's goal">
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-surface-2">
              <div className="brand-gradient h-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <span className="tabular-nums text-muted">
              {todayCount}
              {goal ? `/${goal}` : ""}
            </span>
          </div>
        </div>
      </header>

      <div
        ref={scroller}
        onScroll={() => !scrolled && setScrolled(true)}
        className="no-scrollbar min-h-0 flex-1 snap-y snap-mandatory overflow-y-scroll"
      >
        {items?.map((it, i, all) => (
          <div key={`${it.concept.id}-${i}`} className="h-full">
            <Post
              concept={it.concept}
              review={it.review}
              step={isPath ? { index: i, total: all.length } : undefined}
              firstPost={i === 0 && !scrolled}
              toast={toast}
              onMore={() => {
                track("teach_more", { conceptId: it.concept.id });
                onOpenConcept(it.concept.id);
              }}
              onKnown={() => {
                markKnown(it.concept.id);
                toast("Got it. We'll show this one less often.");
                scrollBy(1);
              }}
            />
          </div>
        ))}

        {items && (
          <section className="flex h-full snap-start flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="text-5xl">{isPath ? "🏁" : "✨"}</div>
            <h2 className="text-2xl font-bold">{isPath ? "Path complete!" : "You're all caught up"}</h2>
            <p className="text-muted">
              {items.length === 0
                ? "Nothing new here right now. You've learned or marked everything in this feed."
                : `You went through ${items.length} concept${items.length === 1 ? "" : "s"}. Come back tomorrow for reviews, or keep exploring.`}
            </p>
            <div className="flex w-full max-w-xs flex-col gap-2">
              <button onClick={onExplore} className="brand-gradient rounded-full py-3 font-semibold text-white">
                Explore topics
              </button>
              <button onClick={() => setSeed((s) => s + 1)} className="rounded-full border border-line py-3 font-medium">
                Shuffle and go again
              </button>
            </div>
            {account.status === "unauthenticated" && items.length > 0 && (
              <div className="mt-2 w-full max-w-xs border-t border-line pt-4">
                <p className="mb-2 text-sm text-muted">Don&apos;t lose your streak. Sync it to your account.</p>
                <GoogleButton className="w-full" />
                <SignInTerms />
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

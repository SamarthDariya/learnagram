"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { fetchFeedPage } from "@/lib/content";
import { feedInputFrom, feedTitle, type FeedInput, type FeedItem, type FeedMode } from "@/lib/feed";
import { addAnswer, reviewResult, type ReviewAnswers } from "@/lib/review";
import { computeStreak, todayKey, useStore } from "@/lib/store";
import { track } from "@/lib/track";
import { GoogleButton, SignInTerms, useAccount } from "./Account";
import { Post } from "./Post";
import { ArrowLeftIcon, FlameIcon } from "./icons";

export function Feed({
  mode,
  onBackToDiscover,
  onExplore,
  onChooseTrack,
  onOpenConcept,
  toast,
}: {
  mode: FeedMode;
  onBackToDiscover: () => void;
  onExplore: () => void;
  /** opens the screen with the track setting */
  onChooseTrack: () => void;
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
  /** total length of the feed and where the next page starts (null: no more pages) */
  const [total, setTotal] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  /** the first page came from posts cached on this phone because the server couldn't be reached */
  const [offline, setOffline] = useState(false);
  /** nothing is published for this feed yet, so it is empty for everyone */
  const [unpublished, setUnpublished] = useState(false);
  /** bumped for every new feed so answers for an old one are ignored */
  const feedId = useRef(0);
  /** this feed's quick-check answers by post id, for the review session's score */
  const [answers, setAnswers] = useState<ReviewAnswers>({});
  /** What the server orders the feed by, taken once when the feed starts and sent with every
   *  page, so pages line up even as the user's progress changes while they swipe. */
  const snapshot = useRef<FeedInput | null>(null);
  const loadingPage = useRef(false);

  // Start a feed only when the mode, seed or track changes, not on every state update,
  // so cards don't reshuffle under the user's thumb.
  const stateRef = useRef(state);
  stateRef.current = state;
  const modeKey = JSON.stringify(mode);
  useEffect(() => {
    if (!hydrated) return;
    const id = ++feedId.current;
    const input = feedInputFrom(stateRef.current);
    snapshot.current = input;
    loadingPage.current = true;
    setItems(null);
    setAnswers({});
    setFailed(false);
    setOffline(false);
    setUnpublished(false);
    fetchFeedPage(mode, input, seed, 0).then((page) => {
      if (id !== feedId.current) return;
      loadingPage.current = false;
      // Learning paths resume at the first concept you haven't seen.
      let start = 0;
      if (mode.kind === "path") {
        const i = page.items.findIndex((it) => !stateRef.current.progress[it.post.conceptId]);
        start = i === -1 ? 0 : i;
      }
      startIndex.current = start;
      setOffline(!!page.offline);
      setUnpublished(!!page.unpublished);
      setTotal(page.total);
      setNext(page.next);
      setItems(page.items);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeKey, seed, hydrated, state.track]);

  const loadMore = useCallback(() => {
    if (loadingPage.current || next === null || !snapshot.current) return;
    const id = feedId.current;
    loadingPage.current = true;
    setFailed(false);
    fetchFeedPage(mode, snapshot.current, seed, next).then((page) => {
      if (id !== feedId.current) return;
      loadingPage.current = false;
      if (page.offline) {
        // Couldn't reach the server: stop here and offer a retry on the end card.
        setFailed(true);
        return;
      }
      setNext(page.next);
      setItems((prev) => [...(prev ?? []), ...page.items]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modeKey, seed, next]);

  // Position the feed before paint when a new feed arrives (not when a page is appended).
  // Without this the browser's scroll-snap keeps whichever card was snapped before.
  const positionedFor = useRef(0);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !items || positionedFor.current === feedId.current) return;
    positionedFor.current = feedId.current;
    el.scrollTo({ top: startIndex.current * el.clientHeight });
  }, [items]);

  /** Fetch the next page when the user is a few posts from the end of what's loaded. */
  const PREFETCH_AHEAD = 3;
  const onScroll = () => {
    if (!scrolled) setScrolled(true);
    const el = scroller.current;
    if (!el || !items || !el.clientHeight) return;
    const index = Math.round(el.scrollTop / el.clientHeight);
    if (index >= items.length - PREFETCH_AHEAD) loadMore();
  };
  // A short first page (or a tall screen) may already be near the end.
  useEffect(() => {
    if (items && items.length <= PREFETCH_AHEAD) loadMore();
  }, [items, loadMore]);
  const more = next !== null;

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
  const isReview = mode.kind === "review";
  const result = reviewResult(answers, total);
  /** Which card closes the feed, once everything is loaded. A review session gets its score,
   *  unless the phone is offline with nothing saved: then the usual "You're offline" card. */
  const nothingSaved = offline && total === 0;
  /** the whole track is empty, so there is nothing to explore either */
  const emptyTrack = unpublished && mode.kind === "discover";
  const endCard = !items || more ? null : isReview && !nothingSaved ? "review" : "feed";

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
        {mode.kind !== "discover" && <span className="truncate font-semibold">{feedTitle(mode, items?.[0]?.post)}</span>}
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
        onScroll={onScroll}
        className="no-scrollbar min-h-0 flex-1 snap-y snap-mandatory overflow-y-scroll"
      >
        {items?.map((it, i, all) => (
          <div key={`${it.post.id}-${i}`} className="h-full">
            <Post
              post={it.post}
              review={it.review}
              step={isPath || isReview ? { index: i, total: isReview ? total : all.length } : undefined}
              firstPost={i === 0 && !scrolled}
              toast={toast}
              onMore={() => {
                track("teach_more", { conceptId: it.post.conceptId, props: { post: it.post.id } });
                onOpenConcept(it.post.id);
              }}
              onKnown={() => {
                markKnown(it.post.conceptId);
                toast("Got it. We'll show this one less often.");
                scrollBy(1);
              }}
              onAnswer={(ok) => setAnswers((a) => addAnswer(a, it.post.id, ok))}
            />
          </div>
        ))}

        {!items && <Loading />}

        {items && more && (
          <section className="flex h-full snap-start flex-col items-center justify-center gap-4 px-8 text-center">
            {failed ? (
              <>
                <p className="text-muted">Couldn&apos;t load more posts. Check your connection.</p>
                <button
                  onClick={() => {
                    setFailed(false);
                    loadMore();
                  }}
                  className="rounded-full border border-line px-6 py-3 font-medium"
                >
                  Try again
                </button>
              </>
            ) : (
              <Loading />
            )}
          </section>
        )}

        {endCard === "review" && (
          <section className="flex h-full snap-start flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="text-5xl">{result.answered ? "🧠" : "✨"}</div>
            <h2 className="text-2xl font-bold">{result.title}</h2>
            <p className="text-muted">{result.text}</p>
            {offline && <p className="text-sm text-muted">You&apos;re offline, so this only covers posts saved on this phone.</p>}
            <button onClick={onBackToDiscover} className="brand-gradient w-full max-w-xs rounded-full py-3 font-semibold text-white">
              Back to For you
            </button>
          </section>
        )}

        {endCard === "feed" && (
          <section className="flex h-full snap-start flex-col items-center justify-center gap-4 px-8 text-center">
            <div className="text-5xl">{offline ? "📴" : unpublished ? "🌱" : isPath ? "🏁" : "✨"}</div>
            <h2 className="text-2xl font-bold">{offline ? "You're offline" : unpublished ? `No posts ${emptyTrack ? "in this track" : "here"} yet` : isPath ? "Path complete!" : "You're all caught up"}</h2>
            <p className="text-muted">
              {offline
                ? total === 0
                  ? "No posts are saved on this phone yet. Connect to the internet to load some."
                  : `That's the ${total} post${total === 1 ? "" : "s"} saved on this phone. Connect to the internet for more.`
                : unpublished
                  ? emptyTrack
                    ? "We're still writing them. Pick another track under Settings in Progress."
                    : "We're still writing them. Try another topic for now."
                : total === 0
                  ? "Nothing new here right now. You've learned or marked everything in this feed."
                  : `You went through ${total} concept${total === 1 ? "" : "s"}. Come back tomorrow for reviews, or keep exploring.`}
            </p>
            <div className="flex w-full max-w-xs flex-col gap-2">
              <button onClick={emptyTrack ? onChooseTrack : onExplore} className="brand-gradient rounded-full py-3 font-semibold text-white">
                {emptyTrack ? "Choose another track" : "Explore topics"}
              </button>
              <button onClick={() => setSeed((s) => s + 1)} className="rounded-full border border-line py-3 font-medium">
                {offline || unpublished ? "Try again" : "Shuffle and go again"}
              </button>
            </div>
            {account.status === "unauthenticated" && total > 0 && (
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

function Loading() {
  return (
    <div className="flex h-full items-center justify-center" role="status" aria-label="Loading posts">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
    </div>
  );
}

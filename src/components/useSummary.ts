"use client";

import { useEffect, useState } from "react";
import { fetchSummary, type Summary } from "@/lib/content";
import { feedInputFrom } from "@/lib/feed";
import { missedConcepts } from "@/lib/needsWork";
import { useStore } from "@/lib/store";

/** Reviews become due as time passes, so refresh this often while the screen is open. */
const REFRESH_MS = 60_000;

/**
 * Topic counts and reviews due for the user's track, fetched while a screen is on show.
 * Refetched when the track changes, the user has seen more posts, or a minute has passed.
 */
export function useSummary(active: boolean): Summary | null {
  const { state } = useStore();
  const [summary, setSummary] = useState<{ track: string; value: Summary } | null>(null);
  const seenCount = Object.keys(state.progress).length;
  const track = state.track;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => setTick((n) => n + 1), REFRESH_MS);
    return () => clearInterval(t);
  }, [active]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    fetchSummary(feedInputFrom(state), missedConcepts(state)).then((value) => live && value && setSummary({ track, value }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, track, seenCount, tick]);
  return summary?.track === track ? summary.value : null;
}

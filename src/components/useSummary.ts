"use client";

import { useEffect, useState } from "react";
import { fetchSummary, type Summary } from "@/lib/content";
import { feedInputFrom } from "@/lib/feed";
import { useStore } from "@/lib/store";

/**
 * Topic counts and reviews due for the user's track, fetched while a screen is on show.
 * Refetched when the track changes or the user has seen more posts.
 */
export function useSummary(active: boolean): Summary | null {
  const { state } = useStore();
  const [summary, setSummary] = useState<{ track: string; value: Summary } | null>(null);
  const seenCount = Object.keys(state.progress).length;
  const track = state.track;
  useEffect(() => {
    if (!active) return;
    let live = true;
    fetchSummary(feedInputFrom(state)).then((value) => live && value && setSummary({ track, value }));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, track, seenCount]);
  return summary?.track === track ? summary.value : null;
}

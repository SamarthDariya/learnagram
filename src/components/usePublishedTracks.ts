"use client";

import { useEffect, useState } from "react";
import type { TrackId } from "@/content/types";
import { fetchPublishedTracks } from "@/lib/content";

/**
 * Says whether a track has published posts, refetched each time the screen is shown.
 * True for every track until the server answers, or if it can't be reached.
 */
export function usePublishedTracks(active = true): (id: TrackId) => boolean {
  const [tracks, setTracks] = useState<TrackId[] | null>(null);
  useEffect(() => {
    if (!active) return;
    let live = true;
    fetchPublishedTracks().then((t) => live && t && setTracks(t));
    return () => {
      live = false;
    };
  }, [active]);
  return (id) => !tracks || tracks.includes(id);
}

"use client";

import { useState } from "react";
import { topicById } from "@/content/topics";
import type { Summary } from "@/lib/content";
import { missedConcepts } from "@/lib/needsWork";
import { useStore } from "@/lib/store";
import { TOPIC_COLOR } from "./topicStyle";

const SHORT = 3;

/** Concepts whose last quick check was wrong. Tapping one opens its post. Hidden when there are none. */
export function NeedsWork({ missed, onOpen }: { missed: Summary["missed"]; onOpen: (postId: string) => void }) {
  const { state } = useStore();
  const [all, setAll] = useState(false);
  // the server's list may be a little old: drop what has been answered correctly since
  const still = new Set(missedConcepts(state));
  const list = (missed ?? []).filter((m) => still.has(m.conceptId));
  if (!list.length) return null;

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-sm font-semibold">Needs work</p>
      <p className="mt-0.5 mb-3 text-sm text-muted">You missed these quick checks. Answer one correctly to clear it.</p>
      <div className="grid gap-2">
        {(all ? list : list.slice(0, SHORT)).map((m) => (
          <button key={m.id} onClick={() => onOpen(m.id)} className="rounded-xl bg-surface-2 px-3 py-2.5 text-left">
            <p className="text-xs font-semibold" style={{ color: TOPIC_COLOR[m.topic] }}>
              {topicById(m.topic)?.emoji} {topicById(m.topic)?.name}
            </p>
            <p className="font-medium">{m.title}</p>
          </button>
        ))}
      </div>
      {list.length > SHORT && (
        <button onClick={() => setAll((v) => !v)} aria-expanded={all} className="mt-2 w-full py-2 text-sm font-medium text-muted">
          {all ? "Show less" : `Show all ${list.length}`}
        </button>
      )}
    </div>
  );
}

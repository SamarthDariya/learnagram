"use client";

import { topicById } from "@/content/topics";
import { usePosts } from "@/lib/content";
import { useStore } from "@/lib/store";
import { BookmarkIcon } from "./icons";
import { TOPIC_COLOR } from "./topicStyle";

export function SavedView({ onOpenConcept }: { onOpenConcept: (id: string) => void }) {
  const { state } = useStore();
  const { posts: saved, loading } = usePosts(state.bookmarks);

  return (
    <div className="no-scrollbar h-full overflow-y-auto px-4 pt-4 pb-6">
      <div className="mx-auto max-w-xl">
        <h1 className="mb-4 text-2xl font-bold">Saved</h1>
        {saved.length === 0 && loading ? (
          <div className="flex justify-center py-16" role="status" aria-label="Loading saved posts">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
          </div>
        ) : saved.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center text-muted">
            <BookmarkIcon className="h-10 w-10" />
            <p>Nothing saved yet. Tap the bookmark on any card to keep it here.</p>
          </div>
        ) : (
          <div className="grid gap-2">
            {saved.map((c) => (
              <button key={c.id} onClick={() => onOpenConcept(c.id)} className="rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
                <p className="text-xs font-semibold" style={{ color: TOPIC_COLOR[c.topic] }}>
                  {topicById(c.topic)?.emoji} {topicById(c.topic)?.name}
                </p>
                <p className="font-semibold">{c.title}</p>
                <p className="line-clamp-2 text-sm text-muted">{c.takeaway}</p>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

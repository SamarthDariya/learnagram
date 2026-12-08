"use client";

import { track } from "@/lib/track";
import type { PostView } from "@/content/types";
import { Sheet } from "./Sheet";

const REASONS = [
  { id: "wrong", label: "Wrong formula, number or fact" },
  { id: "diagram", label: "The diagram is wrong or misleading" },
  { id: "quiz", label: "The quick-check answer is wrong" },
  { id: "unclear", label: "Confusing or hard to follow" },
  { id: "typo", label: "Typo" },
] as const;

/**
 * "Report a mistake" for one post. Posts are checked before they go live, but users
 * catch what we miss; reports are listed by `npm run metrics`.
 */
export function ReportSheet({
  open,
  onClose,
  post,
  slide,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  post: Pick<PostView, "id" | "conceptId" | "version">;
  /** which slide was showing, e.g. "timeline" */
  slide: string;
  onSent: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Report a mistake">
      <p className="mb-3 text-sm text-muted">What&apos;s wrong with this post? We&apos;ll check and fix it.</p>
      <div className="grid gap-2">
        {REASONS.map((r) => (
          <button
            key={r.id}
            onClick={() => {
              // the version tells us whether a report is about text we've already fixed
              track("report", { conceptId: post.conceptId, props: { post: post.id, v: post.version, reason: r.id, slide } });
              onClose();
              onSent();
            }}
            className="rounded-2xl border border-line bg-surface-2 px-4 py-3 text-left text-[15px] hover:border-accent"
          >
            {r.label}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

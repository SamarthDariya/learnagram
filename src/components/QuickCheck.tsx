"use client";

import { useState } from "react";
import type { QuickCheck as QC } from "@/content/types";

/** Question first, answer after interaction (PRD §7–8). */
export function QuickCheck({ q, onAnswer, startOpen = false }: { q: QC; onAnswer: (correct: boolean) => void; startOpen?: boolean }) {
  const [open, setOpen] = useState(startOpen);
  const [picked, setPicked] = useState<number | null>(null);

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full rounded-2xl border border-dashed border-line px-4 py-3 text-left text-sm font-medium text-muted hover:border-accent hover:text-fg"
      >
        🧩 Quick check — test yourself
      </button>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="mb-3 text-sm font-semibold">{q.prompt}</p>
      <div className="grid gap-2">
        {q.options.map((opt, i) => {
          const answered = picked !== null;
          const isRight = i === q.answer;
          const isPicked = i === picked;
          const tone = !answered
            ? "border-line hover:border-accent"
            : isRight
              ? "border-good bg-good/15"
              : isPicked
                ? "border-bad bg-bad/15"
                : "border-line opacity-50";
          return (
            <button
              key={i}
              disabled={answered}
              onClick={() => {
                setPicked(i);
                onAnswer(i === q.answer);
              }}
              className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${tone}`}
            >
              {opt}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <p className="anim-fade mt-3 text-sm text-muted">
          <span className={picked === q.answer ? "font-semibold text-good" : "font-semibold text-bad"}>
            {picked === q.answer ? "Correct. " : "Not quite. We'll bring this back soon. "}
          </span>
          {q.why}
        </p>
      )}
    </div>
  );
}

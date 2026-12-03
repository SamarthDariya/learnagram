"use client";

import { useState } from "react";
import { TOPICS } from "@/content/topics";
import type { Difficulty, TopicId } from "@/content/types";
import { useStore } from "@/lib/store";

const SUBJECTS = [
  { id: "se", label: "Software Engineering", emoji: "💻", active: true },
  { id: "math", label: "Mathematics", emoji: "📐", active: false },
  { id: "finance", label: "Finance", emoji: "📈", active: false },
  { id: "science", label: "Science", emoji: "🔬", active: false },
];

const LEVELS: { value: Difficulty; label: string; desc: string }[] = [
  { value: 1, label: "Beginner", desc: "Student or early in my career" },
  { value: 2, label: "Intermediate", desc: "I ship production code" },
  { value: 3, label: "Advanced", desc: "I design systems" },
];

const GOALS: { value: number | null; label: string; desc: string }[] = [
  { value: 5, label: "5 min a day", desc: "≈ 5 concepts" },
  { value: 10, label: "10 min a day", desc: "≈ 10 concepts" },
  { value: 20, label: "20 min a day", desc: "≈ 20 concepts" },
  { value: null, label: "No limit", desc: "Just let me scroll" },
];

/** Three quick screens, then straight into the feed (PRD §10, under 30 seconds). */
export function Onboarding() {
  const { completeOnboarding } = useStore();
  const [step, setStep] = useState(0);
  const [interests, setInterests] = useState<TopicId[]>([]);
  const [level, setLevel] = useState<Difficulty>(1);

  const option = (selected: boolean) =>
    `w-full rounded-2xl border px-4 py-4 text-left transition ${selected ? "border-accent bg-accent/15" : "border-line bg-surface hover:border-accent/60"}`;

  return (
    <div className="mx-auto flex h-full max-w-md flex-col px-6 pt-[calc(env(safe-area-inset-top)+28px)] pb-[calc(env(safe-area-inset-bottom)+24px)]">
      <div className="mb-8 flex items-center justify-between">
        <span className="brand-text text-2xl font-extrabold tracking-tight">LearnAgram</span>
        <div className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`h-1.5 w-6 rounded-full ${i <= step ? "brand-gradient" : "bg-surface-2"}`} />
          ))}
        </div>
      </div>

      {step === 0 && (
        <div className="anim-fade flex flex-1 flex-col">
          <h1 className="text-3xl font-bold tracking-tight">What do you want to learn?</h1>
          <p className="mt-2 text-muted">One swipe = one useful thing learned.</p>
          <div className="mt-6 grid gap-3">
            {SUBJECTS.map((s) => (
              <button key={s.id} disabled={!s.active} className={`${option(s.active)} disabled:opacity-40`} onClick={() => setStep(1)}>
                <span className="mr-2">{s.emoji}</span>
                <span className="font-semibold">{s.label}</span>
                {!s.active && <span className="float-right text-xs text-muted">Soon</span>}
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="anim-fade flex flex-1 flex-col">
          <h1 className="text-3xl font-bold tracking-tight">What&apos;s your level?</h1>
          <div className="mt-6 grid gap-3">
            {LEVELS.map((l) => (
              <button key={l.value} className={option(level === l.value)} onClick={() => setLevel(l.value)}>
                <div className="font-semibold">{l.label}</div>
                <div className="text-sm text-muted">{l.desc}</div>
              </button>
            ))}
          </div>
          <p className="mt-6 mb-3 text-sm font-semibold text-muted">Anything you&apos;re especially into? (optional)</p>
          <div className="flex flex-wrap gap-2">
            {TOPICS.map((t) => {
              const on = interests.includes(t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => setInterests((xs) => (on ? xs.filter((x) => x !== t.id) : [...xs, t.id]))}
                  className={`rounded-full border px-3 py-1.5 text-sm ${on ? "border-accent bg-accent/15" : "border-line"}`}
                >
                  {t.emoji} {t.name}
                </button>
              );
            })}
          </div>
          <button onClick={() => setStep(2)} className="brand-gradient mt-auto rounded-full py-3.5 font-semibold text-white">
            Continue
          </button>
        </div>
      )}

      {step === 2 && (
        <div className="anim-fade flex flex-1 flex-col">
          <h1 className="text-3xl font-bold tracking-tight">How much time do you want to learn?</h1>
          <div className="mt-6 grid gap-3">
            {GOALS.map((g) => (
              <button key={g.label} className={option(false)} onClick={() => completeOnboarding({ level, dailyGoal: g.value, interests })}>
                <div className="font-semibold">{g.label}</div>
                <div className="text-sm text-muted">{g.desc}</div>
              </button>
            ))}
          </div>
          <p className="mt-auto text-center text-xs text-muted">No account needed. Your progress is saved on this device.</p>
        </div>
      )}
    </div>
  );
}

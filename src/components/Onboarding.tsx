"use client";

import { useEffect, useState } from "react";
import { topicsIn, trackById, TRACKS } from "@/content/topics";
import type { Difficulty, PathCard, TopicId, TrackId } from "@/content/types";
import { fetchSuggestedPaths } from "@/lib/content";
import { useStore } from "@/lib/store";
import { usePublishedTracks } from "./usePublishedTracks";

const SOON = [
  { label: "JEE Maths", emoji: "📐" },
  { label: "JEE Chemistry", emoji: "🧪" },
];

const GOALS: { value: number | null; label: string; desc: string }[] = [
  { value: 5, label: "5 min a day", desc: "≈ 5 concepts" },
  { value: 10, label: "10 min a day", desc: "≈ 10 concepts" },
  { value: 20, label: "20 min a day", desc: "≈ 20 concepts" },
  { value: null, label: "No limit", desc: "Just let me scroll" },
];

/** Three quick screens, a suggested learning path if the track has any, then the feed (PRD §10, under 30 seconds). */
export function Onboarding({ onStartPath }: { onStartPath: (path: PathCard) => void }) {
  const { completeOnboarding } = useStore();
  const [step, setStep] = useState(0);
  const [track, setTrack] = useState<TrackId>("se");
  const [interests, setInterests] = useState<TopicId[]>([]);
  const [level, setLevel] = useState<Difficulty>(1);
  const isPublished = usePublishedTracks();
  const [goal, setGoal] = useState<number | null>(null);
  /** null while loading; empty when the track has none or the server can't be reached */
  const [paths, setPaths] = useState<PathCard[] | null>(null);
  const levels = trackById(track).levels;

  // Fetched while the goal question is on screen, so they're usually ready for the last step.
  // The answers can't change after that: there's no way back from here.
  const wantPaths = step >= 2;
  useEffect(() => {
    if (!wantPaths) return;
    let live = true;
    fetchSuggestedPaths(track, level, interests).then((p) => live && setPaths(p));
    return () => {
      live = false;
    };
  }, [wantPaths, track, level, interests]);

  const finish = (dailyGoal: number | null) => completeOnboarding({ track, level, dailyGoal, interests });
  const pickGoal = (g: number | null) => {
    if (paths?.length === 0) return finish(g);
    setGoal(g);
    setStep(3);
  };
  // Nothing to suggest after all: straight to the feed.
  const nothingToSuggest = step === 3 && paths?.length === 0;
  useEffect(() => {
    if (nothingToSuggest) completeOnboarding({ track, level, dailyGoal: goal, interests });
  }, [nothingToSuggest, completeOnboarding, track, level, goal, interests]);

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
            {TRACKS.map((t) => (
              <button
                key={t.id}
                disabled={!isPublished(t.id)}
                className={`${option(false)} disabled:opacity-40`}
                onClick={() => {
                  setTrack(t.id);
                  setInterests([]);
                  setStep(1);
                }}
              >
                <div>
                  <span className="mr-2">{t.emoji}</span>
                  <span className="font-semibold">{t.name}</span>
                  {!isPublished(t.id) && <span className="float-right text-xs text-muted">Soon</span>}
                </div>
                <div className="mt-0.5 text-sm text-muted">{t.blurb}</div>
              </button>
            ))}
            {SOON.map((s) => (
              <button key={s.label} disabled className={`${option(false)} disabled:opacity-40`}>
                <span className="mr-2">{s.emoji}</span>
                <span className="font-semibold">{s.label}</span>
                <span className="float-right text-xs text-muted">Soon</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="anim-fade flex flex-1 flex-col">
          <h1 className="text-3xl font-bold tracking-tight">What&apos;s your level?</h1>
          <div className="mt-6 grid gap-3">
            {([1, 2, 3] as Difficulty[]).map((d) => (
              <button key={d} className={option(level === d)} onClick={() => setLevel(d)}>
                <div className="font-semibold">{levels[d].label}</div>
                <div className="text-sm text-muted">{levels[d].desc}</div>
              </button>
            ))}
          </div>
          <p className="mt-6 mb-3 text-sm font-semibold text-muted">Anything you&apos;re especially into? (optional)</p>
          <div className="flex flex-wrap gap-2">
            {topicsIn(track).map((t) => {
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
              <button key={g.label} className={option(false)} onClick={() => pickGoal(g.value)}>
                <div className="font-semibold">{g.label}</div>
                <div className="text-sm text-muted">{g.desc}</div>
              </button>
            ))}
          </div>
          <p className="mt-auto text-center text-xs text-muted">No account needed. Your progress is saved on this device.</p>
        </div>
      )}

      {step === 3 && (
        <div className="anim-fade flex flex-1 flex-col">
          <h1 className="text-3xl font-bold tracking-tight">Want a place to start?</h1>
          <p className="mt-2 text-muted">A learning path takes you through one subject in order.</p>
          <div className="mt-6 grid gap-3">
            {!paths && (
              <div className="flex justify-center py-10" role="status" aria-label="Finding learning paths">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
              </div>
            )}
            {paths?.map((p) => (
              <button
                key={p.id}
                className={option(false)}
                onClick={() => {
                  finish(goal);
                  onStartPath(p);
                }}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold">{p.name}</span>
                  <span className="shrink-0 text-xs text-muted">{p.postIds.length} posts</span>
                </div>
                <div className="mt-0.5 text-sm text-muted">{p.description}</div>
              </button>
            ))}
          </div>
          <button onClick={() => finish(goal)} className="brand-gradient mt-auto rounded-full py-3.5 font-semibold text-white">
            Just show me the feed
          </button>
          <p className="mt-3 text-center text-xs text-muted">Every path is also in Explore.</p>
        </div>
      )}
    </div>
  );
}

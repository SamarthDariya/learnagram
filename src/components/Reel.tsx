"use client";

import { useEffect, useRef, useState } from "react";
import type { SceneId } from "@/content/types";
import { DOUBLE_TAP_MS } from "@/lib/gestures";
import { useScene } from "@/visuals/registry";

/** How long each step of a reel stays on screen. */
const STEP_MS = 3200;

/**
 * "Video" made in code: plays a diagram step by step with captions while `active`.
 * Tap to pause or resume; tap again at the end to replay.
 */
export function Reel({ visual, color, active }: { visual: { scene: SceneId; steps: string[] }; color: string; active: boolean }) {
  // diagram code loads with the post; until then the captions still play
  const Scene = useScene(visual.scene)?.Scene;
  const last = visual.steps.length - 1;
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  /** bumped on every (re)start so the progress bar animations restart too */
  const [run, setRun] = useState(0);

  // Start from the beginning each time the reel comes on screen.
  useEffect(() => {
    if (active) {
      setStep(0);
      setPaused(false);
      setRun((r) => r + 1);
    }
  }, [active]);

  // Time left on the current step, so pausing and resuming matches the progress bar.
  const remaining = useRef(STEP_MS);
  useEffect(() => {
    remaining.current = STEP_MS;
  }, [step, run]);
  useEffect(() => {
    if (!active || paused || step >= last) return;
    const started = performance.now();
    const t = setTimeout(() => setStep((s) => s + 1), remaining.current);
    return () => {
      clearTimeout(t);
      remaining.current = Math.max(0, remaining.current - (performance.now() - started));
    };
  }, [active, paused, step, last, run]);

  const done = step >= last;
  const toggle = () => {
    if (done) {
      setStep(0);
      setPaused(false);
      setRun((r) => r + 1);
    } else setPaused((p) => !p);
  };
  // A single tap pauses; a double tap is "save" (handled by the post), so wait to tell them apart.
  const tapTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const onTap = () => {
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = undefined;
      return;
    }
    tapTimer.current = setTimeout(() => {
      tapTimer.current = undefined;
      toggle();
    }, DOUBLE_TAP_MS);
  };
  useEffect(() => () => clearTimeout(tapTimer.current), []);

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1 px-1 pb-2" aria-hidden>
        {visual.steps.map((_, i) => (
          <div key={`${i}-${run}`} className="h-1 flex-1 overflow-hidden rounded-full bg-white/15">
            <div
              className="reel-bar h-full rounded-full"
              style={{
                background: color,
                width: i < step || (i === step && done) ? "100%" : i === step ? undefined : "0%",
                animation: i === step && !done && active ? `reel-fill ${STEP_MS}ms linear forwards` : undefined,
                animationPlayState: paused ? "paused" : "running",
              }}
            />
          </div>
        ))}
      </div>

      <div
        role="button"
        tabIndex={0}
        onClick={onTap}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          }
        }}
        className="relative min-h-0 flex-1 cursor-pointer"
        aria-label={done ? "Replay" : paused ? "Play" : "Pause"}
      >
        {active && Scene && <Scene step={step} color={color} />}
        {(paused || done) && (
          <span className="anim-fade absolute right-1 bottom-1 rounded-full bg-black/60 px-3 py-1 text-xs font-semibold text-white">
            {done ? "↻ Replay" : "▶ Play"}
          </span>
        )}
      </div>

      <p key={step} className="anim-fade min-h-[3.2em] px-1 pt-2 text-center text-[15px] leading-snug font-medium text-balance" aria-live="polite">
        {visual.steps[step]}
      </p>
    </div>
  );
}

"use client";

import { useEffect, useState, type ReactNode } from "react";

/**
 * Building blocks for diagrams drawn in code (SVG). Scenes in ./scenes.tsx combine them
 * and decide what is visible at each step of the reel.
 * Coordinates use a fixed 360 × 240 canvas that scales to any screen.
 */

export const W = 360;
export const H = 240;
export type Pt = [number, number];

export interface SceneProps {
  /** current step of the reel, from 0 */
  step: number;
  /** topic accent colour */
  color: string;
}

const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function SceneSvg({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={label}
      className="h-full w-full"
      fontFamily="var(--font-geist-sans), system-ui, sans-serif"
    >
      {children}
    </svg>
  );
}

/** Fades and slides its children in when `show` turns true. */
export function Appear({ show = true, delay = 0, children }: { show?: boolean; delay?: number; children: ReactNode }) {
  return (
    <g
      style={{
        opacity: show ? 1 : 0,
        transform: show ? "translateY(0)" : "translateY(6px)",
        transition: `opacity 0.45s ease ${delay}s, transform 0.45s ease ${delay}s`,
      }}
    >
      {children}
    </g>
  );
}

/** A box with a label, centred on (x, y). */
export function Node({
  x,
  y,
  w = 92,
  h = 44,
  label,
  sub,
  color,
  glow = false,
  bad = false,
  show = true,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
  label: string;
  sub?: string;
  color: string;
  glow?: boolean;
  bad?: boolean;
  show?: boolean;
}) {
  const stroke = bad ? "var(--bad)" : glow ? color : "var(--border)";
  return (
    <Appear show={show}>
      {glow && !bad && <rect x={x - w / 2 - 4} y={y - h / 2 - 4} width={w + 8} height={h + 8} rx={15} fill={color} opacity={0.14} />}
      <rect
        x={x - w / 2}
        y={y - h / 2}
        width={w}
        height={h}
        rx={12}
        fill="var(--surface-2)"
        stroke={stroke}
        strokeWidth={glow || bad ? 2 : 1.5}
        style={{ transition: "stroke 0.3s" }}
      />
      <text x={x} y={sub ? y - 3 : y + 4.5} textAnchor="middle" fontSize={13} fontWeight={700} fill={bad ? "var(--bad)" : "var(--text)"}>
        {label}
      </text>
      {sub && (
        <text x={x} y={y + 12} textAnchor="middle" fontSize={9.5} fill="var(--muted)">
          {sub}
        </text>
      )}
    </Appear>
  );
}

/** A straight arrow from `from` to `to`. */
export function Arrow({ from, to, color = "var(--border)", show = true, dashed = false }: { from: Pt; to: Pt; color?: string; show?: boolean; dashed?: boolean }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const head = 7;
  const p1: Pt = [x2 - head * Math.cos(a - 0.45), y2 - head * Math.sin(a - 0.45)];
  const p2: Pt = [x2 - head * Math.cos(a + 0.45), y2 - head * Math.sin(a + 0.45)];
  return (
    <Appear show={show}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.75} strokeDasharray={dashed ? "4 4" : undefined} />
      <polygon points={`${x2},${y2} ${p1.join(",")} ${p2.join(",")}`} fill={color} />
    </Appear>
  );
}

/** A small coloured label, e.g. "MISS" or "429". */
export function Badge({ x, y, text, tone, show = true }: { x: number; y: number; text: string; tone: string; show?: boolean }) {
  const w = text.length * 6.4 + 14;
  return (
    <Appear show={show}>
      <rect x={x - w / 2} y={y - 10} width={w} height={20} rx={10} fill={tone} opacity={0.2} />
      <text x={x} y={y + 4} textAnchor="middle" fontSize={10.5} fontWeight={700} fill={tone}>
        {text}
      </text>
    </Appear>
  );
}

/** Caption text inside a scene. */
export function Label({ x, y, text, show = true, size = 10.5, anchor = "middle" }: { x: number; y: number; text: string; show?: boolean; size?: number; anchor?: "start" | "middle" | "end" }) {
  return (
    <Appear show={show}>
      <text x={x} y={y} textAnchor={anchor} fontSize={size} fill="var(--muted)">
        {text}
      </text>
    </Appear>
  );
}

function pointAt(path: Pt[], t: number): Pt {
  if (path.length === 1) return path[0];
  const seg = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1]));
  const total = seg.reduce((a, b) => a + b, 0);
  let d = t * total;
  for (let i = 0; i < seg.length; i++) {
    if (d <= seg[i] || i === seg.length - 1) {
      const k = seg[i] ? Math.min(1, d / seg[i]) : 1;
      return [path[i][0] + (path[i + 1][0] - path[i][0]) * k, path[i][1] + (path[i + 1][1] - path[i][1]) * k];
    }
    d -= seg[i];
  }
  return path[path.length - 1];
}

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Runs t from 0 to 1 over `dur` ms (after `delay`) while `run` is true. */
export function useProgress(run: boolean, dur: number, delay = 0) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!run) {
      setT(0);
      return;
    }
    if (prefersReducedMotion()) {
      setT(1);
      return;
    }
    setT(0);
    let raf = 0;
    const start = performance.now() + delay;
    const tick = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / dur));
      setT(p);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run, dur, delay]);
  return t;
}

/**
 * A labelled message travelling along `path` while `run` is true.
 * It waits at the start during `delay` and fades out as it arrives (the target lights up instead).
 */
export function Packet({ path, run, color, label, dur = 1100, delay = 0 }: { path: Pt[]; run: boolean; color: string; label?: string; dur?: number; delay?: number }) {
  const t = useProgress(run, dur, delay);
  if (!run || (t === 0 && delay > 0) || t >= 1) return null;
  const [x, y] = pointAt(path, ease(t));
  const w = label ? label.length * 6 + 16 : 12;
  const opacity = t > 0.8 ? (1 - t) / 0.2 : 1;
  return (
    <g transform={`translate(${x} ${y})`} opacity={opacity}>
      <rect x={-w / 2 - 3} y={-12} width={w + 6} height={24} rx={12} fill={color} opacity={0.18} />
      <rect x={-w / 2} y={-9} width={w} height={18} rx={9} fill={color} />
      {label && (
        <text y={3.8} textAnchor="middle" fontSize={10} fontWeight={700} fill="#0b0b10">
          {label}
        </text>
      )}
    </g>
  );
}

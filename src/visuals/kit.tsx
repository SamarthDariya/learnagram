"use client";

import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";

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

/** A scene and how many steps it has (Concept.visual.steps must have that many captions). */
export interface SceneDef {
  steps: number;
  Scene: (p: SceneProps) => ReactElement;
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

export function pointAt(path: Pt[], t: number): Pt {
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

export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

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

/**
 * Moves smoothly to `target` whenever it changes (e.g. a charge sliding to a new distance).
 * With reduced motion it jumps straight there.
 */
export function useTween(target: number, dur = 900) {
  const [v, setV] = useState(target);
  const cur = useRef(target);
  useEffect(() => {
    const from = cur.current;
    if (from === target) return;
    if (prefersReducedMotion()) {
      cur.current = target;
      setV(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / dur);
      cur.current = from + (target - from) * ease(p);
      setV(cur.current);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, dur]);
  return v;
}

/** Seconds since `run` turned true, ticking every frame (0 while stopped or with reduced motion). */
export function useClock(run: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    setT(0);
    if (!run || prefersReducedMotion()) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setT((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [run]);
  return t;
}

/** A force / field / velocity arrow. Thicker than Arrow, with an optional label at the tip. */
export function Vec({ from, to, color, width = 2.5, label, show = true }: { from: Pt; to: Pt; color: string; width?: number; label?: string; show?: boolean }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 2) return null;
  const a = Math.atan2(y2 - y1, x2 - x1);
  const head = Math.min(9, len * 0.6);
  const base: Pt = [x2 - head * 0.8 * Math.cos(a), y2 - head * 0.8 * Math.sin(a)];
  const p1: Pt = [x2 - head * Math.cos(a - 0.5), y2 - head * Math.sin(a - 0.5)];
  const p2: Pt = [x2 - head * Math.cos(a + 0.5), y2 - head * Math.sin(a + 0.5)];
  return (
    <Appear show={show}>
      <line x1={x1} y1={y1} x2={base[0]} y2={base[1]} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <polygon points={`${x2},${y2} ${p1.join(",")} ${p2.join(",")}`} fill={color} />
      {label && (
        <text x={x2 + 12 * Math.cos(a)} y={y2 + 12 * Math.sin(a) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={color}>
          {label}
        </text>
      )}
    </Appear>
  );
}

export const POS = "#f87171";
export const NEG = "#60a5fa";

/** A point charge: red with + or blue with −. */
export function Charge({ x, y, sign, r = 14, label, show = true }: { x: number; y: number; sign: 1 | -1; r?: number; label?: string; show?: boolean }) {
  const c = sign > 0 ? POS : NEG;
  return (
    <Appear show={show}>
      <circle cx={x} cy={y} r={r + 5} fill={c} opacity={0.18} />
      <circle cx={x} cy={y} r={r} fill={c} />
      <text x={x} y={y + r * 0.4} textAnchor="middle" fontSize={r * 1.25} fontWeight={800} fill="#0b0b10">
        {sign > 0 ? "+" : "−"}
      </text>
      {label && (
        <text x={x} y={y + r + 17} textAnchor="middle" fontSize={11} fill="var(--muted)">
          {label}
        </text>
      )}
    </Appear>
  );
}

/** A wire from `from` to `to` with a resistor zigzag in the middle and an optional label beside it. */
export function Resistor({ from, to, label, color = "var(--text)", labelSide = 1 }: { from: Pt; to: Pt; label?: string; color?: string; labelSide?: 1 | -1 }) {
  const [x1, y1] = from;
  const [x2, y2] = to;
  const len = Math.hypot(x2 - x1, y2 - y1);
  const u: Pt = [(x2 - x1) / len, (y2 - y1) / len];
  const n: Pt = [-u[1], u[0]];
  const at = (d: number, off = 0): Pt => [x1 + u[0] * d + n[0] * off, y1 + u[1] * d + n[1] * off];
  const zig = Math.min(40, len * 0.5);
  const s = (len - zig) / 2;
  const pts: Pt[] = [from, at(s)];
  for (let i = 0; i < 6; i++) pts.push(at(s + (zig * (i + 0.5)) / 6, i % 2 ? -6 : 6));
  pts.push(at(s + zig), to);
  const lp = at(len / 2, labelSide * 17);
  return (
    <g>
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--muted)" strokeWidth={1.75} strokeLinejoin="round" />
      {label && (
        <text x={lp[0]} y={lp[1] + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill={color}>
          {label}
        </text>
      )}
    </g>
  );
}

/** A plain wire through the given points. */
export function Wire({ points }: { points: Pt[] }) {
  return <polyline points={points.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--muted)" strokeWidth={1.75} strokeLinejoin="round" />;
}

/** A cell: long thin plate (+) and short thick plate (−), centred on (x, y), across a wire running sideways or up/down. */
export function Cell({ x, y, vertical = false, flip = false }: { x: number; y: number; vertical?: boolean; flip?: boolean }) {
  // `vertical`: the wire runs up/down, so the plates lie flat.
  const d = flip ? -6 : 6;
  const long = vertical ? [x - 11, y - d, x + 11, y - d] : [x - d, y - 11, x - d, y + 11];
  const short = vertical ? [x - 6, y + d, x + 6, y + d] : [x + d, y - 6, x + d, y + 6];
  return (
    <g stroke="var(--text)" strokeLinecap="round">
      <line x1={long[0]} y1={long[1]} x2={long[2]} y2={long[3]} strokeWidth={2} />
      <line x1={short[0]} y1={short[1]} x2={short[2]} y2={short[3]} strokeWidth={4} />
    </g>
  );
}

/** A galvanometer: circle with a needle turned by `deflect` degrees. */
export function Galvo({ x, y, deflect, r = 16 }: { x: number; y: number; deflect: number; r?: number }) {
  const a = ((deflect - 90) * Math.PI) / 180;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill="var(--surface-2)" stroke="var(--text)" strokeWidth={1.5} />
      <line x1={x} y1={y + r * 0.45} x2={x + r * 0.8 * Math.cos(a)} y2={y + r * 0.45 + r * 0.8 * Math.sin(a)} stroke={Math.abs(deflect) > 2 ? "var(--bad)" : "var(--text)"} strokeWidth={2} strokeLinecap="round" />
      <text x={x} y={y + r - 3} textAnchor="middle" fontSize={8} fontWeight={700} fill="var(--muted)">
        G
      </text>
    </g>
  );
}

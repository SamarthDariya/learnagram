"use client";

import type { ReactElement } from "react";
import {
  Appear,
  Badge,
  Cell,
  Charge,
  Galvo,
  Label,
  NEG,
  Packet,
  POS,
  Resistor,
  SceneSvg,
  useClock,
  useProgress,
  useTween,
  Vec,
  Wire,
  type Pt,
  type SceneProps,
} from "./kit";

/**
 * JEE Class 12 Physics diagrams. Directions and numbers here must match the physics exactly
 * (force directions, which way current flows, angles), because students learn from the picture.
 */

const GOOD = "var(--good)";
const BAD = "var(--bad)";
const MUTED = "var(--muted)";
const deg = (d: number) => (d * Math.PI) / 180;

// ───────────────────────── Electrostatics ─────────────────────────

/** F = k q₁q₂ / r²: like charges repel, bigger charge → bigger force, double r → quarter force, unlike attract. */
function Coulomb({ step }: SceneProps) {
  const sep = useTween([100, 100, 200, 160][step]);
  const q1 = useTween(step === 1 || step === 2 ? 2 : 1);
  const attract = step === 3;
  const y = 112;
  const x1 = 180 - sep / 2;
  const x2 = 180 + sep / 2;
  const r1 = 14 + (q1 - 1) * 5;
  const r2 = 14;
  // force relative to step 0 (q₁ = q₂ = q, r = 100 px)
  // step 3 is a new pair (q and −q), drawn further apart so the arrows don't meet
  const L = step === 3 ? 34 : 34 * (q1 / (sep / 100) ** 2);
  const dir = attract ? 1 : -1; // −1: arrows point away from the other charge
  const label = ["F", "2F", "F/2", "F"][step];
  const badge = ["like charges repel", "q₁ × 2 → force × 2 on both", "r × 2 → force ÷ 4", "unlike charges attract"][step];
  return (
    <SceneSvg label="Coulomb's law: force between two charges depends on their product and the inverse square of the distance">
      <Badge x={180} y={30} text={badge} tone={step === 2 ? BAD : "var(--text)"} />
      <Vec from={[x1 + dir * (r1 + 4), y]} to={[x1 + dir * (r1 + 4 + L), y]} color={POS} label={label} />
      <Vec from={[x2 - dir * (r2 + 4), y]} to={[x2 - dir * (r2 + 4 + L), y]} color={attract ? NEG : POS} label={label} />
      <Charge x={x1} y={y} sign={1} r={r1} label={q1 > 1.5 ? "2q" : "q"} />
      <Charge x={x2} y={y} sign={attract ? -1 : 1} r={r2} label={attract ? "−q" : "q"} />
      <line x1={x1} y1={182} x2={x2} y2={182} stroke={MUTED} strokeDasharray="4 4" />
      <line x1={x1} y1={176} x2={x1} y2={188} stroke={MUTED} />
      <line x1={x2} y1={176} x2={x2} y2={188} stroke={MUTED} />
      <Label x={180} y={202} text={step === 2 ? "2r" : "r"} size={12} />
      <Label x={180} y={228} text="F = k q₁q₂ / r²" size={12} show={step === 3} />
    </SceneSvg>
  );
}

/** Dipole field lines: leave +, end on −, tangent gives the force on a test charge, density gives strength. */
function FieldLines({ step }: SceneProps) {
  const P: Pt = [120, 120];
  const M: Pt = [240, 120];
  const dipole = step >= 1;
  const arcs = [40, 90, 150];
  return (
    <SceneSvg label="Electric field lines of a positive charge and of a dipole">
      {/* step 0: a lone positive charge, radial lines */}
      <Appear show={!dipole}>
        {Array.from({ length: 8 }, (_, i) => {
          const a = deg(i * 45);
          return <Vec key={i} from={[P[0] + 22 * Math.cos(a), P[1] + 22 * Math.sin(a)]} to={[P[0] + 88 * Math.cos(a), P[1] + 88 * Math.sin(a)]} color={POS} width={1.75} />;
        })}
      </Appear>
      {/* steps 1+: dipole, curves from + to − with an arrow at the middle of each */}
      <Appear show={dipole}>
        <line x1={P[0]} y1={P[1]} x2={M[0]} y2={M[1]} stroke={POS} strokeWidth={1.5} />
        <Vec from={[172, 120]} to={[190, 120]} color={POS} width={1.5} />
        {arcs.flatMap((h) =>
          [1, -1].map((s) => (
            <g key={`${h}${s}`}>
              <path d={`M ${P[0]} ${P[1]} Q 180 ${120 - s * h} ${M[0]} ${M[1]}`} fill="none" stroke={POS} strokeWidth={1.5} opacity={0.8} />
              <Vec from={[171, 120 - (s * h) / 2]} to={[189, 120 - (s * h) / 2]} color={POS} width={1.5} />
            </g>
          )),
        )}
        {[1, -1].map((s) => (
          <g key={s}>
            <path d={`M ${P[0]} ${P[1]} Q 70 ${120 - s * 40} 22 ${120 - s * 90}`} fill="none" stroke={POS} strokeWidth={1.5} opacity={0.6} />
            <path d={`M ${M[0]} ${M[1]} Q 290 ${120 - s * 40} 338 ${120 - s * 90}`} fill="none" stroke={POS} strokeWidth={1.5} opacity={0.6} />
            <Vec from={[60, 120 - s * 58]} to={[48, 120 - s * 68]} color={POS} width={1.5} />
            <Vec from={[312, 120 - s * 68]} to={[300, 120 - s * 58]} color={POS} width={1.5} />
          </g>
        ))}
        <line x1={P[0]} y1={P[1]} x2={20} y2={120} stroke={POS} strokeWidth={1.5} opacity={0.6} />
        <line x1={M[0]} y1={M[1]} x2={340} y2={120} stroke={POS} strokeWidth={1.5} opacity={0.6} />
      </Appear>
      <Charge x={P[0]} y={P[1]} sign={1} />
      <Charge x={M[0]} y={M[1]} sign={-1} show={dipole} />
      {/* step 2: a test charge on the middle arc, force along the tangent (here: towards −, parallel to the axis) */}
      <Appear show={step === 2}>
        <circle cx={180} cy={75} r={6} fill={POS} stroke="#0b0b10" />
        <Vec from={[188, 75]} to={[226, 75]} color="var(--text)" label="F" />
        <Label x={180} y={58} text="test charge" size={10} />
      </Appear>
      <Badge x={180} y={150} text="lines crowd: strong E" tone={GOOD} show={step === 3} />
      <Badge x={180} y={18} text="lines spread: weak E" tone={MUTED} show={step === 3} />
    </SceneSvg>
  );
}

/** Flux through a closed surface depends only on the enclosed charge. */
function Gauss({ step, color }: SceneProps) {
  const C: Pt = [140, 120];
  const R = useTween(step >= 1 ? 90 : 50);
  // a line from a charge outside the surface, crossing it twice
  const Q: Pt = [318, 196];
  const dx = 20 - Q[0];
  const dy = 0;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const fx = Q[0] - C[0];
  const fy = Q[1] - C[1];
  const b = fx * ux + fy * uy;
  const disc = b * b - (fx * fx + fy * fy - 90 * 90);
  const tIn = -b - Math.sqrt(Math.max(0, disc));
  const tOut = -b + Math.sqrt(Math.max(0, disc));
  const pIn: Pt = [Q[0] + ux * tIn, Q[1] + uy * tIn];
  const pOut: Pt = [Q[0] + ux * tOut, Q[1] + uy * tOut];
  return (
    <SceneSvg label="Gauss's law: flux through a closed surface depends only on the charge inside">
      {Array.from({ length: 12 }, (_, i) => {
        const a = deg(i * 30 + 15);
        return <line key={i} x1={C[0] + 20 * Math.cos(a)} y1={C[1] + 20 * Math.sin(a)} x2={C[0] + 130 * Math.cos(a)} y2={C[1] + 130 * Math.sin(a)} stroke={POS} strokeWidth={1.25} opacity={0.55} />;
      })}
      <circle cx={C[0]} cy={C[1]} r={R} fill={color} fillOpacity={0.08} stroke={color} strokeWidth={2} strokeDasharray="6 5" />
      <Charge x={C[0]} y={C[1]} sign={1} label={step === 3 ? "q_enc" : "q"} />
      <Badge x={C[0]} y={18} text={step >= 1 ? "bigger surface, same Φ = q/ε₀" : "Φ = q/ε₀"} tone={color} show={step < 3} />
      <Appear show={step >= 2}>
        <line x1={Q[0]} y1={Q[1]} x2={20} y2={Q[1]} stroke={NEG} strokeWidth={1.75} />
        <Vec from={[pIn[0] + ux * -16, pIn[1] + uy * -16]} to={pIn} color={NEG} width={1.75} />
        <Vec from={pOut} to={[pOut[0] + ux * 16, pOut[1] + uy * 16]} color={NEG} width={1.75} />
        <Badge x={pIn[0]} y={pIn[1] + 20} text="in" tone={NEG} />
        <Badge x={pOut[0]} y={pOut[1] + 20} text="out" tone={NEG} />
        <Charge x={Q[0]} y={Q[1]} sign={1} r={11} />
        <Label x={300} y={174} text="outside: net flux 0" size={10.5} />
      </Appear>
      <Badge x={C[0]} y={18} text="Φ = q_enc / ε₀" tone={GOOD} show={step === 3} />
    </SceneSvg>
  );
}

/** Parallel-plate capacitor charging, its uniform field, and a dielectric slab. */
function Capacitor({ step, color }: SceneProps) {
  const L = 130;
  const Rx = 230;
  const top = 50;
  const bottom = 172;
  const slab = useTween(step === 3 ? 0 : 1, 1400); // 0 = fully inside
  const ys = step === 3 ? [58, 77, 96, 115, 134, 153, 168] : [62, 87, 112, 137, 162];
  return (
    <SceneSvg label="A parallel-plate capacitor: charging, uniform field between the plates, and a dielectric slab">
      {/* dielectric slides up into the gap */}
      <rect x={L + 6} y={top + slab * 190} width={Rx - L - 12} height={bottom - top} rx={4} fill={color} opacity={0.22} />
      <Appear show={step === 3}>
        <text x={180} y={top + 14 + slab * 190} textAnchor="middle" fontSize={11} fontWeight={700} fill={color}>
          dielectric K
        </text>
      </Appear>
      <rect x={L - 3} y={top} width={6} height={bottom - top} fill="var(--text)" />
      <rect x={Rx - 3} y={top} width={6} height={bottom - top} fill="var(--text)" />
      <Wire points={[[L, bottom], [L, 214], [174, 214]]} />
      <Wire points={[[186, 214], [Rx, 214], [Rx, bottom]]} />
      <Cell x={180} y={214} />
      <Label x={168} y={238} text="+" size={12} />
      <Label x={194} y={238} text="−" size={12} />
      <Packet path={[[174, 214], [L, 214], [L, bottom]]} run={step === 1} color={POS} dur={1300} />
      <Packet path={[[186, 214], [Rx, 214], [Rx, bottom]]} run={step === 1} color={NEG} dur={1300} />
      <Appear show={step >= 1}>
        {ys.map((y) => (
          <g key={y}>
            <text x={L + 13} y={y + 4} textAnchor="middle" fontSize={13} fontWeight={800} fill={POS}>
              +
            </text>
            <text x={Rx - 13} y={y + 4} textAnchor="middle" fontSize={13} fontWeight={800} fill={NEG}>
              −
            </text>
          </g>
        ))}
        <Label x={L} y={42} text="+Q" size={11} />
        <Label x={Rx} y={42} text="−Q" size={11} />
      </Appear>
      <Appear show={step >= 2}>
        {[75, 100, 125, 150].map((y) => (
          <Vec key={y} from={[L + 26, y]} to={[Rx - 26, y]} color="var(--text)" width={1.75} />
        ))}
        <Badge x={180} y={18} text="uniform E = V/d" tone="var(--text)" show={step === 2} />
      </Appear>
      <Badge x={180} y={18} text="C = Kε₀A/d → more charge, same V" tone={GOOD} show={step === 3} />
    </SceneSvg>
  );
}

// ───────────────────────── Current electricity ─────────────────────────

const ELECTRONS = Array.from({ length: 16 }, (_, i) => ({
  x: 40 + (i % 8) * 40 + (i >= 8 ? 20 : 0),
  y: i >= 8 ? 136 : 104,
  a: 1.3 + ((i * 37) % 10) / 10,
  b: 1.7 + ((i * 53) % 10) / 10,
  p: i * 1.7,
}));

/** Random motion with no net flow, then a slow drift opposite to E. */
function Drift({ step, color }: SceneProps) {
  const t = useClock(true);
  const drift = useClock(step >= 2);
  const W0 = 20;
  const W1 = 340;
  return (
    <SceneSvg label="Free electrons move randomly; an electric field adds a slow drift opposite to the field">
      <rect x={W0} y={84} width={W1 - W0} height={72} rx={14} fill="var(--surface-2)" stroke="var(--border)" strokeWidth={1.5} />
      {ELECTRONS.map((e, i) => {
        const span = W1 - W0 - 20;
        const raw = e.x - W0 - 10 + 16 * Math.sin(e.a * t * 2.2 + e.p) + 9 * Math.sin(e.b * t * 3.1) - drift * 14;
        const x = W0 + 10 + (((raw % span) + span) % span);
        const y = e.y + 11 * Math.sin(e.b * t * 2.6 + e.p * 2);
        return <circle key={i} cx={x} cy={y} r={5} fill={NEG} />;
      })}
      <Label x={180} y={180} text="free electrons in a metal wire" size={10.5} show={step === 0} />
      <Appear show={step >= 1}>
        <Vec from={[120, 54]} to={[240, 54]} color={color} label="E" />
        <Label x={W0 + 6} y={74} text="+" size={14} anchor="start" />
        <Label x={W1 - 6} y={74} text="−" size={14} anchor="end" />
      </Appear>
      <Appear show={step >= 2}>
        <Vec from={[230, 188]} to={[130, 188]} color={NEG} label="v_d" />
        <Vec from={[130, 214]} to={[230, 214]} color={POS} label="I" />
      </Appear>
      <Badge x={180} y={20} text="I = n e A v_d" tone={GOOD} show={step === 3} />
    </SceneSvg>
  );
}

/** Junction rule on the left, loop rule on the right. */
function Kirchhoff({ step, color }: SceneProps) {
  const J: Pt = [92, 120];
  const loop = step >= 2;
  // loop corners
  const x0 = 214;
  const x1 = 340;
  const y0 = 55;
  const y1 = 185;
  const around: Pt[] = [[x0, 112], [x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, 128]];
  return (
    <SceneSvg label="Kirchhoff's junction rule and loop rule">
      <g opacity={loop ? 0.35 : 1} style={{ transition: "opacity 0.4s" }}>
        <Wire points={[[14, 120], J]} />
        <Wire points={[J, [178, 64]]} />
        <Wire points={[J, [178, 176]]} />
        <circle cx={J[0]} cy={J[1]} r={4} fill="var(--text)" />
        <Packet path={[[14, 120], J]} run={step <= 1} color={color} label="5 A" dur={1100} />
        <Packet path={[J, [178, 64]]} run={step <= 1} color={color} label="2 A" dur={1100} delay={1000} />
        <Packet path={[J, [178, 176]]} run={step <= 1} color={color} label="3 A" dur={1100} delay={1000} />
        <Label x={40} y={108} text="5 A" size={11} />
        <Label x={148} y={64} text="2 A" size={11} />
        <Label x={148} y={190} text="3 A" size={11} />
        <Badge x={92} y={30} text="in = out: 5 = 2 + 3" tone={GOOD} show={step === 1} />
      </g>

      <g opacity={loop ? 1 : 0.35} style={{ transition: "opacity 0.4s" }}>
        <Wire points={[[x0, 112], [x0, y0], [255, y0]]} />
        <Resistor from={[255, y0]} to={[300, y0]} label="2 Ω" labelSide={-1} />
        <Wire points={[[300, y0], [x1, y0], [x1, 98]]} />
        <Resistor from={[x1, 98]} to={[x1, 142]} label="4 Ω" />
        <Wire points={[[x1, 142], [x1, y1], [x0, y1], [x0, 128]]} />
        <Cell x={x0} y={120} vertical />
        <Label x={x0 - 28} y={124} text="12 V" size={10.5} />
        <Packet path={around} run={step === 2} color={color} label="I = 2 A" dur={3000} />
        <Badge x={248} y={120} text="+12 V" tone={GOOD} show={step === 3} />
        <Badge x={278} y={84} text="−4 V" tone={BAD} show={step === 3} />
        <Badge x={308} y={150} text="−8 V" tone={BAD} show={step === 3} />
      </g>
      <Badge x={277} y={218} text="+12 − 4 − 8 = 0" tone={GOOD} show={step === 3} />
      <Badge x={277} y={218} text="sum of ΔV around a loop = 0" tone={color} show={step === 2} />
    </SceneSvg>
  );
}

/** Balanced bridge: no galvanometer current; change S and current flows from D to B. */
function Wheatstone({ step, color }: SceneProps) {
  const A: Pt = [60, 120];
  const B: Pt = [180, 48];
  const C: Pt = [300, 120];
  const D: Pt = [180, 192];
  const unbalanced = step === 3;
  const needle = useTween(unbalanced ? 35 : 0);
  return (
    <SceneSvg label="Wheatstone bridge: balanced when P/Q = R/S">
      <Resistor from={A} to={B} label="P 10Ω" labelSide={-1} />
      <Resistor from={B} to={C} label="Q 20Ω" labelSide={-1} />
      <Resistor from={A} to={D} label="R 15Ω" />
      <Resistor from={D} to={C} label={unbalanced ? "S 40Ω" : "S 30Ω"} labelSide={1} color={unbalanced ? BAD : "var(--text)"} />
      <Wire points={[B, [180, 104]]} />
      <Wire points={[[180, 136], D]} />
      <Galvo x={180} y={120} deflect={needle} />
      <Wire points={[A, [60, 226], [174, 226]]} />
      <Wire points={[[186, 226], [300, 226], C]} />
      <Cell x={180} y={226} />
      {[A, B, C, D].map((p, i) => (
        <g key={i}>
          <circle cx={p[0]} cy={p[1]} r={4} fill="var(--text)" />
          <text x={p[0] + [-12, 0, 12, 0][i]} y={p[1] + [4, -10, 4, 18][i]} textAnchor="middle" fontSize={11} fontWeight={700} fill={MUTED}>
            {"ABCD"[i]}
          </text>
        </g>
      ))}
      <Packet path={[A, B, C]} run={step === 1} color={color} label="I₁" dur={1800} />
      <Packet path={[A, D, C]} run={step === 1} color={color} label="I₂" dur={1800} />
      <Badge x={180} y={16} text="P/Q = R/S → V_B = V_D, I_G = 0" tone={GOOD} show={step === 2} />
      <Badge x={180} y={16} text="P/Q ≠ R/S → current through G" tone={BAD} show={unbalanced} />
      <Packet path={[[180, 180], [180, 140]]} run={unbalanced} color={BAD} label="I_G" dur={1200} delay={600} />
    </SceneSvg>
  );
}

// ───────────────────────── Magnetism ─────────────────────────

/** v ⟂ B (into the screen): force ⟂ v bends a positive charge into an anticlockwise circle. */
function Lorentz({ step, color }: SceneProps) {
  const enter = useProgress(step === 0, 1800);
  const bend = useProgress(step === 1, 2200);
  const spin = useClock(step >= 2);
  const w = 1.4; // rad/s, the same for every speed (T = 2πm/qB)
  const orbit = (cx: number, cy: number, r: number, th: number) => {
    const p: Pt = [cx + r * Math.sin(th), cy + r * Math.cos(th)];
    return { p, v: [Math.cos(th), -Math.sin(th)] as Pt, f: [-Math.sin(th), -Math.cos(th)] as Pt };
  };
  const arrows = (o: ReturnType<typeof orbit>, showF = true) => (
    <>
      <Vec from={o.p} to={[o.p[0] + o.v[0] * 34, o.p[1] + o.v[1] * 34]} color={color} label="v" />
      {showF && <Vec from={o.p} to={[o.p[0] + o.f[0] * 30, o.p[1] + o.f[1] * 30]} color={POS} label="F" />}
      <circle cx={o.p[0]} cy={o.p[1]} r={7} fill={POS} stroke="#0b0b10" />
    </>
  );
  const marks = [];
  for (let x = 30; x <= 330; x += 50) for (let y = 30; y <= 220; y += 48) marks.push([x, y]);
  return (
    <SceneSvg label="A positive charge in a magnetic field into the screen moves in a circle">
      {marks.map(([x, y]) => (
        <text key={`${x}-${y}`} x={x} y={y + 4} textAnchor="middle" fontSize={12} fill={MUTED} opacity={0.45}>
          ×
        </text>
      ))}
      <Badge x={70} y={14} text="B into screen" tone={MUTED} />
      {step === 0 && arrows({ p: [24 + 156 * enter, 172], v: [1, 0], f: [0, -1] }, false)}
      {step === 1 && (
        <>
          <path d={`M 180 172 A 57 57 0 0 0 ${180 + 57 * Math.sin(bend * Math.PI * 0.5)} ${115 + 57 * Math.cos(bend * Math.PI * 0.5)}`} fill="none" stroke={color} strokeDasharray="4 4" opacity={bend > 0.02 ? 1 : 0} />
          {arrows(orbit(180, 115, 57, bend * Math.PI * 0.5))}
        </>
      )}
      {step === 2 && (
        <>
          <circle cx={180} cy={115} r={57} fill="none" stroke={color} strokeDasharray="4 4" />
          {arrows(orbit(180, 115, 57, spin * w))}
        </>
      )}
      {step === 3 && (
        <>
          <circle cx={180} cy={137} r={36} fill="none" stroke={color} strokeDasharray="4 4" />
          <circle cx={180} cy={101} r={72} fill="none" stroke={POS} strokeDasharray="4 4" />
          <circle {...pt(orbit(180, 137, 36, spin * w).p)} r={6} fill={color} />
          <circle {...pt(orbit(180, 101, 72, spin * w).p)} r={6} fill={POS} />
          <Label x={180} y={141} text="v" size={11} />
          <Label x={180} y={50} text="2v → 2r" size={11} />
          <Badge x={290} y={226} text="r = mv/qB, same T" tone={GOOD} />
        </>
      )}
    </SceneSvg>
  );
}
const pt = ([cx, cy]: Pt) => ({ cx, cy });

/** Magnet pushed into a coil: induced current while the flux changes, Lenz's law, none when still. */
function Faraday({ step, color }: SceneProps) {
  const mx = useTween([60, 128, 178, 178][step], 2600);
  const needle = useTween(step === 1 || step === 2 ? 40 : 0, 500);
  const coilX = [205, 220, 235, 250, 265, 280];
  const y = 100;
  return (
    <SceneSvg label="Faraday's and Lenz's laws: a magnet moving into a coil induces a current that opposes it">
      {/* back halves of the coil turns */}
      {coilX.map((x) => (
        <path key={x} d={`M ${x} ${y - 42} A 9 42 0 0 0 ${x} ${y + 42}`} fill="none" stroke={color} strokeWidth={2} opacity={0.45} />
      ))}
      {/* magnet: S (blue) behind, N (red) facing the coil */}
      <g>
        <rect x={mx - 48} y={y - 15} width={48} height={30} rx={4} fill={NEG} />
        <rect x={mx} y={y - 15} width={48} height={30} rx={4} fill={POS} />
        <text x={mx - 24} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0b0b10">
          S
        </text>
        <text x={mx + 24} y={y + 5} textAnchor="middle" fontSize={14} fontWeight={800} fill="#0b0b10">
          N
        </text>
      </g>
      {coilX.map((x) => (
        <path key={x} d={`M ${x} ${y - 42} A 9 42 0 0 1 ${x} ${y + 42}`} fill="none" stroke={color} strokeWidth={2} />
      ))}
      <Wire points={[[205, y + 42], [205, 200], [222, 200]]} />
      <Wire points={[[248, 200], [280, 200], [280, y + 42]]} />
      <Galvo x={235} y={200} deflect={needle} r={14} />
      <Packet path={[[280, y + 44], [280, 200], [250, 200]]} run={step === 1 || step === 2} color={color} dur={1000} />
      <Appear show={step === 1}>
        <Vec from={[mx - 60, 160]} to={[mx - 10, 160]} color="var(--text)" label="push" />
      </Appear>
      <Appear show={step === 2}>
        <Badge x={214} y={42 - 18} text="near face becomes N" tone={POS} />
        <Vec from={[196, y - 30]} to={[160, y - 30]} color={POS} label="" />
        <Label x={130} y={y - 40} text="pushes back" size={10.5} />
      </Appear>
      <Badge x={180} y={20} text="Φ changing → current" tone={GOOD} show={step === 1} />
      <Badge x={180} y={20} text="still magnet: Φ constant → no current" tone={MUTED} show={step === 3} />
      <Label x={100} y={200} text="magnet far away, at rest" size={10.5} show={step === 0} />
    </SceneSvg>
  );
}

// ───────────────────────── Optics ─────────────────────────

/** Glass (n = 1.5) to air: bending away from the normal, the critical angle (41.8°), then total internal reflection. */
function Tir({ step, color }: SceneProps) {
  const n = 1.5;
  const C = (Math.asin(1 / n) * 180) / Math.PI; // 41.8°
  const i = useTween([22, 34, C - 0.01, 56][step], 1300);
  const O: Pt = [180, 120];
  const sinR = n * Math.sin(deg(i));
  const refracts = sinR < 0.9999;
  const r = refracts ? Math.asin(sinR) : Math.PI / 2;
  const L = 112;
  const src: Pt = [O[0] - L * Math.sin(deg(i)), O[1] + L * Math.cos(deg(i))];
  const refl: Pt = [O[0] + L * Math.sin(deg(i)), O[1] + L * Math.cos(deg(i))];
  const out: Pt = [O[0] + L * Math.sin(r), O[1] - L * Math.cos(r) - (step === 2 ? 3 : 0)];
  const tir = !refracts;
  return (
    <SceneSvg label="Light going from glass to air bends away from the normal; beyond the critical angle it is totally reflected">
      <rect x={0} y={120} width={360} height={120} fill={color} opacity={0.12} />
      <line x1={0} y1={120} x2={360} y2={120} stroke={color} strokeWidth={1.5} />
      <line x1={180} y1={20} x2={180} y2={232} stroke={MUTED} strokeDasharray="4 4" />
      <Label x={14} y={36} text="air  n = 1" anchor="start" />
      <Label x={14} y={226} text="glass  n = 1.5" anchor="start" />
      <Label x={186} y={30} text="normal" anchor="start" size={9.5} />
      <Vec from={src} to={[O[0] - 2 * Math.sin(deg(i)), O[1] + 2 * Math.cos(deg(i))]} color="#fde047" width={3} />
      {refracts && <Vec from={O} to={out} color="#fde047" width={3} />}
      <g opacity={tir ? 1 : 0.28} style={{ transition: "opacity 0.4s" }}>
        <Vec from={O} to={refl} color="#fde047" width={tir ? 3 : 2} />
      </g>
      <circle cx={src[0]} cy={src[1]} r={5} fill="#fde047" />
      <Label x={346} y={234} text={`angle of incidence i = ${i.toFixed(1)}°`} size={10.5} anchor="end" />
      {refracts && step < 2 && <Label x={14} y={60} text={`angle of refraction r = ${Math.round((r * 180) / Math.PI)}°`} size={10.5} anchor="start" />}
      <Badge x={260} y={92} text="r = 90°: grazes the surface" tone={color} show={step === 2} />
      <Badge x={180} y={74} text="i > C: total internal reflection" tone={GOOD} show={step === 3} />
      <Badge x={56} y={150} text={`C = ${C.toFixed(1)}°`} tone={color} show={step >= 2} />
    </SceneSvg>
  );
}

export const PHYSICS_SCENES = {
  coulomb: { steps: 4, Scene: Coulomb },
  "field-lines": { steps: 4, Scene: FieldLines },
  gauss: { steps: 4, Scene: Gauss },
  capacitor: { steps: 4, Scene: Capacitor },
  drift: { steps: 4, Scene: Drift },
  kirchhoff: { steps: 4, Scene: Kirchhoff },
  wheatstone: { steps: 4, Scene: Wheatstone },
  lorentz: { steps: 4, Scene: Lorentz },
  faraday: { steps: 4, Scene: Faraday },
  tir: { steps: 4, Scene: Tir },
} satisfies Record<string, { steps: number; Scene: (p: SceneProps) => ReactElement }>;

import { describe, expect, it } from "vitest";

/**
 * Recomputes every number shown in the JEE Physics posts (./jee-physics.ts).
 * If a post's numbers change, change them here too: a wrong number costs students marks.
 */

const k = 9e9;
const e = 1.6e-19;
const eps0 = 8.85e-12;
const close = (a: number, b: number, rel = 0.01) => expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(rel);
const deg = (r: number) => (r * 180) / Math.PI;

describe("JEE Physics worked examples", () => {
  it("coulombs-law", () => {
    const F = (k * 2e-6 * 3e-6) / 0.3 ** 2;
    close(F, 0.6);
    close((k * 2e-6 * 3e-6) / 0.6 ** 2, 0.15);
    // quick check: both charges doubled and r doubled → unchanged
    expect((2 * 2) / 2 ** 2).toBe(1);
  });

  it("parallel-plate-capacitor", () => {
    const C = (eps0 * 0.02) / 1e-3;
    close(C, 1.77e-10);
    close(C * 100, 1.77e-8);
    close(0.5 * C * 100 ** 2, 8.85e-7);
    close(5 * C, 885e-12);
    // quick check: Q fixed, d doubled → C halves → U = Q²/2C doubles
    const Q = 1;
    expect(Q ** 2 / (2 * (C / 2)) / (Q ** 2 / (2 * C))).toBeCloseTo(2);
  });

  it("drift-velocity", () => {
    const n = 8.5e28;
    close(n * e * 1e-6, 1.36e4);
    close(1.5 / (n * e * 1e-6), 1.1e-4, 0.02);
    // quick check: half the diameter → quarter area → 4× drift
    expect(1 / 0.5 ** 2).toBe(4);
  });

  it("kirchhoffs-laws", () => {
    expect(5 - 2).toBe(3);
    const I = 12 / (2 + 4);
    expect(I).toBe(2);
    expect([2 * I, 4 * I]).toEqual([4, 8]);
    expect(4 - 1).toBe(3); // quick check, out through the third wire
  });

  it("wheatstone-bridge", () => {
    expect((15 * 20) / 10).toBe(30);
    // S = 40 Ω: with C at 0 V and A at V, V_B = V·Q/(P+Q), V_D = V·S/(R+S)
    const VB = 20 / 30;
    const VD = 40 / 55;
    expect(VD).toBeGreaterThan(VB); // current flows D → B through G, as drawn
    expect((6 * 8) / 4).toBe(12); // quick check
  });

  it("lorentz-force", () => {
    close((1.67e-27 * 2e6) / (e * 0.5), 0.042, 0.01);
    // direction: v = +x, B = −z (into the screen) → F = q v × B = +y (up the screen)
    const [vx, vy, vz] = [1, 0, 0];
    const [bx, by, bz] = [0, 0, -1];
    const F = [vy * bz - vz * by, vz * bx - vx * bz, vx * by - vy * bx];
    expect(F.map((x) => x + 0)).toEqual([0, 1, 0]);
  });

  it("faradays-law", () => {
    const dPhi = 0.4 * 0.01;
    close(dPhi, 4e-3);
    close((100 * dPhi) / 0.2, 2);
    close(2 / 5, 0.4);
  });

  it("total-internal-reflection", () => {
    close(deg(Math.asin(1 / 1.5)), 41.8, 0.002);
    close(deg(Math.asin(1 / 1.33)), 48.8, 0.002);
    close(deg(Math.asin(1 / 2.42)), 24.4, 0.002);
  });
});

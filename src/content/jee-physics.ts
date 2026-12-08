import type { OfficialEntry } from "./catalog";

/**
 * JEE Class 12 Physics, first batch.
 * Difficulty: 1 = NCERT basics, 2 = JEE Main, 3 = JEE Advanced.
 * Every worked number is checked by src/content/jee-physics.test.ts; keep the two in step.
 */
export const JEE_PHYSICS: OfficialEntry[] = [
  // ───────────────────────── Electrostatics ─────────────────────────
  {
    id: "coulombs-law",
    title: "Coulomb's law",
    topic: "electrostatics",
    difficulty: 1,
    visual: {
      scene: "coulomb",
      steps: [
        "Two like charges push each other apart along the line joining them.",
        "Double one charge: the force on both doubles. They stay equal and opposite.",
        "Now double the distance: the force drops to a quarter, because F ∝ 1/r².",
        "Unlike charges attract, with the same formula: F = k q₁q₂ / r².",
      ],
    },
    hook: "Double the distance between two charges. What happens to the force?",
    explanation:
      "Coulomb's law: the force between two point charges is F = k q₁q₂ / r², where k = 1/(4πε₀) ≈ 9 × 10⁹ N m²/C². It acts along the line joining them: like charges repel, unlike charges attract. Because of the r², doubling the distance cuts the force to a quarter. Both charges feel the same size of force (Newton's third law), even if one is much bigger. In a medium with dielectric constant K, the force becomes F/K.",
    example: {
      kind: "text",
      content: `q₁ = 2 μC, q₂ = 3 μC, r = 0.3 m (in air)

F = k q₁q₂ / r²
  = 9×10⁹ × (2×10⁻⁶)(3×10⁻⁶) / (0.3)²
  = 9×10⁹ × 6×10⁻¹² / 0.09
  = 0.6 N   (repulsive)

Move them to r = 0.6 m:
F = 0.6 / 4 = 0.15 N`,
    },
    takeaway: "F ∝ q₁q₂ / r²: double the distance and the force falls to a quarter.",
    question: {
      prompt: "Two charges attract with force F. Both charges are doubled and the distance between them is doubled. The new force is:",
      options: ["F/4", "F", "2F", "4F"],
      answer: 1,
      why: "Doubling both charges multiplies F by 4; doubling r divides it by 4. Net: unchanged.",
    },
    related: ["electric-field-lines"],
  },
  {
    id: "electric-field-lines",
    title: "Electric field lines",
    topic: "electrostatics",
    difficulty: 1,
    visual: {
      scene: "field-lines",
      steps: [
        "Field lines leave a positive charge in every direction.",
        "Add a negative charge: the lines bend over and end on it. This pair is a dipole.",
        "A test charge feels a force along the tangent to the line at its position.",
        "Where lines crowd together the field is strong; where they spread out it is weak.",
      ],
    },
    hook: "Why can two electric field lines never cross?",
    explanation:
      "Field lines are a map of the electric field E. They start on positive charges and end on negative charges (or run off to infinity). The tangent to a line at any point gives the direction of E there, and the closer the lines, the stronger the field. Two lines can never cross: at the crossing E would point in two directions at once. A field line is not generally the path of a charge: a charge released from rest follows the line only when the line is straight.",
    example: {
      kind: "text",
      content: `Single +q        lines point radially outward
Single −q        lines point radially inward
Dipole (+q, −q)  lines curve from + to −
Uniform field    parallel, equally spaced lines
                 (e.g. between capacitor plates)

Density of lines ∝ strength of E`,
    },
    takeaway: "Lines run from + to −, their tangent gives E's direction and their density gives its strength.",
    question: {
      prompt: "Why can two electric field lines never intersect?",
      options: ["Field lines repel each other", "E would have two directions at that point", "The charge there would be infinite", "They can, in a dipole field"],
      answer: 1,
      why: "At any point E has exactly one direction. A crossing would give it two.",
    },
    prerequisites: ["coulombs-law"],
    related: ["gauss-law"],
  },
  {
    id: "gauss-law",
    title: "Gauss's law",
    topic: "electrostatics",
    difficulty: 2,
    visual: {
      scene: "gauss",
      steps: [
        "Draw a closed surface around a charge q. The total flux through it is q/ε₀.",
        "Make the surface bigger: more area, but a weaker field. The flux stays the same.",
        "A charge outside adds nothing: every line that goes in comes out again.",
        "Only the charge inside counts: Φ = q_enc / ε₀.",
      ],
    },
    hook: "Make the closed surface around a charge bigger. Does the flux through it change?",
    explanation:
      "Gauss's law: the total electric flux through any closed surface equals the charge enclosed divided by ε₀, Φ = q_enc/ε₀. The size and shape of the surface don't matter: a bigger sphere has more area, but the field on it is weaker by the same factor (E ∝ 1/r², area ∝ r²). Charges outside add zero net flux, because every line that enters also leaves. For symmetric charge distributions, pick a surface on which E is constant and the law gives E in one line.",
    example: {
      kind: "text",
      content: `Field of a long straight wire, charge λ per metre
Gaussian surface: cylinder, radius r, length L

Flux passes only through the curved side:
E × (2πrL) = λL / ε₀

E = λ / (2πε₀ r)`,
    },
    takeaway: "Flux through a closed surface depends only on the charge inside: Φ = q_enc / ε₀.",
    question: {
      prompt: "A point charge q sits at the centre of a cube. The flux through one face of the cube is:",
      options: ["q/ε₀", "q/(6ε₀)", "q/(4πε₀)", "6q/ε₀"],
      answer: 1,
      why: "The total flux is q/ε₀, and by symmetry the six faces share it equally.",
    },
    prerequisites: ["electric-field-lines"],
    related: ["parallel-plate-capacitor"],
  },
  {
    id: "parallel-plate-capacitor",
    title: "Parallel-plate capacitor",
    topic: "electrostatics",
    difficulty: 2,
    visual: {
      scene: "capacitor",
      steps: [
        "Connect two parallel plates to a battery.",
        "Charge flows: one plate gets +Q and the other −Q.",
        "Between the plates the field is uniform: E = V/d.",
        "Slide in a dielectric: it polarises, so more charge flows on for the same V. C = Kε₀A/d.",
      ],
    },
    hook: "Slide a slab of glass between the plates of a capacitor. Why does it store more charge?",
    explanation:
      "A parallel-plate capacitor is two plates of area A a distance d apart. Connected to a battery V, they take charges +Q and −Q, with a nearly uniform field E = V/d between them. Capacitance C = Q/V = ε₀A/d: bigger plates or a smaller gap store more charge per volt. Fill the gap with a dielectric of constant K: its molecules polarise and cancel part of the field, so the battery pushes on more charge for the same V, and C becomes Kε₀A/d. Stored energy: U = ½CV² = Q²/2C.",
    example: {
      kind: "text",
      content: `A = 0.02 m², d = 1 mm, V = 100 V
ε₀ = 8.85×10⁻¹² F/m

C = ε₀A/d = 8.85×10⁻¹² × 0.02 / 10⁻³
  = 1.77×10⁻¹⁰ F   (177 pF)
Q = CV = 1.77×10⁻⁸ C
U = ½CV² = 8.85×10⁻⁷ J

Fill the gap with glass (K = 5): C = 885 pF`,
    },
    takeaway: "C = Kε₀A/d: bigger plates, a smaller gap or a dielectric all store more charge per volt.",
    question: {
      prompt: "A capacitor is charged, then disconnected from the battery. The plate separation is now doubled. The stored energy:",
      options: ["Halves", "Stays the same", "Doubles", "Becomes four times"],
      answer: 2,
      why: "Disconnected, Q stays fixed. C halves, so U = Q²/2C doubles: the extra energy is the work you did pulling the plates apart.",
    },
    prerequisites: ["gauss-law"],
  },

  // ───────────────────────── Current electricity ─────────────────────────
  {
    id: "drift-velocity",
    title: "Drift velocity",
    topic: "current-electricity",
    difficulty: 1,
    visual: {
      scene: "drift",
      steps: [
        "With no voltage, free electrons zip around randomly. Net flow: zero.",
        "Connect a battery: an electric field E now points along the wire.",
        "Electrons drift slowly against E. Conventional current I points along E.",
        "I = neAv_d. The drift is slow, but electrons all along the circuit start moving at once.",
      ],
    },
    hook: "Electrons in a wire drift at a fraction of a millimetre per second. So why does a bulb light instantly?",
    explanation:
      "In a metal, free electrons already move randomly at very high speeds, but in no net direction, so there's no current. Apply a voltage and the field gives them a small average velocity opposite to E: the drift velocity v_d, often a fraction of a millimetre per second. Current I = neAv_d, where n is the number of free electrons per m³ and A the cross-section. The bulb lights at once because the field spreads through the whole circuit at nearly the speed of light, so electrons everywhere start drifting together.",
    example: {
      kind: "text",
      content: `Copper wire: A = 1 mm² = 10⁻⁶ m², I = 1.5 A
n = 8.5×10²⁸ /m³, e = 1.6×10⁻¹⁹ C

v_d = I / (neA)
    = 1.5 / (8.5×10²⁸ × 1.6×10⁻¹⁹ × 10⁻⁶)
    = 1.5 / (1.36×10⁴)
    ≈ 1.1×10⁻⁴ m/s   (0.11 mm/s)`,
    },
    takeaway: "I = neAv_d: electrons drift slowly, but the field that drives them fills the circuit almost instantly.",
    question: {
      prompt: "The same current flows through a wire of the same metal but half the diameter. The drift velocity:",
      options: ["Halves", "Stays the same", "Doubles", "Becomes 4 times"],
      answer: 3,
      why: "Half the diameter means a quarter of the area, so v_d = I/(neA) becomes 4 times bigger.",
    },
    related: ["kirchhoffs-laws"],
  },
  {
    id: "kirchhoffs-laws",
    title: "Kirchhoff's laws",
    topic: "current-electricity",
    difficulty: 2,
    visual: {
      scene: "kirchhoff",
      steps: [
        "At a junction, current splits like water in pipes.",
        "Junction rule: current in = current out. Here 5 A = 2 A + 3 A.",
        "Loop rule: go round any closed loop and add every rise and drop in potential.",
        "The cell's +12 V is used up by the drops: −4 V and −8 V. Total: zero.",
      ],
    },
    hook: "Two rules solve almost every JEE circuit. What are they?",
    explanation:
      "Junction rule (KCL): the total current into a junction equals the total current out, because charge is conserved. Loop rule (KVL): around any closed loop, the changes in potential add up to zero, because energy is conserved. Crossing a resistor along the current, the potential drops by IR; crossing a cell from − to +, it rises by the emf. Guess a direction for each unknown current: if the answer comes out negative, that current just flows the other way.",
    example: {
      kind: "text",
      content: `Junction: 5 A in, splits into I₁ = 2 A and I₂
  KCL: 5 = 2 + I₂  →  I₂ = 3 A

Loop: 12 V cell, 2 Ω and 4 Ω in series
  KVL: +12 − 2I − 4I = 0
       I = 12/6 = 2 A
  Drops: 4 V across 2 Ω, 8 V across 4 Ω`,
    },
    takeaway: "Current in = current out at every junction; potential changes around any loop add to zero.",
    question: {
      prompt: "Three wires meet at a junction. 4 A flows in through one and 1 A flows out through another. The third wire carries:",
      options: ["3 A in", "3 A out", "5 A out", "5 A in"],
      answer: 1,
      why: "In = out: 4 = 1 + I, so 3 A leaves through the third wire.",
    },
    prerequisites: ["drift-velocity"],
    related: ["wheatstone-bridge"],
  },
  {
    id: "wheatstone-bridge",
    title: "Wheatstone bridge",
    topic: "current-electricity",
    difficulty: 2,
    visual: {
      scene: "wheatstone",
      steps: [
        "Four resistors in a diamond, a cell across A and C, a galvanometer G between B and D.",
        "The current splits between the two arms, ABC and ADC.",
        "P/Q = R/S, so B and D are at the same potential: no current through G.",
        "Change S to 40 Ω: the balance breaks, current flows from D to B through G.",
      ],
    },
    hook: "When does the galvanometer in a Wheatstone bridge read zero?",
    explanation:
      "A Wheatstone bridge has four resistors: P (A to B), Q (B to C), R (A to D) and S (D to C). A cell connects A and C, and a galvanometer G connects B and D. The bridge is balanced when P/Q = R/S. Then B and D are at the same potential, no current flows through G, and you can remove G (or put any resistor there) without changing anything else. A metre bridge uses exactly this to measure an unknown resistance.",
    example: {
      kind: "text",
      content: `P = 10 Ω, Q = 20 Ω, R = 15 Ω, S = ?

Balanced:  P/Q = R/S
           10/20 = 15/S
           S = 30 Ω

With S = 40 Ω, V_D > V_B: current flows
from D to B through G`,
    },
    takeaway: "Balanced when P/Q = R/S: no current flows through the galvanometer.",
    question: {
      prompt: "A Wheatstone bridge is balanced with P = 4 Ω, Q = 8 Ω and R = 6 Ω. The value of S is:",
      options: ["3 Ω", "12 Ω", "16 Ω", "24 Ω"],
      answer: 1,
      why: "P/Q = R/S → 4/8 = 6/S → S = 12 Ω.",
    },
    prerequisites: ["kirchhoffs-laws"],
  },

  // ───────────────────────── Magnetism ─────────────────────────
  {
    id: "lorentz-force",
    title: "Charge in a magnetic field",
    topic: "magnetism",
    difficulty: 2,
    visual: {
      scene: "lorentz",
      steps: [
        "The magnetic field points into the screen (×). A positive charge enters, moving right.",
        "The force q(v × B) is at right angles to the velocity, so the path bends.",
        "The force always points to the centre: the charge goes round in a circle at constant speed.",
        "r = mv/qB: twice the speed gives twice the radius, but the time for one round is the same.",
      ],
    },
    hook: "Why does a charge moving through a magnetic field go round in a circle?",
    explanation:
      "A charge q moving with velocity v in a magnetic field B feels F = q(v × B). This force is always at right angles to the velocity, so it changes the direction of motion but never the speed: a magnetic field does no work. When v is perpendicular to B, the force acts as the centripetal force and the charge moves in a circle: qvB = mv²/r, so r = mv/(qB). The time for one revolution, T = 2πm/(qB), doesn't depend on the speed.",
    example: {
      kind: "text",
      content: `Proton: m = 1.67×10⁻²⁷ kg, q = 1.6×10⁻¹⁹ C
v = 2×10⁶ m/s, B = 0.5 T, v ⟂ B

r = mv / (qB)
  = 1.67×10⁻²⁷ × 2×10⁶ / (1.6×10⁻¹⁹ × 0.5)
  = 3.34×10⁻²¹ / 8×10⁻²⁰
  ≈ 0.042 m   (4.2 cm)`,
    },
    takeaway: "Magnetic force ⟂ velocity: the speed never changes, and the path bends into a circle of radius mv/qB.",
    question: {
      prompt: "A charged particle moves in a circle in a uniform magnetic field. Its speed is doubled. Its time period:",
      options: ["Halves", "Stays the same", "Doubles", "Becomes 4 times"],
      answer: 1,
      why: "T = 2πm/(qB) has no v in it. The radius doubles, but so does the speed.",
    },
    related: ["faradays-law"],
  },
  {
    id: "faradays-law",
    title: "Faraday's and Lenz's laws",
    topic: "magnetism",
    difficulty: 2,
    visual: {
      scene: "faraday",
      steps: [
        "A coil connected to a galvanometer. The magnet is far away and at rest: no current.",
        "Push the north pole in: the flux through the coil grows, and a current flows.",
        "Lenz's law: the coil's near face becomes a north pole and pushes back on the magnet.",
        "Hold the magnet still: the flux stops changing, so the current stops.",
      ],
    },
    hook: "Push a magnet into a coil and a current appears. Why does it fight back?",
    explanation:
      "Faraday's law: a changing magnetic flux Φ = BA cos θ through a coil of N turns induces an emf ε = −N dΦ/dt. Only change matters: a magnet resting inside a coil induces nothing. Lenz's law (the minus sign) gives the direction: the induced current flows so that its own magnetic field opposes the change in flux. Push a north pole in and the near face of the coil becomes a north pole that repels it. You have to do work to keep pushing, which is where the electrical energy comes from.",
    example: {
      kind: "text",
      content: `Coil: N = 100 turns, A = 0.01 m²
B (⟂ coil) rises from 0 to 0.4 T in 0.2 s

ΔΦ per turn = ΔB × A = 0.4 × 0.01 = 4×10⁻³ Wb
|ε| = N ΔΦ/Δt = 100 × 4×10⁻³ / 0.2 = 2 V

Coil resistance 5 Ω: I = 2/5 = 0.4 A`,
    },
    takeaway: "A changing flux induces an emf, ε = −N dΦ/dt, and the induced current always opposes the change.",
    question: {
      prompt: "A bar magnet is held at rest inside a coil. The induced emf in the coil is:",
      options: ["Maximum", "Zero", "Equal to NBA", "Equal and opposite to the battery emf"],
      answer: 1,
      why: "Only a changing flux induces an emf. A magnet at rest gives a constant flux, so the emf is zero.",
    },
    prerequisites: ["lorentz-force"],
  },

  // ───────────────────────── Optics ─────────────────────────
  {
    id: "total-internal-reflection",
    title: "Total internal reflection",
    topic: "optics",
    difficulty: 1,
    visual: {
      scene: "tir",
      steps: [
        "Light goes from glass up into air and bends away from the normal.",
        "Tilt the ray more: the refracted ray bends even further from the normal.",
        "At the critical angle C, the refracted ray grazes along the surface (r = 90°).",
        "Beyond C, no light gets out: all of it reflects back into the glass.",
      ],
    },
    hook: "How does an optical fibre trap light inside a thin glass thread?",
    explanation:
      "Going from a denser medium to a rarer one (glass to air), light bends away from the normal. As the angle of incidence grows, the refracted ray bends further, until at the critical angle C it grazes along the surface. Beyond C no light escapes: it all reflects back. This is total internal reflection, and sin C = n₂/n₁ (= 1/n for glass to air). It needs both: light going from denser to rarer, and an angle of incidence bigger than C. Optical fibres and the sparkle of diamonds rely on it.",
    example: {
      kind: "text",
      content: `sin C = 1/n  (medium to air)

Glass,   n = 1.5:   sin C = 0.667 → C ≈ 41.8°
Water,   n = 1.33:  C ≈ 48.8°
Diamond, n = 2.42:  C ≈ 24.4°

Small C → light is easily trapped → sparkle`,
    },
    takeaway: "Denser to rarer and beyond the critical angle (sin C = 1/n): all the light reflects back.",
    question: {
      prompt: "Total internal reflection can happen when light travels from:",
      options: ["Air into glass", "Glass into air, at any angle", "Glass into air, beyond the critical angle", "Air into water, beyond the critical angle"],
      answer: 2,
      why: "It needs denser to rarer, and an angle of incidence bigger than the critical angle.",
    },
  },
];

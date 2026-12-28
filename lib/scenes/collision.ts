import { close } from "../numeric.ts";
import { fmt, tex } from "../units.ts";
import type { SceneModule } from "./types.ts";

/** Seconds of approach shown before impact, and of motion shown after it. */
export const IMPACT_AT = 1.5;
const AFTER = 2;

export const collision: SceneModule = {
  type: "collision",
  title: "Collision in a line",
  fits: "Exactly two objects colliding head-on or from behind along one straight line with no outside forces. Both masses and both starting velocities must be known, and the problem must say whether it is elastic, whether they stick together, or give a coefficient of restitution. Not 2D, and not a ballistic pendulum.",
  params: [
    { key: "mass1", label: "Mass of A", symbol: "m_A", kind: "mass", min: 0.1, max: 50, step: 0.1, hint: "A is the object on the left" },
    { key: "velocity1", label: "Velocity of A", symbol: "v_A", kind: "speed", min: -30, max: 30, step: 0.1, hint: "positive means moving right" },
    { key: "mass2", label: "Mass of B", symbol: "m_B", kind: "mass", min: 0.1, max: 50, step: 0.1, hint: "B is the object on the right" },
    { key: "velocity2", label: "Velocity of B", symbol: "v_B", kind: "speed", min: -30, max: 30, step: 0.1, fallback: 0, hint: "positive means moving right, negative means towards A; 0 if at rest" },
    { key: "restitution", label: "Bounciness", symbol: "e", kind: "ratio", min: 0, max: 1, step: 0.05, hint: "1 if elastic, 0 if they stick or lock together or it is perfectly inelastic" },
  ],
  outputs: [
    { key: "finalVelocity1", label: "Velocity of A after", kind: "speed", question: "What is A's velocity after they hit? Right is positive." },
    { key: "finalVelocity2", label: "Velocity of B after", kind: "speed", question: "What is B's velocity after they hit? Right is positive." },
    { key: "energyLost", label: "Kinetic energy lost", kind: "energy", question: "How much kinetic energy disappears in the collision?" },
  ],
  problem({ values: v }) {
    if (v.mass1 <= 0 || v.mass2 <= 0) return "Both masses have to be greater than zero.";
    if (v.restitution < 0 || v.restitution > 1) return "Bounciness has to be between 0 and 1.";
    if (v.velocity1 <= v.velocity2) return "With these velocities A never catches up with B, so they don't collide.";
    return null;
  },
  solve({ values: v }) {
    const { mass1: m1, velocity1: u1, mass2: m2, velocity2: u2, restitution: e } = v;
    const M = m1 + m2, p = m1 * u1 + m2 * u2;
    const w1 = (p + m2 * e * (u2 - u1)) / M;
    const w2 = (p + m1 * e * (u1 - u2)) / M;
    const ke = (a: number, b: number) => 0.5 * m1 * a * a + 0.5 * m2 * b * b;
    const before = ke(u1, u2), after = ke(w1, w2);
    const lost = Math.max(0, before - after);

    // Second route: hop into the frame where total momentum is zero, bounce there, hop back.
    const vc = p / M;
    const c1 = vc - e * (u1 - vc), c2 = vc - e * (u2 - vc);
    const lostReduced = 0.5 * ((m1 * m2) / M) * (1 - e * e) * (u1 - u2) ** 2;

    const stick = e === 0;
    return {
      duration: IMPACT_AT + AFTER,
      outputs: { finalVelocity1: w1, finalVelocity2: w2, energyLost: lost },
      steps: [
        {
          title: "Add up the momentum before",
          text: "Direction matters, so anything moving left counts as negative.",
          tex: [`p = m_A v_A + m_B v_B = ${tex(m1)}(${tex(u1)}) + ${tex(m2)}(${tex(u2)}) = ${tex(p)}\\ \\text{kg·m/s}`],
          t: 0, show: ["velocity", "momentum"],
        },
        {
          title: "Look at the moment they touch",
          text: "A pushes B exactly as hard as B pushes A. Whatever momentum one loses, the other gains, so the total can't change.",
          t: IMPACT_AT, show: ["contact", "momentum"],
        },
        stick
          ? {
              title: "Treat them as one object",
              text: "They stick, so they leave with one shared velocity.",
              tex: [`v' = \\frac{p}{m_A + m_B} = \\frac{${tex(p)}}{${tex(M)}} = ${tex(w1)}\\ \\text{m/s}`],
              t: IMPACT_AT + AFTER, show: ["velocity", "momentum"],
            }
          : {
              title: "Add the bounce condition",
              text: e === 1
                ? "Momentum alone gives one equation for two unknowns. An elastic bounce adds the second: they separate as fast as they approached."
                : `Momentum alone gives one equation for two unknowns. The bounce adds the second: they separate at ${fmt(e)} times the speed they approached.`,
              tex: [
                `v_B' - v_A' = e\\,(v_A - v_B) = ${tex(e * (u1 - u2))}\\ \\text{m/s}`,
                `v_A' = ${tex(w1)}\\ \\text{m/s}, \\quad v_B' = ${tex(w2)}\\ \\text{m/s}`,
              ],
              t: IMPACT_AT + AFTER, show: ["velocity", "momentum"],
            },
        {
          title: "Check the kinetic energy",
          text: lost < 1e-9 * Math.max(1, before)
            ? "The kinetic energy is the same before and after. That is what elastic means."
            : "Momentum survived but kinetic energy didn't. The missing part became heat, sound and dents.",
          tex: [`K: ${tex(before)}\\ \\text{J} \\to ${tex(after)}\\ \\text{J}, \\quad \\text{lost } ${tex(lost)}\\ \\text{J}`],
          t: IMPACT_AT + AFTER, show: ["velocity", "energy"],
        },
      ],
      checks: [
        { label: "Momentum is conserved", detail: `Before ${fmt(p, 5)}, after ${fmt(m1 * w1 + m2 * w2, 5)} kg·m/s`, ok: Math.abs(p - (m1 * w1 + m2 * w2)) <= 1e-6 * Math.max(1, Math.abs(p)) },
        { label: "Final velocities", detail: `Direct ${fmt(w1, 4)} and ${fmt(w2, 4)} m/s, via centre of mass ${fmt(c1, 4)} and ${fmt(c2, 4)} m/s`, ok: Math.abs(w1 - c1) < 1e-6 * Math.max(1, Math.abs(w1)) && Math.abs(w2 - c2) < 1e-6 * Math.max(1, Math.abs(w2)) },
        { label: "Energy lost", detail: `By subtraction ${fmt(lost, 5)} J, by formula ${fmt(lostReduced, 5)} J`, ok: Math.abs(lost - lostReduced) <= 1e-6 * Math.max(1, before) || close(lost, lostReduced) },
      ],
      notes: ["The track is frictionless."],
      at(t) {
        const d = t - IMPACT_AT, hit = d >= 0;
        // Positions are measured from the contact point; the renderer adds each cart's width.
        return { x1: (hit ? w1 : u1) * d, x2: (hit ? w2 : u2) * d, v1: hit ? w1 : u1, v2: hit ? w2 : u2, hit: hit ? 1 : 0 };
      },
    };
  },
};

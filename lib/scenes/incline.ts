import { close, integrateUntil } from "../numeric.ts";
import { fmt, tex } from "../units.ts";
import type { SceneModule } from "./types.ts";

const rad = Math.PI / 180;

export const incline: SceneModule = {
  type: "incline",
  title: "Block on a ramp",
  fits: "One block released from rest on a fixed straight ramp, with or without friction, and no other force: no pushing, pulling, ropes, pulleys or springs. The ramp angle must be known. It must not already be moving at the start.",
  params: [
    { key: "inclineAngle", label: "Ramp angle", symbol: "\\theta", kind: "angle", min: 1, max: 85, step: 1 },
    { key: "rampLength", label: "Ramp length", symbol: "L", kind: "length", min: 0.5, max: 50, step: 0.1, fallback: 5, neededFor: ["slideTime", "bottomSpeed"], hint: "distance travelled along the slope" },
    { key: "mass", label: "Mass", symbol: "m", kind: "mass", min: 0.1, max: 100, step: 0.1, fallback: 1, neededFor: ["normalForce", "frictionForce"] },
    { key: "kineticFriction", label: "Kinetic friction", symbol: "\\mu_k", kind: "ratio", min: 0, max: 1.2, step: 0.01, fallback: 0, hint: "coefficient while sliding; 0 if frictionless or smooth" },
    { key: "staticFriction", label: "Static friction", symbol: "\\mu_s", kind: "ratio", min: 0, max: 1.5, step: 0.01, hint: "coefficient before it moves" },
    { key: "gravity", label: "Gravity", symbol: "g", kind: "accel", min: 1, max: 25, step: 0.1, fallback: 9.8 },
    { key: "rampHeight", label: "Ramp height", symbol: "H", kind: "length", min: 0.1, max: 50, step: 0.1, hint: "vertical height of the starting point; only if stated" },
  ],
  outputs: [
    { key: "acceleration", label: "Acceleration", kind: "accel", question: "What is its acceleration down the ramp?" },
    { key: "slideTime", label: "Time to the bottom", kind: "time", question: "How long does it take to reach the bottom?" },
    { key: "bottomSpeed", label: "Speed at the bottom", kind: "speed", question: "How fast is it going at the bottom?" },
    { key: "normalForce", label: "Normal force", kind: "force", question: "How hard does the ramp push back on the block?" },
    { key: "frictionForce", label: "Friction force", kind: "force", question: "How big is the friction force?" },
  ],
  derive(given) {
    const out: Record<string, number> = {};
    if (given.rampLength === undefined && given.rampHeight !== undefined && given.inclineAngle)
      out.rampLength = given.rampHeight / Math.sin(given.inclineAngle * rad);
    return out;
  },
  problem({ values: v }) {
    if (!(v.inclineAngle > 0 && v.inclineAngle < 90)) return "The ramp angle has to be between 0° and 90°.";
    if (v.rampLength <= 0 || v.mass <= 0 || v.gravity <= 0) return "Length, mass and gravity have to be greater than zero.";
    if (v.kineticFriction < 0 || (v.staticFriction ?? 0) < 0) return "Friction coefficients can't be negative.";
    return null;
  },
  solve({ values: v }) {
    const { inclineAngle: deg, rampLength: L, mass: m, kineticFriction: muK, gravity: g } = v;
    const muS = Math.max(v.staticFriction ?? 0, muK); // static friction is never the weaker of the two
    const s = Math.sin(deg * rad), c = Math.cos(deg * rad);
    const W = m * g, along = W * s, N = W * c;
    const slides = along > muS * N + 1e-12;
    const friction = slides ? muK * N : along;
    const a = slides ? (along - friction) / m : 0;
    const T = slides ? Math.sqrt((2 * L) / a) : null;
    const vEnd = slides ? Math.sqrt(2 * a * L) : null;

    // Second route: add up the force vectors in x and y, then integrate along the slope.
    // The ramp descends to the right, so its surface points along (cos, -sin).
    const ax = (N * s - friction * c) / m;
    const ay = (N * c + friction * s - W) / m;
    const sim = slides && T
      ? integrateUntil(([, , vx, vy]) => [vx, vy, ax, ay], [0, 0, 0, 0], Math.sqrt(L / g) / 500, (y) => L - Math.hypot(y[0], y[1]))
      : null;
    const energyV = slides ? Math.sqrt(Math.max(0, (2 * (W * L * s - friction * L)) / m)) : null;

    // The forces never change on the way down, so show them mid-ramp where there is room to draw.
    const mid = T ? T * Math.SQRT1_2 : 0;
    const steps = [
      {
        title: "Draw every force on the block",
        text: "Gravity pulls straight down and the ramp pushes straight out from its surface." + (muS > 0 ? " Friction acts along the surface, against the slide." : " There is no friction here."),
        tex: [`W = mg = ${tex(m)} \\times ${tex(g)} = ${tex(W)}\\ \\text{N}`],
        t: mid, show: ["weight", "normal", "friction"],
      },
      {
        title: "Tilt your axes and split gravity",
        text: "Measure along the ramp and straight into it. Only gravity needs splitting, and the steeper the ramp, the bigger the part pulling downhill.",
        tex: [
          `W_\\parallel = mg\\sin\\theta = ${tex(along)}\\ \\text{N}`,
          `W_\\perp = mg\\cos\\theta = ${tex(N)}\\ \\text{N}`,
        ],
        t: mid, show: ["weight", "weightParts"],
      },
      {
        title: "Balance the forces into the ramp",
        text: "The block doesn't sink in or lift off, so the normal force exactly cancels the part of gravity pressing into the ramp. That is less than the full weight.",
        tex: [`N = mg\\cos\\theta = ${tex(N)}\\ \\text{N}`],
        t: mid, show: ["normal", "weightParts"],
      },
      slides
        ? {
            title: "See what is left along the ramp",
            text: "Subtract friction from the downhill pull, then divide by mass. The mass cancels, so a heavier block slides exactly the same way.",
            tex: [
              ...(muK > 0 ? [`f = \\mu_k N = ${tex(muK)} \\times ${tex(N)} = ${tex(friction)}\\ \\text{N}`] : []),
              `a = g(\\sin\\theta - \\mu_k\\cos\\theta) = ${tex(a)}\\ \\text{m/s}^2`,
            ],
            t: mid, show: ["weightParts", "friction", "net"],
          }
        : {
            title: "Compare the pull with the grip",
            text: "Static friction can hold more than gravity pulls, so the block never moves. Friction only pushes as hard as it needs to.",
            tex: [`\\mu_s N = ${tex(muS * N)}\\ \\text{N} \\;\\ge\\; mg\\sin\\theta = ${tex(along)}\\ \\text{N}`],
            t: mid, show: ["weightParts", "friction"],
          },
      ...(slides && T && vEnd ? [{
        title: "Follow it to the bottom",
        text: "Constant acceleration from rest. The gaps between the marks grow because it covers more ground every moment.",
        tex: [
          `t = \\sqrt{2L/a} = ${tex(T)}\\ \\text{s}`,
          `v = \\sqrt{2aL} = ${tex(vEnd)}\\ \\text{m/s}`,
        ],
        t: T, show: ["velocity"],
      }] : []),
    ];

    const checks = slides && T && vEnd
      ? [
          { label: "Time to the bottom", detail: `Formula ${fmt(T, 5)} s, step-by-step simulation ${fmt(sim?.t ?? NaN, 5)} s`, ok: !!sim && close(T, sim.t) },
          { label: "Speed at the bottom", detail: `From acceleration ${fmt(vEnd, 5)} m/s, from energy ${fmt(energyV!, 5)} m/s`, ok: close(vEnd, energyV!) },
        ]
      : [{ label: "Forces balance", detail: `Net force ${fmt(m * Math.hypot(ax, ay))} N while it sits still`, ok: m * Math.hypot(ax, ay) < 1e-6 * W }];

    return {
      duration: T ?? 3,
      outputs: { acceleration: a, slideTime: T, bottomSpeed: vEnd, normalForce: N, frictionForce: friction },
      steps, checks,
      notes: slides ? [] : ["The block stays put, so there is no time or speed at the bottom."],
      at(t) {
        if (!T) return { s: L / 2, v: 0 };
        const u = Math.min(Math.max(t, 0), T);
        return { s: 0.5 * a * u * u, v: a * u };
      },
    };
  },
};

import { close, integrateUntil } from "../numeric.ts";
import { fmt, tex } from "../units.ts";
import type { SceneModule } from "./types.ts";

const rad = Math.PI / 180;

export const projectile: SceneModule = {
  type: "projectile",
  title: "Projectile motion",
  fits: "One object launched, thrown, kicked, dropped or rolled off an edge, then moving under gravity alone until it reaches level ground at height zero. No air resistance. The launch speed and angle must be known.",
  params: [
    { key: "launchSpeed", label: "Launch speed", symbol: "v_0", kind: "speed", min: 0, max: 60, step: 0.5, hint: "0 if dropped or released from rest" },
    { key: "launchAngle", label: "Launch angle", symbol: "\\theta", kind: "angle", min: -90, max: 90, step: 1, hint: "above horizontal; 0 if horizontal, 90 if straight up, negative if aimed downward" },
    { key: "launchHeight", label: "Launch height", symbol: "h", kind: "length", min: 0, max: 100, step: 0.5, fallback: 0, hint: "height above where it lands" },
    { key: "gravity", label: "Gravity", symbol: "g", kind: "accel", min: 1, max: 25, step: 0.1, fallback: 9.8 },
  ],
  outputs: [
    { key: "range", label: "Horizontal distance", kind: "length", question: "How far away does it land?" },
    { key: "flightTime", label: "Time in the air", kind: "time", question: "How long is it in the air?" },
    { key: "maxHeight", label: "Highest point", kind: "length", question: "How high above the ground does it get?" },
    { key: "impactSpeed", label: "Landing speed", kind: "speed", question: "How fast is it going when it lands?" },
  ],
  problem({ values: v }) {
    if (v.gravity <= 0) return "Gravity has to be greater than zero.";
    if (v.launchSpeed < 0) return "The launch speed can't be negative.";
    if (v.launchHeight < 0) return "The launch point can't be below the landing point.";
    if (v.launchHeight === 0 && v.launchSpeed * Math.sin(v.launchAngle * rad) <= 1e-9)
      return "With these numbers it never leaves the ground. Raise the angle, the speed or the height.";
    return null;
  },
  solve({ values: v }) {
    const { launchSpeed: v0, launchAngle: deg, launchHeight: h, gravity: g } = v;
    const vx = v0 * Math.cos(deg * rad);
    const vy = v0 * Math.sin(deg * rad);
    const T = (vy + Math.sqrt(vy * vy + 2 * g * h)) / g;
    const range = vx * T;
    const tTop = Math.max(0, vy / g);
    const maxHeight = h + (vy > 0 ? (vy * vy) / (2 * g) : 0);
    const impactSpeed = Math.sqrt(v0 * v0 + 2 * g * h);

    // Second route: integrate the motion step by step without using any of the formulas above.
    const h0 = (Math.abs(v0) / g + Math.sqrt((2 * h) / g)) / 1000;
    const sim = integrateUntil(([, , a, b]) => [a, b, 0, -g], [0, h, vx, vy], h0, (y) => y[1]);
    const simTop = vy > 0 ? integrateUntil(([, , a, b]) => [a, b, 0, -g], [0, h, vx, vy], h0, (y) => y[3])?.y[1] ?? NaN : h;
    const simSpeed = sim ? Math.hypot(sim.y[2], sim.y[3]) : NaN;

    const steps = [
      {
        title: "Split the launch velocity in two",
        text: "Sideways and up-down motion don't affect each other, so treat them as two separate problems.",
        tex: [
          `v_x = v_0\\cos\\theta = ${tex(v0)}\\cos ${tex(deg)}^\\circ = ${tex(vx)}\\ \\text{m/s}`,
          `v_y = v_0\\sin\\theta = ${tex(v0)}\\sin ${tex(deg)}^\\circ = ${tex(vy)}\\ \\text{m/s}`,
        ],
        t: 0, show: ["components"],
      },
      ...(vy > 0 ? [{
        title: "Find the top",
        text: "Gravity only changes the vertical part. At the top it has shrunk to zero, but the sideways part is untouched.",
        tex: [
          `t_{top} = \\frac{v_y}{g} = \\frac{${tex(vy)}}{${tex(g)}} = ${tex(tTop)}\\ \\text{s}`,
          `y_{max} = h + \\frac{v_y^2}{2g} = ${tex(maxHeight)}\\ \\text{m}`,
        ],
        t: tTop, show: ["components", "height"],
      }] : []),
      {
        title: "Use the vertical motion to get the time",
        text: h > 0
          ? "It lands when its height reaches zero. It starts above the landing point, so the fall takes longer than the rise."
          : "It lands when its height is back to zero. Up and down take the same time.",
        tex: [
          "0 = h + v_y t - \\tfrac{1}{2} g t^2",
          `t = \\frac{v_y + \\sqrt{v_y^2 + 2gh}}{g} = ${tex(T)}\\ \\text{s}`,
        ],
        t: T, show: ["components", "gravity"],
      },
      {
        title: "Use that time for the horizontal distance",
        text: "Nothing pushes it sideways, so the marks along the ground are evenly spaced. Distance is speed times time.",
        tex: [`x = v_x t = ${tex(vx)} \\times ${tex(T)} = ${tex(range)}\\ \\text{m}`],
        t: T, show: ["ground", "range"],
      },
      {
        title: "Combine both parts for the landing speed",
        text: "The two velocity parts are the sides of a right triangle. The actual speed is the long side.",
        tex: [`v = \\sqrt{v_x^2 + v_{y,\\text{land}}^2} = \\sqrt{v_0^2 + 2gh} = ${tex(impactSpeed)}\\ \\text{m/s}`],
        t: T, show: ["components"],
      },
    ];

    return {
      duration: T,
      outputs: { range, flightTime: T, maxHeight, impactSpeed },
      steps,
      checks: [
        { label: "Time in the air", detail: `Formula ${fmt(T, 5)} s, step-by-step simulation ${fmt(sim?.t ?? NaN, 5)} s`, ok: !!sim && close(T, sim.t) },
        { label: "Distance", detail: `Formula ${fmt(range, 5)} m, simulation ${fmt(sim?.y[0] ?? NaN, 5)} m`, ok: !!sim && Math.abs(range - sim.y[0]) <= 1e-4 * Math.max(1, range) },
        { label: "Highest point", detail: `Formula ${fmt(maxHeight, 5)} m, simulation ${fmt(simTop, 5)} m`, ok: close(maxHeight, simTop) },
        { label: "Landing speed", detail: `Energy conservation ${fmt(impactSpeed, 5)} m/s, simulation ${fmt(simSpeed, 5)} m/s`, ok: close(impactSpeed, simSpeed) },
      ],
      notes: ["Air resistance is ignored."],
      at(t) {
        const s = Math.min(Math.max(t, 0), T);
        return { x: vx * s, y: Math.max(0, h + vy * s - 0.5 * g * s * s), vx, vy: vy - g * s };
      },
    };
  },
};

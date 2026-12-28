import { close, integrateUntil, rk4 } from "../numeric.ts";
import { fmt, tex } from "../units.ts";
import type { SceneModule } from "./types.ts";

const rad = Math.PI / 180;

function agm(a: number, b: number): number {
  for (let i = 0; i < 40 && Math.abs(a - b) > 1e-15 * a; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)];
  return a;
}

export const pendulum: SceneModule = {
  type: "pendulum",
  title: "Pendulum",
  fits: "A small mass on a light string or rod, released from rest and swinging freely in one plane. The length must be known. Not a physical, conical, driven or damped pendulum.",
  params: [
    { key: "pendulumLength", label: "String length", symbol: "L", kind: "length", min: 0.1, max: 20, step: 0.05 },
    { key: "releaseAngle", label: "Release angle", symbol: "\\theta_0", kind: "angle", min: 1, max: 170, step: 1, fallback: 10, neededFor: ["maxSpeed", "exactPeriod"], hint: "measured from straight down" },
    { key: "gravity", label: "Gravity", symbol: "g", kind: "accel", min: 1, max: 25, step: 0.1, fallback: 9.8 },
  ],
  outputs: [
    { key: "period", label: "Period (textbook)", kind: "time", question: "How long does one full swing take, there and back?" },
    { key: "exactPeriod", label: "Period (exact)", kind: "time", question: "How long does one full swing really take from this angle?" },
    { key: "maxSpeed", label: "Top speed", kind: "speed", question: "How fast is it going at the lowest point?" },
  ],
  problem({ values: v }) {
    if (v.pendulumLength <= 0 || v.gravity <= 0) return "Length and gravity have to be greater than zero.";
    if (!(Math.abs(v.releaseAngle) > 0 && Math.abs(v.releaseAngle) < 180)) return "The release angle has to be more than 0° and less than 180°.";
    return null;
  },
  solve({ values: v }) {
    const { pendulumLength: L, gravity: g } = v;
    const th0 = Math.abs(v.releaseAngle) * rad;
    const small = 2 * Math.PI * Math.sqrt(L / g);
    const exact = small / agm(1, Math.cos(th0 / 2));
    const maxSpeed = Math.sqrt(2 * g * L * (1 - Math.cos(th0)));
    const errPct = (100 * (exact - small)) / exact;

    const f = ([th, om]: number[]) => [om, -(g / L) * Math.sin(th)];
    const quarter = integrateUntil(f, [th0, 0], small / 4000, (y) => y[0]);
    const simPeriod = quarter ? quarter.t * 4 : NaN;
    const simSpeed = quarter ? Math.abs(quarter.y[1]) * L : NaN;

    // One period of samples to draw from.
    const n = 720, table: number[][] = [[th0, 0]];
    for (let i = 0; i < n; i++) table.push(rk4(f, table[i], exact / n));

    const drop = L * (1 - Math.cos(th0));
    return {
      duration: exact * 2,
      outputs: { period: small, exactPeriod: exact, maxSpeed },
      steps: [
        {
          title: "Find what pulls it back",
          text: "The string cancels part of gravity. What is left points along the arc, back towards the middle, and it is stronger the further out you go.",
          tex: [`a = g\\sin\\theta_0 = ${tex(g * Math.sin(th0))}\\ \\text{m/s}^2`],
          t: 0, show: ["weight", "restoring", "angle"],
        },
        {
          title: "Use the textbook period",
          text: "For small swings, sin θ is almost equal to θ and the period depends only on length and gravity. The mass and the angle drop out.",
          tex: [`T = 2\\pi\\sqrt{\\frac{L}{g}} = 2\\pi\\sqrt{\\frac{${tex(L)}}{${tex(g)}}} = ${tex(small)}\\ \\text{s}`],
          t: exact / 2, show: ["angle"],
        },
        {
          title: "See how good that shortcut is here",
          text: errPct < 1
            ? `From ${fmt(th0 / rad)}° the shortcut is only ${fmt(errPct, 2)}% short of the real period, so it is safe to use.`
            : `From ${fmt(th0 / rad)}° the real swing is slower. The shortcut comes out ${fmt(errPct, 2)}% short. Try a smaller angle and watch the gap close.`,
          tex: [`T_{\\text{exact}} = ${tex(exact, 4)}\\ \\text{s} \\quad\\text{vs}\\quad ${tex(small, 4)}\\ \\text{s}`],
          t: exact, show: ["angle"],
        },
        {
          title: "Trade height for speed",
          text: "All the height it loses turns into speed, so it is fastest at the bottom.",
          tex: [
            `h = L(1-\\cos\\theta_0) = ${tex(drop)}\\ \\text{m}`,
            `v = \\sqrt{2gh} = ${tex(maxSpeed)}\\ \\text{m/s}`,
          ],
          t: exact / 4, show: ["velocity", "drop"],
        },
      ],
      checks: [
        { label: "Exact period", detail: `Formula ${fmt(exact, 5)} s, step-by-step simulation ${fmt(simPeriod, 5)} s`, ok: close(exact, simPeriod) },
        { label: "Top speed", detail: `From energy ${fmt(maxSpeed, 5)} m/s, simulation ${fmt(simSpeed, 5)} m/s`, ok: close(maxSpeed, simSpeed) },
      ],
      notes: ["The string's mass and air resistance are ignored."],
      at(t) {
        const u = ((((t % exact) + exact) % exact) / exact) * n;
        const i = Math.min(n - 1, Math.floor(u)), k = u - i;
        return { theta: table[i][0] * (1 - k) + table[i + 1][0] * k, omega: table[i][1] * (1 - k) + table[i + 1][1] * k };
      },
    };
  },
};

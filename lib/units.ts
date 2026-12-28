/** Unit handling. The model reports numbers exactly as printed; conversion happens here, in tested code. */

export type Kind =
  | "speed" | "angle" | "length" | "mass" | "accel" | "time"
  | "force" | "energy" | "ratio" | "count";

/** SI symbol shown for each kind. Angles stay in degrees because that is how students read them. */
export const SI: Record<Kind, string> = {
  speed: "m/s", angle: "°", length: "m", mass: "kg", accel: "m/s²",
  time: "s", force: "N", energy: "J", ratio: "", count: "",
};

const TABLE = {
  "m/s": ["speed", 1], "km/h": ["speed", 1 / 3.6], mph: ["speed", 0.44704], "ft/s": ["speed", 0.3048], "cm/s": ["speed", 0.01],
  deg: ["angle", 1], rad: ["angle", 180 / Math.PI],
  m: ["length", 1], cm: ["length", 0.01], mm: ["length", 0.001], km: ["length", 1000], ft: ["length", 0.3048], in: ["length", 0.0254],
  kg: ["mass", 1], g: ["mass", 0.001], lb: ["mass", 0.45359237],
  "m/s^2": ["accel", 1], "ft/s^2": ["accel", 0.3048],
  s: ["time", 1], ms: ["time", 0.001], min: ["time", 60],
  N: ["force", 1], kN: ["force", 1000],
  J: ["energy", 1], kJ: ["energy", 1000],
  none: ["ratio", 1], percent: ["ratio", 0.01],
} as const satisfies Record<string, readonly [Kind, number]>;

export type Unit = keyof typeof TABLE;
export const UNITS = Object.keys(TABLE) as [Unit, ...Unit[]];

/** Convert to SI (degrees for angles). Returns null if the unit measures a different kind of thing. */
export function toSI(value: number, unit: Unit, kind: Kind): number | null {
  const [unitKind, factor] = TABLE[unit];
  if (unitKind === kind) return value * factor;
  if (kind === "count" && unit === "none") return value;
  return null;
}

/** Three significant figures, no scientific notation for everyday sizes, real minus sign. */
export function fmt(x: number, sig = 3): string {
  if (!Number.isFinite(x)) return "none";
  if (Math.abs(x) < 1e-9) return "0";
  const abs = Math.abs(x);
  const s = abs >= 1e5 || abs < 1e-3
    ? x.toExponential(sig - 1)
    : String(Number(x.toPrecision(Math.max(sig, Math.ceil(Math.log10(abs + 1e-12))))));
  return s.replace("-", "−");
}

/** Same number, safe inside a TeX string. */
export const tex = (x: number, sig = 3) => fmt(x, sig).replace("−", "-");

export const withUnit = (x: number, kind: Kind) =>
  `${fmt(x)}${kind === "angle" ? "°" : SI[kind] ? ` ${SI[kind]}` : ""}`;

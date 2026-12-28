/** Small numerical toolkit. Used only to double-check the closed-form answers by a different route. */

export type Deriv = (y: number[]) => number[];

export function rk4(f: Deriv, y: number[], h: number): number[] {
  const add = (a: number[], b: number[], s: number) => a.map((v, i) => v + s * b[i]);
  const k1 = f(y);
  const k2 = f(add(y, k1, h / 2));
  const k3 = f(add(y, k2, h / 2));
  const k4 = f(add(y, k3, h));
  return y.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/**
 * March from y0 until `event` changes from positive to zero or below, then bisect inside the last
 * step to pin the moment down. Returns null if the event never happens within maxSteps.
 */
export function integrateUntil(
  f: Deriv, y0: number[], h: number, event: (y: number[]) => number, maxSteps = 200_000,
): { t: number; y: number[] } | null {
  let y = y0;
  for (let n = 0; n < maxSteps; n++) {
    const next = rk4(f, y, h);
    if (event(next) <= 0 && (n > 0 || event(y) > 0)) {
      let lo = 0, hi = h;
      for (let i = 0; i < 60; i++) {
        const mid = (lo + hi) / 2;
        if (event(rk4(f, y, mid)) > 0) lo = mid; else hi = mid;
      }
      return { t: n * h + hi, y: rk4(f, y, hi) };
    }
    y = next;
  }
  return null;
}

/** Relative closeness, with an absolute floor so comparisons with zero behave. */
export const close = (a: number, b: number, tol = 1e-4) =>
  Math.abs(a - b) <= tol * Math.max(1e-3, Math.abs(a), Math.abs(b));

import { describe, expect, test } from "vitest";
import { SCENES, type SceneType } from "../lib/scenes/index.ts";
import { inversions } from "../lib/scenes/sorting.ts";

const run = (type: SceneType, values: Record<string, number>, list: number[] = [], variant = "none") =>
  SCENES[type].solve({ values, list, variant });
const allOk = (s: { checks: { ok: boolean; label: string; detail: string }[] }) =>
  expect(s.checks.filter((c) => !c.ok)).toEqual([]);

/** Deterministic random numbers so a failure can be reproduced. */
function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

describe("known answers", () => {
  test("projectile from level ground at 45°: R = v²/g", () => {
    const s = run("projectile", { launchSpeed: 20, launchAngle: 45, launchHeight: 0, gravity: 10 });
    expect(s.outputs.range).toBeCloseTo(40, 9);
    expect(s.outputs.maxHeight).toBeCloseTo(10, 9);
    expect(s.outputs.impactSpeed).toBeCloseTo(20, 9);
  });
  test("dropped object: t = √(2h/g)", () => {
    const s = run("projectile", { launchSpeed: 0, launchAngle: 0, launchHeight: 45, gravity: 10 });
    expect(s.outputs.flightTime).toBeCloseTo(3, 9);
    expect(s.outputs.range).toBeCloseTo(0, 9);
  });
  test("frictionless 30° ramp: a = g/2", () => {
    const s = run("incline", { inclineAngle: 30, rampLength: 10, mass: 3, kineticFriction: 0, staticFriction: 0, gravity: 9.8 });
    expect(s.outputs.acceleration).toBeCloseTo(4.9, 9);
    expect(s.outputs.bottomSpeed).toBeCloseTo(Math.sqrt(98), 9);
  });
  test("a sticky ramp holds the block, with friction equal to the pull", () => {
    const s = run("incline", { inclineAngle: 20, rampLength: 5, mass: 2, kineticFriction: 0.3, staticFriction: 0.5, gravity: 9.8 });
    expect(s.outputs.acceleration).toBe(0);
    expect(s.outputs.slideTime).toBeNull();
    expect(s.outputs.frictionForce).toBeCloseTo(19.6 * Math.sin(Math.PI / 9), 9);
    allOk(s);
  });
  test("pendulum: textbook period, and the known 18% excess at 90°", () => {
    const s = run("pendulum", { pendulumLength: 1, releaseAngle: 90, gravity: 9.8 });
    expect(s.outputs.period).toBeCloseTo(2.00709, 4);
    expect(s.outputs.exactPeriod! / s.outputs.period!).toBeCloseTo(1.18034, 4);
  });
  test("equal masses trade velocities in an elastic collision", () => {
    const s = run("collision", { mass1: 2, velocity1: 5, mass2: 2, velocity2: -1, restitution: 1 });
    expect(s.outputs.finalVelocity1).toBeCloseTo(-1, 9);
    expect(s.outputs.finalVelocity2).toBeCloseTo(5, 9);
    expect(s.outputs.energyLost).toBeCloseTo(0, 9);
  });
  test("carts that stick share one velocity", () => {
    const s = run("collision", { mass1: 2, velocity1: 6, mass2: 4, velocity2: 0, restitution: 0 });
    expect(s.outputs.finalVelocity1).toBeCloseTo(2, 9);
    expect(s.outputs.finalVelocity2).toBeCloseTo(2, 9);
    expect(s.outputs.energyLost).toBeCloseTo(24, 9);
  });
  test("binary search tree height, leaves and search", () => {
    const s = run("bst", { searchTarget: 65 }, [50, 30, 70, 20, 40, 60, 80, 65]);
    expect(s.outputs).toEqual({ treeHeight: 3, searchComparisons: 4, leafCount: 4 });
  });
  test("a sorted list builds the worst-case tree, and duplicates are ignored", () => {
    expect(run("bst", {}, [1, 2, 3, 4, 5]).outputs.treeHeight).toBe(4);
    const s = run("bst", { searchTarget: 9 }, [5, 5, 3]);
    expect(s.outputs).toEqual({ treeHeight: 1, searchComparisons: 1, leafCount: 1 });
    allOk(s);
  });
  test("sorting counts", () => {
    expect(inversions([7, 3, 9, 1, 5])).toBe(6);
    expect(run("sorting", {}, [7, 3, 9, 1, 5], "insertion").outputs.swaps).toBe(6);
    expect(run("sorting", {}, [7, 3, 9, 1, 5], "bubble").outputs).toEqual({ swaps: 6, comparisons: 10 });
    expect(run("sorting", {}, [1, 2, 3], "selection").outputs).toEqual({ swaps: 0, comparisons: 3 });
  });
});

describe("both methods agree across random inputs", () => {
  const between = (r: () => number, a: number, b: number) => a + r() * (b - a);
  test("projectile", () => {
    const r = rng(1);
    for (let i = 0; i < 300; i++) allOk(run("projectile", { launchSpeed: between(r, 1, 80), launchAngle: between(r, -80, 89), launchHeight: between(r, 0.5, 100), gravity: between(r, 1.6, 25) }));
  });
  test("incline", () => {
    const r = rng(2);
    for (let i = 0; i < 300; i++) allOk(run("incline", { inclineAngle: between(r, 2, 85), rampLength: between(r, 0.5, 40), mass: between(r, 0.1, 90), kineticFriction: between(r, 0, 0.9), staticFriction: between(r, 0, 1), gravity: between(r, 1.6, 25) }));
  });
  test("pendulum", () => {
    const r = rng(3);
    for (let i = 0; i < 60; i++) allOk(run("pendulum", { pendulumLength: between(r, 0.1, 20), releaseAngle: between(r, 1, 170), gravity: between(r, 1.6, 25) }));
  });
  test("collision", () => {
    const r = rng(4);
    for (let i = 0; i < 500; i++) { const v2 = between(r, -20, 10); allOk(run("collision", { mass1: between(r, 0.1, 50), velocity1: v2 + between(r, 0.1, 30), mass2: between(r, 0.1, 50), velocity2: v2, restitution: r() })); }
  });
  test("trees and sorts", () => {
    const r = rng(5);
    for (let i = 0; i < 200; i++) {
      const list = Array.from({ length: 2 + Math.floor(r() * 9) }, () => Math.floor(r() * 30) - 5);
      allOk(run("bst", { searchTarget: list[0] }, list));
      for (const variant of ["bubble", "insertion", "selection"]) allOk(run("sorting", {}, list, variant));
    }
  });
});

describe("the picture matches the answer", () => {
  test("the drawn ball ends at the reported range, on the ground", () => {
    const s = run("projectile", { launchSpeed: 18, launchAngle: 35, launchHeight: 20, gravity: 9.8 });
    expect(s.at(s.duration).x).toBeCloseTo(s.outputs.range!, 6);
    expect(s.at(s.duration).y).toBeCloseTo(0, 6);
  });
  test("the drawn block reaches the end of the ramp", () => {
    const s = run("incline", { inclineAngle: 30, rampLength: 4, mass: 12, kineticFriction: 0.2, staticFriction: 0.2, gravity: 9.8 });
    expect(s.at(s.duration).s).toBeCloseTo(4, 6);
    expect(s.at(s.duration).v).toBeCloseTo(s.outputs.bottomSpeed!, 6);
  });
  test("the drawn pendulum is back where it started after one exact period", () => {
    const s = run("pendulum", { pendulumLength: 1.5, releaseAngle: 60, gravity: 9.8 });
    expect(s.at(s.outputs.exactPeriod! * 0.9999).theta).toBeCloseTo(Math.PI / 3, 4);
  });
});

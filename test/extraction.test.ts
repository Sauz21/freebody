import { describe, expect, test } from "vitest";
import { EXAMPLES } from "../lib/examples.ts";
import { Extraction, interpret, isGrounded, matchChoice } from "../lib/extraction.ts";
import { getScene } from "../lib/scenes/index.ts";
import { fmt, toSI } from "../lib/units.ts";

const make = (over: Partial<Extraction>): Extraction => ({
  transcript: "", scene: "projectile", unsupportedReason: "", givens: [], list: [], variant: "none", asked: [], choices: [], ...over,
});

describe("units", () => {
  test("converts to SI and rejects mismatched kinds", () => {
    expect(toSI(60, "mph", "speed")).toBeCloseTo(26.8224, 6);
    expect(toSI(Math.PI, "rad", "angle")).toBeCloseTo(180, 9);
    expect(toSI(250, "g", "mass")).toBe(0.25);
    expect(toSI(5, "kg", "length")).toBeNull();
  });
  test("formats for reading", () => {
    expect(fmt(9.8)).toBe("9.8");
    expect(fmt(-3.14159)).toBe("−3.14");
    expect(fmt(1234.5)).toBe("1235");
    expect(fmt(0)).toBe("0");
    expect(fmt(1000)).toBe("1000");
  });
});

describe("grounding", () => {
  const t = "A 1,200 kg car moves at 15 m/s on a frictionless road.";
  test("accepts real quotes, including worded values and thousands separators", () => {
    expect(isGrounded(t, "15 m/s", 15)).toBe(true);
    expect(isGrounded(t, "1,200 kg", 1200)).toBe(true);
    expect(isGrounded(t, "frictionless", 0)).toBe(true);
  });
  test("catches an invented quote and a misread number", () => {
    expect(isGrounded(t, "25 m/s", 25)).toBe(false);
    expect(isGrounded(t, "15 m/s", 51)).toBe(false);
    expect(isGrounded(t, "", 5)).toBe(false);
  });
});

describe("interpret", () => {
  test("every example is valid, fully grounded, and passes its own checks", () => {
    for (const { extraction, id } of EXAMPLES) {
      expect(Extraction.safeParse(extraction).success, id).toBe(true);
      const r = interpret(extraction);
      if (!r.ok) throw new Error(`${id}: ${r.reason}`);
      expect(r.problem.givens.filter((g) => g.status === "check"), id).toEqual([]);
      const s = getScene(r.problem.scene).solve(r.problem);
      expect(s.checks.every((c) => c.ok), id).toBe(true);
      for (const k of r.problem.asked) expect(s.outputs[k], `${id}.${k}`).not.toBeNull();
    }
  });
  test("converts printed units and keeps what was printed", () => {
    const r = interpret(make({
      transcript: "A golf ball leaves at 100 mph at 20°.", asked: ["range"],
      givens: [{ name: "launchSpeed", value: 100, unit: "mph", quote: "100 mph" }, { name: "launchAngle", value: 20, unit: "deg", quote: "20°" }],
    }));
    if (!r.ok) throw new Error(r.reason);
    expect(r.problem.values.launchSpeed).toBeCloseTo(44.704, 6);
    expect(r.problem.givens[0].printed).toBe("100 mph");
    expect(r.problem.givens.find((g) => g.key === "gravity")?.status).toBe("assumed");
  });
  test("refuses instead of guessing when a needed value is missing", () => {
    const r = interpret(make({ transcript: "A ball is thrown at 20°.", asked: ["range"], givens: [{ name: "launchAngle", value: 20, unit: "deg", quote: "20°" }] }));
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining("launch speed") });
  });
  test("refuses when the answer depends on a value it would have to assume", () => {
    const r = interpret(make({ scene: "incline", transcript: "A block sits on a 30° ramp.", asked: ["normalForce"], givens: [{ name: "inclineAngle", value: 30, unit: "deg", quote: "30°" }] }));
    expect(r).toMatchObject({ ok: false, reason: expect.stringContaining("mass") });
  });
  test("works out ramp length from ramp height", () => {
    const r = interpret(make({
      scene: "incline", transcript: "A block slides from a height of 3 m down a 30° ramp.", asked: ["bottomSpeed"],
      givens: [{ name: "inclineAngle", value: 30, unit: "deg", quote: "30°" }, { name: "rampHeight", value: 3, unit: "m", quote: "height of 3 m" }],
    }));
    if (!r.ok) throw new Error(r.reason);
    expect(r.problem.values.rampLength).toBeCloseTo(6, 9);
    expect(r.problem.givens.find((g) => g.key === "rampLength")?.status).toBe("derived");
  });
  test("flags a number that isn't in the problem", () => {
    const r = interpret(make({
      transcript: "A ball is thrown at 12 m/s at 40°.", asked: ["range"],
      givens: [{ name: "launchSpeed", value: 21, unit: "m/s", quote: "12 m/s" }, { name: "launchAngle", value: 40, unit: "deg", quote: "40°" }],
    }));
    if (!r.ok) throw new Error(r.reason);
    expect(r.problem.givens[0].status).toBe("check");
  });
  test("passes on the model's refusal, impossible setups and oversized lists", () => {
    expect(interpret(make({ scene: "unsupported", unsupportedReason: "Air resistance." }))).toMatchObject({ ok: false, reason: "Air resistance." });
    expect(interpret(make({ scene: "bst", list: Array(16).fill(1) }))).toMatchObject({ ok: false });
    expect(interpret(make({ scene: "sorting", list: [2, 1] }))).toMatchObject({ ok: false });
    expect(interpret(make({
      scene: "collision", transcript: "1 2 3 4 0", givens: [
        { name: "mass1", value: 1, unit: "kg", quote: "1" }, { name: "velocity1", value: 2, unit: "m/s", quote: "2" },
        { name: "mass2", value: 3, unit: "kg", quote: "3" }, { name: "velocity2", value: 4, unit: "m/s", quote: "4" },
        { name: "restitution", value: 0, unit: "none", quote: "0" }],
    }))).toMatchObject({ ok: false, reason: expect.stringContaining("never catches up") });
  });
  test("matches the answer to printed choices", () => {
    const choices = [{ label: "A", value: 10 }, { label: "B", value: 20.4 }];
    expect(matchChoice(choices, 20.41)).toEqual({ hit: "B" });
    expect(matchChoice(choices, 15)).toEqual({ hit: null });
    expect(matchChoice([], 15)).toBeNull();
  });
});

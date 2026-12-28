import type { Extraction } from "./extraction.ts";

/**
 * Worked examples with their readings saved, so the app is useful without an API key.
 * They go through exactly the same validation as a live reading.
 */
const base = { unsupportedReason: "", list: [], variant: "none", choices: [], givens: [] };

export const EXAMPLES: { id: string; label: string; extraction: Extraction }[] = [
  {
    id: "cliff", label: "Ball thrown off a cliff",
    extraction: {
      ...base, scene: "projectile", asked: ["range", "impactSpeed"],
      transcript: "A ball is thrown from the top of a 20 m cliff at 18 m/s, 35° above the horizontal. How far from the base of the cliff does it land, and how fast is it moving when it hits the ground?",
      givens: [
        { name: "launchHeight", value: 20, unit: "m", quote: "20 m cliff" },
        { name: "launchSpeed", value: 18, unit: "m/s", quote: "18 m/s" },
        { name: "launchAngle", value: 35, unit: "deg", quote: "35° above the horizontal" },
      ],
    },
  },
  {
    id: "ramp", label: "Crate sliding down a ramp",
    extraction: {
      ...base, scene: "incline", asked: ["acceleration", "bottomSpeed"],
      transcript: "A 12 kg crate is released from rest at the top of a 4.0 m ramp inclined at 30°. The coefficient of kinetic friction is 0.20. Find its acceleration and its speed at the bottom.",
      givens: [
        { name: "mass", value: 12, unit: "kg", quote: "12 kg crate" },
        { name: "rampLength", value: 4, unit: "m", quote: "4.0 m ramp" },
        { name: "inclineAngle", value: 30, unit: "deg", quote: "inclined at 30°" },
        { name: "kineticFriction", value: 0.2, unit: "none", quote: "coefficient of kinetic friction is 0.20" },
      ],
    },
  },
  {
    id: "carts", label: "Two carts that stick",
    extraction: {
      ...base, scene: "collision", asked: ["finalVelocity1", "energyLost"],
      transcript: "A 2.0 kg cart moving right at 6.0 m/s hits a 4.0 kg cart at rest. The carts lock together. What is their velocity afterwards, and how much kinetic energy is lost?",
      givens: [
        { name: "mass1", value: 2, unit: "kg", quote: "2.0 kg cart" },
        { name: "velocity1", value: 6, unit: "m/s", quote: "6.0 m/s" },
        { name: "mass2", value: 4, unit: "kg", quote: "4.0 kg cart" },
        { name: "velocity2", value: 0, unit: "m/s", quote: "at rest" },
        { name: "restitution", value: 0, unit: "none", quote: "lock together" },
      ],
    },
  },
  {
    id: "swing", label: "Pendulum from a wide angle",
    extraction: {
      ...base, scene: "pendulum", asked: ["period"],
      transcript: "A pendulum 1.5 m long is released from 60° to the vertical. What is its period?",
      givens: [
        { name: "pendulumLength", value: 1.5, unit: "m", quote: "1.5 m long" },
        { name: "releaseAngle", value: 60, unit: "deg", quote: "60° to the vertical" },
      ],
    },
  },
  {
    id: "tree", label: "Build a binary search tree",
    extraction: {
      ...base, scene: "bst", asked: ["treeHeight", "searchComparisons"], list: [50, 30, 70, 20, 40, 60, 80, 65],
      transcript: "Insert 50, 30, 70, 20, 40, 60, 80, 65 into an empty binary search tree. What is its height? How many nodes are checked when searching for 65?",
      givens: [{ name: "searchTarget", value: 65, unit: "none", quote: "searching for 65" }],
    },
  },
  {
    id: "sort", label: "Insertion sort by hand",
    extraction: {
      ...base, scene: "sorting", asked: ["swaps"], list: [7, 3, 9, 1, 5], variant: "insertion",
      transcript: "Sort the array [7, 3, 9, 1, 5] using insertion sort. How many swaps are made?",
    },
  },
];

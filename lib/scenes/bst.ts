import { fmt } from "../units.ts";
import type { SceneModule, Solution, Step } from "./types.ts";

export interface TreeNode { value: number; left: number | null; right: number | null; parent: number | null; depth: number; x: number }
export interface TreeFrame {
  /** Nodes with index below this exist so far. */
  size: number;
  at: number | null;
  path: number[];
  carrying: number | null;
  found: boolean;
  caption: string;
}
export interface TreeSolution extends Solution { nodes: TreeNode[]; frames: TreeFrame[] }

export const TREE_FRAME = 0.9;

export const bst: SceneModule<TreeSolution> = {
  type: "bst",
  title: "Binary search tree",
  fits: "Building a plain (unbalanced) binary search tree by inserting a list of numbers in order, optionally then searching it for a value. Not AVL, red-black, heaps, B-trees or deletion.",
  params: [
    { key: "searchTarget", label: "Search for", symbol: "\\text{target}", kind: "count", min: -99, max: 999, step: 1, neededFor: ["searchComparisons"], hint: "only if the problem asks to search for a value" },
  ],
  outputs: [
    { key: "treeHeight", label: "Tree height", kind: "count", question: "How many links deep is the deepest node?" },
    { key: "searchComparisons", label: "Nodes checked", kind: "count", question: "How many nodes does the search look at?" },
    { key: "leafCount", label: "Leaves", kind: "count", question: "How many nodes end up with no children?" },
  ],
  usesList: { min: 1, max: 15, label: "Insert in this order" },
  solve({ list, values }) {
    const nodes: TreeNode[] = [], frames: TreeFrame[] = [], steps: Step[] = [];
    const push = (f: Omit<TreeFrame, "size">) => frames.push({ size: nodes.length, ...f });
    const now = () => frames.length * TREE_FRAME;

    for (const value of list) {
      const start = now();
      if (!nodes.length) {
        nodes.push({ value, left: null, right: null, parent: null, depth: 0, x: 0 });
        push({ at: 0, path: [0], carrying: null, found: false, caption: `The tree is empty, so ${fmt(value)} becomes the root.` });
        steps.push({ title: `Insert ${fmt(value)}`, text: "The first value is always the root.", t: start, show: [] });
        continue;
      }
      let cur = 0;
      const path = [0];
      const turns: string[] = [];
      for (;;) {
        const node = nodes[cur];
        if (value === node.value) {
          push({ at: cur, path: [...path], carrying: value, found: false, caption: `${fmt(value)} is already here, so nothing is added.` });
          turns.push(`meets itself`);
          break;
        }
        const side = value < node.value ? "left" : "right";
        push({ at: cur, path: [...path], carrying: value, found: false, caption: `${fmt(value)} is ${side === "left" ? "less" : "greater"} than ${fmt(node.value)}, so go ${side}.` });
        turns.push(`${side} of ${fmt(node.value)}`);
        const next = node[side];
        if (next !== null) { cur = next; path.push(cur); continue; }
        const id = nodes.length;
        nodes.push({ value, left: null, right: null, parent: cur, depth: node.depth + 1, x: 0 });
        node[side] = id;
        push({ at: id, path: [...path, id], carrying: null, found: false, caption: `That spot is empty, so ${fmt(value)} goes here.` });
        break;
      }
      steps.push({ title: `Insert ${fmt(value)}`, text: `Go ${turns.join(", then ")}.`, t: start, show: [] });
    }

    // In-order rank gives every node a column, so nothing ever overlaps or moves as the tree grows.
    const order: number[] = [];
    const walk = (i: number | null) => { if (i === null) return; walk(nodes[i].left); order.push(i); walk(nodes[i].right); };
    walk(nodes.length ? 0 : null);
    order.forEach((id, rank) => { nodes[id].x = rank; });

    let comparisons: number | null = null;
    const target = values.searchTarget;
    if (target !== undefined) {
      const start = now();
      let cur: number | null = 0, looked = 0;
      const path: number[] = [];
      while (cur !== null) {
        const node: TreeNode = nodes[cur];
        looked++; path.push(cur);
        if (node.value === target) {
          push({ at: cur, path: [...path], carrying: target, found: true, caption: `Found ${fmt(target)} after looking at ${looked} ${looked === 1 ? "node" : "nodes"}.` });
          break;
        }
        const side: "left" | "right" = target < node.value ? "left" : "right";
        push({ at: cur, path: [...path], carrying: target, found: false, caption: `${fmt(target)} is ${side === "left" ? "less" : "greater"} than ${fmt(node.value)}, so ignore everything on the ${side === "left" ? "right" : "left"}.` });
        cur = node[side];
        if (cur === null) push({ at: null, path: [...path], carrying: target, found: false, caption: `Nothing there. ${fmt(target)} is not in the tree.` });
      }
      comparisons = looked;
      steps.push({ title: `Search for ${fmt(target)}`, text: "Each look throws away one whole side of what is left. That is the point of keeping it sorted.", t: start, show: [] });
    }

    const height = Math.max(0, ...nodes.map((n) => n.depth));
    const leaves = nodes.filter((n) => n.left === null && n.right === null).length;
    // Second route: recount the height level by level, and confirm the sorted-order property.
    let level = nodes.length ? [0] : [], levels = 0;
    while (level.length) { levels++; level = level.flatMap((i) => [nodes[i].left, nodes[i].right].filter((c): c is number => c !== null)); }
    const inorder = order.map((i) => nodes[i].value);
    const expected = [...new Set(list)].sort((a, b) => a - b);

    return {
      nodes, frames, steps,
      duration: frames.length * TREE_FRAME,
      outputs: { treeHeight: height, searchComparisons: comparisons, leafCount: leaves },
      checks: [
        { label: "Reads back in sorted order", detail: `Left to right: ${inorder.map((x) => fmt(x)).join(", ")}`, ok: inorder.join() === expected.join() },
        { label: "Height", detail: `Tracked while inserting ${height}, counted level by level ${levels - 1}`, ok: height === levels - 1 },
      ],
      notes: ["Height counts links, so a single node has height 0. Some courses count nodes instead, which is one more."],
      at: (t) => ({ frame: Math.min(frames.length - 1, Math.max(0, Math.floor(t / TREE_FRAME))) }),
    };
  },
};

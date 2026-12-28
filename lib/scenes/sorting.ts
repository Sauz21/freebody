import { fmt } from "../units.ts";
import type { SceneModule, Solution, Step } from "./types.ts";

export interface SortFrame {
  /** Item ids in their current order. Ids never change, so bars can glide to new places. */
  order: number[];
  compare: number[];
  swapped: boolean;
  /** Positions known to be final. */
  done: number[];
  comparisons: number;
  swaps: number;
  caption: string;
}
export interface SortSolution extends Solution { items: number[]; frames: SortFrame[] }

export const SORT_FRAME = 0.8;

/** Pairs that are out of order, counted by merging. Independent of the sort being shown. */
export function inversions(a: number[]): number {
  if (a.length < 2) return 0;
  const mid = a.length >> 1, l = a.slice(0, mid), r = a.slice(mid);
  let count = inversions(l) + inversions(r);
  l.sort((x, y) => x - y); r.sort((x, y) => x - y);
  let i = 0;
  for (const y of r) { while (i < l.length && l[i] <= y) i++; count += l.length - i; }
  return count;
}

export const sorting: SceneModule<SortSolution> = {
  type: "sorting",
  title: "Sorting an array",
  fits: "Sorting one short list of numbers into ascending order with bubble, insertion or selection sort. Not merge, quick, heap or radix sort, and not descending order.",
  params: [],
  outputs: [
    { key: "swaps", label: "Swaps", kind: "count", question: "How many swaps does it take?" },
    { key: "comparisons", label: "Comparisons", kind: "count", question: "How many times are two values compared?" },
  ],
  usesList: { min: 2, max: 10, label: "Starting list" },
  variants: ["bubble", "insertion", "selection"],
  solve({ list, variant }) {
    const n = list.length;
    const order = list.map((_, i) => i);
    const val = (pos: number) => list[order[pos]];
    const frames: SortFrame[] = [], steps: Step[] = [];
    let comparisons = 0, swaps = 0, done: number[] = [];
    const push = (compare: number[], swapped: boolean, caption: string) =>
      frames.push({ order: [...order], compare, swapped, done: [...done], comparisons, swaps, caption });
    const swap = (i: number, j: number) => { [order[i], order[j]] = [order[j], order[i]]; swaps++; };
    const step = (title: string, text: string) => steps.push({ title, text, t: frames.length * SORT_FRAME, show: [] });

    push([], false, "The list before anything happens.");
    if (variant === "insertion") {
      for (let i = 1; i < n; i++) {
        step(`Insert ${fmt(val(i))}`, "Slide it left past everything bigger, into its place among the values already handled.");
        for (let j = i; j > 0; j--) {
          comparisons++;
          const a = val(j - 1), b = val(j);
          if (a > b) { push([j - 1, j], false, `${fmt(a)} is bigger than ${fmt(b)}, so swap them.`); swap(j - 1, j); push([j - 1, j], true, `${fmt(b)} moves one place left.`); }
          else { push([j - 1, j], false, `${fmt(a)} is not bigger than ${fmt(b)}, so it stays here.`); break; }
        }
      }
    } else if (variant === "selection") {
      for (let i = 0; i < n - 1; i++) {
        step(`Pass ${i + 1}: fill position ${i + 1}`, "Look through everything left for the smallest value, then swap it to the front.");
        let min = i;
        for (let j = i + 1; j < n; j++) {
          comparisons++;
          const smaller = val(j) < val(min);
          push([min, j], false, smaller ? `${fmt(val(j))} is smaller than ${fmt(val(min))}, so it is the new smallest.` : `${fmt(val(j))} is not smaller than ${fmt(val(min))}.`);
          if (smaller) min = j;
        }
        if (min !== i) { const a = val(min); swap(i, min); done.push(i); push([i, min], true, `Swap ${fmt(a)} into position ${i + 1}.`); }
        else { done.push(i); push([i], false, `${fmt(val(i))} is already in the right place.`); }
      }
    } else {
      for (let end = n - 1; end > 0; end--) {
        step(`Pass ${n - end}`, "Compare neighbours from the left. The biggest value left is carried all the way to the end.");
        for (let j = 0; j < end; j++) {
          comparisons++;
          const a = val(j), b = val(j + 1);
          if (a > b) { push([j, j + 1], false, `${fmt(a)} is bigger than ${fmt(b)}, so swap them.`); swap(j, j + 1); push([j, j + 1], true, "Swapped."); }
          else push([j, j + 1], false, `${fmt(a)} is not bigger than ${fmt(b)}, so leave them.`);
        }
        done.push(end);
      }
    }
    done = list.map((_, i) => i);
    push([], false, `Sorted, with ${comparisons} comparisons and ${swaps} ${swaps === 1 ? "swap" : "swaps"}.`);

    const result = order.map((id) => list[id]);
    const inv = inversions(list);
    const all = (n * (n - 1)) / 2;
    const checks = [
      { label: "The result is sorted", detail: result.map((x) => fmt(x)).join(", "), ok: result.join() === [...list].sort((a, b) => a - b).join() },
      variant === "selection"
        ? { label: "Comparisons", detail: `Counted ${comparisons}, formula n(n−1)/2 gives ${all}`, ok: comparisons === all && swaps <= n - 1 }
        : { label: "Swaps", detail: `Counted ${swaps}, and the list starts with ${inv} pairs out of order`, ok: swaps === inv },
    ];
    return {
      items: list, frames, steps, checks,
      duration: frames.length * SORT_FRAME,
      outputs: { swaps, comparisons },
      notes: [
        variant === "bubble" ? "This version always runs every pass. If yours stops early once a pass makes no swaps, it may use fewer comparisons."
          : variant === "insertion" ? "Each one-place shift is counted as a swap."
          : "Swapping a value with itself isn't counted.",
      ],
      at: (t) => ({ frame: Math.min(frames.length - 1, Math.max(0, Math.floor(t / SORT_FRAME))) }),
    };
  },
};

"use client";

import dynamic from "next/dynamic";
import type { SceneType } from "@/lib/scenes";
import type { TreeSolution } from "@/lib/scenes/bst";
import type { SortSolution } from "@/lib/scenes/sorting";
import type { Solution } from "@/lib/scenes/types";
import { fmt } from "@/lib/units";
import { Sort, Tree } from "./scenes2d";
import type { SceneProps } from "./scenes3d";

const Scene3D = dynamic(() => import("./scenes3d"), { ssr: false });

export default function Stage({ type, ...props }: SceneProps & { type: SceneType }) {
  if (type === "bst") return <Tree sol={props.sol as TreeSolution} t={props.t} />;
  if (type === "sorting") return <Sort sol={props.sol as SortSolution} t={props.t} />;
  return <>
    <Scene3D type={type} {...props} />
    {type === "collision" && <Ledger {...props} />}
  </>;
}

/** Running totals beside a collision: what is conserved visibly doesn't move. */
function Ledger({ sol, values, t, show }: { sol: Solution; values: Record<string, number>; t: number; show: string[] }) {
  const s = sol.at(t), energy = show.includes("energy");
  const of = (m: number, v: number) => (energy ? 0.5 * m * v * v : m * v);
  const a = of(values.mass1, s.v1), b = of(values.mass2, s.v2);
  const s0 = sol.at(0);
  const peak = Math.max(...[sol.at(0), sol.at(sol.duration)].flatMap((q) => [of(values.mass1, q.v1), of(values.mass2, q.v2)]).map(Math.abs), Math.abs(of(values.mass1, s0.v1) + of(values.mass2, s0.v2)), 1e-9);
  const start = of(values.mass1, s0.v1) + of(values.mass2, s0.v2);
  const row = (name: string, x: number, mark?: number) => (
    <div key={name}><span>{name}</span><i><b style={{ width: `${(50 * Math.abs(x)) / peak}%`, left: x >= 0 ? "50%" : `${50 - (50 * Math.abs(x)) / peak}%` }} />{mark !== undefined && <em style={{ left: `${50 + (50 * mark) / peak}%` }} title="Total before the collision" />}</i><span>{fmt(x)}</span></div>
  );
  return (
    <div className="bars">
      <strong>{energy ? "Kinetic energy, J" : "Momentum, kg·m/s"}</strong>
      {row("A", a)}{row("B", b)}{row("Together", a + b, start)}
      <small>Red line: total before the collision</small>
    </div>
  );
}

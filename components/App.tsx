"use client";

import { useEffect, useMemo, useState } from "react";
import { EXAMPLES } from "@/lib/examples";
import { interpret, type Problem } from "@/lib/extraction";
import { getScene } from "@/lib/scenes";
import Intake from "./Intake";
import Stage from "./Stage";
import Workspace from "./Workspace";
import { naturalRate, usePlayback } from "./usePlayback";

export default function App() {
  const [problem, setProblem] = useState<Problem | null>(null);
  if (problem) return <Workspace problem={problem} onClose={() => setProblem(null)} />;
  return (
    <div className="app">
      <section className="side">
        <div className="brand"><strong>Freebody</strong></div>
        <Intake onResult={(r) => { if (r.ok) setProblem(r.problem); }} onExample={(x) => { const r = interpret(x); if (r.ok) setProblem(r.problem); }} />
      </section>
      <main className="main hero"><Demo /></main>
    </div>
  );
}

/** The cliff example, thrown once on load and left as a finished strobe picture. */
function Demo() {
  const { problem, sol } = useMemo(() => {
    const r = interpret(EXAMPLES[0].extraction);
    if (!r.ok) throw new Error(r.reason);
    return { problem: r.problem, sol: getScene(r.problem.scene).solve(r.problem) };
  }, []);
  const { t, play, seek } = usePlayback(sol.duration, naturalRate(sol.duration, false));
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { seek(sol.duration); return; }
    const id = setTimeout(play, 700);
    return () => clearTimeout(id);
  }, [play, seek, sol]);
  return (
    <div className="stage">
      <Stage type={problem.scene} sol={sol} values={problem.values} t={t} show={t >= sol.duration ? ["ground", "range"] : ["velocity", "ground"]} />
    </div>
  );
}

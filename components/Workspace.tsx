"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { matchChoice, type Given, type Problem } from "@/lib/extraction";
import { getScene } from "@/lib/scenes";
import { SI, fmt, withUnit } from "@/lib/units";
import Stage from "./Stage";
import { Tex } from "./Tex";
import { naturalRate, usePlayback } from "./usePlayback";

const NOTE: Record<Given["status"], string> = {
  read: "From the problem", derived: "Worked out from the other values",
  assumed: "Not stated, so this is assumed", check: "Check this against the problem",
};

/** Highlight the exact words each value was read from. */
function Transcript({ text, quotes }: { text: string; quotes: string[] }) {
  const spans = quotes.map((q) => [text.toLowerCase().indexOf(q.toLowerCase()), q.length] as const)
    .filter(([i, n]) => i >= 0 && n > 0).sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let pos = 0;
  for (const [i, n] of spans) {
    if (i < pos) continue;
    out.push(text.slice(pos, i), <mark key={i}>{text.slice(i, i + n)}</mark>);
    pos = i + n;
  }
  out.push(text.slice(pos));
  return <p className="transcript">{out}</p>;
}

export default function Workspace({ problem, onClose }: { problem: Problem; onClose: () => void }) {
  const scene = getScene(problem.scene);
  const discrete = !!scene.usesList;
  const [values, setValues] = useState(problem.values);
  const [listText, setListText] = useState(problem.list.join(", "));
  const [variant, setVariant] = useState(problem.variant);
  const [guess, setGuess] = useState("");
  const [phase, setPhase] = useState<"guess" | "shown">("guess");
  const [step, setStep] = useState<number | null>(null);
  // The answer stays covered through the first run, unless the student opens a step to look.
  const [answered, setAnswered] = useState(false);
  const [speed, setSpeed] = useState(1);

  const list = useMemo(() => (discrete ? (listText.match(/-?\d*\.?\d+/g) ?? []).map(Number) : []), [discrete, listText]);
  const { sol, trouble } = useMemo(() => {
    const input = { values, list, variant };
    const u = scene.usesList;
    const bad = u && list.length < u.min ? `Enter at least ${u.min} ${u.min === 1 ? "number" : "numbers"}.`
      : u && list.length > u.max ? `Up to ${u.max} numbers can be drawn clearly.` : scene.problem?.(input) ?? null;
    return bad ? { sol: null, trouble: bad } : { sol: scene.solve(input), trouble: null };
  }, [scene, values, list, variant]);

  const duration = sol?.duration ?? 1;
  const base = naturalRate(duration, discrete);
  const { t, playing, play, pause, seek } = usePlayback(duration, base * speed);

  const changed = values !== problem.values || variant !== problem.variant || list.join() !== problem.list.join();
  const asked = scene.outputs.filter((o) => problem.asked.includes(o.key));
  const first = asked[0];
  const guessed = phase === "shown" && guess.trim() !== "" && Number.isFinite(Number(guess)) ? Number(guess) : null;

  // While playing, list-based scenes follow along with the step being shown.
  const live = sol && discrete ? sol.steps.reduce((k, s, i) => (s.t <= t + 1e-9 ? i : k), 0) : null;
  const current = playing && live !== null ? live : step ?? live ?? 0;
  const active = sol?.steps[Math.min(current, (sol?.steps.length ?? 1) - 1)];
  const stepList = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // Keep the open step visible inside its own column, without moving the page.
    const box = stepList.current, item = box?.children[current] as HTMLElement | undefined;
    if (!box || !item) return;
    const a = item.offsetTop - box.offsetTop, b = a + item.offsetHeight;
    if (a < box.scrollTop) box.scrollTop = a - 12; else if (b > box.scrollTop + box.clientHeight) box.scrollTop = b - box.clientHeight + 12;
  }, [current]);
  const show = phase === "guess" ? ["velocity"] : playing || step === null ? ["velocity", "ground", "momentum"] : active?.show ?? [];

  const edit = (fn: () => void) => { pause(); seek(0); setStep(null); fn(); };
  const reset = () => edit(() => { setValues(problem.values); setListText(problem.list.join(", ")); setVariant(problem.variant); });
  const openStep = (i: number) => { if (!sol) return; pause(); setAnswered(true); setStep(i); seek(sol.steps[i].t); };
  const reveal = () => { setPhase("shown"); setStep(null); seek(0); play(); };

  const finished = t >= duration * (1 - 1e-6);
  useEffect(() => { if (phase === "shown" && finished) setAnswered(true); }, [phase, finished]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code !== "Space" || phase === "guess" || (e.target as HTMLElement).closest("button, input, textarea, select, summary")) return;
      e.preventDefault();
      if (playing) pause(); else { setStep(null); play(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [phase, playing, play, pause]);

  const controls = scene.params.filter((p) => p.key in values && p.key !== "rampHeight");
  const choice = sol && first && !changed ? matchChoice(problem.choices, sol.outputs[first.key]) : null;
  const allOk = sol?.checks.every((c) => c.ok);

  return (
    <div className="app solving">
      <section className="side" aria-label="Problem">
        <div className="brand"><strong>Freebody</strong><button className="link" onClick={onClose}>New problem</button></div>
        <Transcript text={problem.transcript} quotes={problem.givens.flatMap((g) => g.quote ?? [])} />
        <h2>{discrete ? "Try different numbers" : "Change a value and see what happens"}</h2>
        <div className="values">
          {scene.usesList && <div>
            <div className="value-head"><label htmlFor="list">{scene.usesList.label}</label></div>
            <input id="list" className="field" value={listText} onChange={(e) => edit(() => setListText(e.target.value))} />
          </div>}
          {scene.variants && <div>
            <div className="value-head"><label htmlFor="variant">Method</label></div>
            <select id="variant" className="field" value={variant} onChange={(e) => edit(() => setVariant(e.target.value))}>
              {scene.variants.map((v) => <option key={v} value={v}>{v[0].toUpperCase() + v.slice(1)} sort</option>)}
            </select>
          </div>}
          {controls.map((p) => {
            const g = problem.givens.find((x) => x.key === p.key);
            const same = values[p.key] === problem.values[p.key];
            return (
              <div key={p.key}>
                <div className="value-head">
                  <label htmlFor={p.key}>{p.label}</label>
                  <output className={same && g?.status === "read" ? "read" : ""}>{withUnit(values[p.key], p.kind)}</output>
                </div>
                <input id={p.key} type="range" min={Math.min(p.min, problem.values[p.key])} max={Math.max(p.max, problem.values[p.key])} step="any"
                  value={values[p.key]} onChange={(e) => { const v = Math.round(Number(e.target.value) / p.step) * p.step; edit(() => setValues({ ...values, [p.key]: Number(v.toFixed(6)) })); }} />
                <div className={`value-note${same && g?.status === "check" ? " check" : ""}`}>
                  {same && g ? `${NOTE[g.status]}${g.printed ? `, given as ${g.printed}` : ""}` : `Changed from ${withUnit(problem.values[p.key], p.kind)}`}
                </div>
              </div>
            );
          })}
        </div>
        {changed && <p style={{ marginTop: "1rem" }}><button className="btn" onClick={reset}>Reset to the problem</button></p>}
      </section>

      <main className="main">
        <div className="stage">
          {sol ? <Stage type={problem.scene} sol={sol} values={values} t={t} show={show} guessAt={first?.key === "range" && !changed ? guessed : null} />
            : <div className="stage-message"><p>{trouble}</p></div>}
        </div>

        <div className="transport">
          <button className="btn" disabled={!sol || phase === "guess"} onClick={() => { if (playing) pause(); else { setStep(null); play(); } }}>{playing ? "Pause" : finished && phase === "shown" ? "Replay" : "Play"}</button>
          <input type="range" aria-label="Time" min={0} max={duration} step="any" value={t} disabled={!sol || phase === "guess"} onChange={(e) => { pause(); setStep(null); seek(Number(e.target.value)); }} />
          {discrete
            ? <output>Move {sol ? sol.at(t).frame + 1 : 0} of {sol?.frames?.length ?? 0}</output>
            : <output>{phase === "guess" ? "0 s" : `${t.toFixed(2)} of ${fmt(duration)} s`}</output>}
          <select aria-label="Playback speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
            {[0.25, 0.5, 1, 2, 4].map((x) => <option key={x} value={x}>{x === 1 ? "Normal" : `${x}×`}</option>)}
          </select>
        </div>

        <section className="panel" aria-label="Explanation">
          {phase === "guess" && first ? (
            <form className="guess" onSubmit={(e) => { e.preventDefault(); reveal(); }}>
              <h2>{first.question}</h2>
              <p>Guess before you watch, even roughly. Being surprised is what makes it stick.</p>
              <div className="row">
                <label className="sr" htmlFor="guess">Your guess{SI[first.kind] ? ` in ${SI[first.kind]}` : ""}</label>
                <input id="guess" className="field" inputMode="decimal" type="number" step="any" value={guess} onChange={(e) => setGuess(e.target.value)} autoFocus />
                <span>{SI[first.kind]}</span>
                <button className="btn primary" disabled={!sol || !guess.trim()}>Lock it in and play</button>
                <button type="button" className="link" disabled={!sol} onClick={() => { setGuess(""); reveal(); }}>Just show me</button>
              </div>
            </form>
          ) : sol && active ? (
            <div className="explain">
              <ol className="steps" ref={stepList}>
                {sol.steps.map((s, i) => <li key={i}><button aria-current={i === current ? "step" : undefined} onClick={() => openStep(i)}>{s.title}</button></li>)}
              </ol>
              <div className="detail">
                <h3>{active.title}</h3>
                <p>{active.text}</p>
                {active.tex?.map((x) => <Tex key={x}>{x}</Tex>)}
              </div>
              {!answered ? <div className="answers"><p>The answer appears here when the run finishes.</p><p style={{ marginTop: "0.5rem" }}><button className="link" onClick={() => setAnswered(true)}>Show it now</button></p></div> : <div className="answers">
                <dl className="asked">{asked.map((o) => <Row key={o.key} label={o.label} value={sol.outputs[o.key]} kind={o.kind} />)}</dl>
                <dl className="fine">{scene.outputs.filter((o) => !asked.includes(o) && sol.outputs[o.key] !== null).map((o) => <Row key={o.key} label={o.label} value={sol.outputs[o.key]} kind={o.kind} />)}</dl>
                {guessed !== null && !changed && sol.outputs[first.key] !== null && <p className="verdict">{verdict(guessed, sol.outputs[first.key]!, first.kind)}</p>}
                {choice && <p className="verdict">{choice.hit ? `Matches choice ${choice.hit}.` : "None of the printed choices match. Check the values on the left against the problem."}</p>}
                <details open={!allOk}>
                  <summary className={allOk ? "good" : "bad"}>{allOk ? "Worked out two ways, and they agree" : "Two methods disagree, so don't trust this"}</summary>
                  <ul>{sol.checks.map((c) => <li key={c.label}><b>{c.label}</b>{c.detail}</li>)}{sol.notes.map((n) => <li key={n} className="fine">{n}</li>)}</ul>
                </details>
              </div>}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function Row({ label, value, kind }: { label: string; value: number | null; kind: Parameters<typeof withUnit>[1] }) {
  return <div><dt>{label}</dt><dd>{value === null ? "never" : withUnit(value, kind)}</dd></div>;
}

function verdict(guess: number, answer: number, kind: Parameters<typeof withUnit>[1]) {
  const g = withUnit(guess, kind);
  if (Math.abs(guess - answer) <= Math.max(0.02 * Math.abs(answer), 1e-9)) return `You guessed ${g}. Spot on.`;
  if (Math.abs(guess - answer) <= 0.15 * Math.abs(answer)) return `You guessed ${g}. Close.`;
  return `You guessed ${g}, which is too ${guess > answer ? "high" : "low"}.`;
}

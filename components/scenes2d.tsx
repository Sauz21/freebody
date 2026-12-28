import type { SortSolution } from "@/lib/scenes/sorting";
import type { TreeSolution } from "@/lib/scenes/bst";
import { fmt } from "@/lib/units";

const INK = "#1c2b4a", SHEET = "#f7faf0", MARK = "#ffe04a", EDGE = "#a9c08f", BLUE = "#1559c7", GOOD = "#1f6b3f";

export function Tree({ sol, t }: { sol: TreeSolution; t: number }) {
  const frame = sol.frames[sol.at(t).frame];
  const dx = 78, dy = 88, r = 27;
  const depth = Math.max(...sol.nodes.map((n) => n.depth));
  const w = Math.max(6, sol.nodes.length) * dx, h = (depth + 1) * dy + 96;
  const shift = (w - (sol.nodes.length - 1) * dx) / 2;
  const pos = (i: number) => ({ x: shift + sol.nodes[i].x * dx, y: 88 + sol.nodes[i].depth * dy });
  const onPath = new Set(frame.path);
  const at = frame.at === null ? null : pos(frame.at);
  return (
    <>
      <svg className="flat" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={frame.caption}>
        {sol.nodes.slice(0, frame.size).map((n, i) => {
          if (n.parent === null) return null;
          const a = pos(n.parent), b = pos(i), lit = onPath.has(i) && onPath.has(n.parent);
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={lit ? BLUE : EDGE} strokeWidth={lit ? 5 : 3} />;
        })}
        {sol.nodes.slice(0, frame.size).map((n, i) => {
          const { x, y } = pos(i), here = frame.at === i;
          return (
            <g key={i} style={{ transform: `translate(${x}px, ${y}px)` }}>
              <circle r={r} fill={here ? (frame.found ? GOOD : MARK) : SHEET} stroke={onPath.has(i) ? BLUE : INK} strokeWidth={onPath.has(i) ? 4 : 2} />
              <text fontSize={21} style={here && frame.found ? { fill: "#fff" } : undefined}>{fmt(n.value)}</text>
            </g>
          );
        })}
        {frame.carrying !== null && at && !frame.found && (
          <g style={{ transform: `translate(${at.x}px, ${at.y - 56}px)` }}>
            <rect x={-24} y={-17} width={48} height={32} rx={3} fill={INK} /><text fontSize={19} style={{ fill: "#fff" }}>{fmt(frame.carrying)}</text>
          </g>
        )}
      </svg>
      <p className="caption" aria-live="polite">{frame.caption}</p>
    </>
  );
}

export function Sort({ sol, t }: { sol: SortSolution; t: number }) {
  const frame = sol.frames[sol.at(t).frame];
  const n = sol.items.length, bw = 74, gap = 16, H = 260;
  const lo = Math.min(0, ...sol.items), hi = Math.max(1, ...sol.items);
  const w = Math.max(6, n) * (bw + gap) + gap, shift = (w - (n * (bw + gap) - gap)) / 2;
  const height = (v: number) => 34 + ((v - lo) / (hi - lo)) * (H - 34);
  return (
    <>
      <div className="stage-note">{frame.comparisons} compared, {frame.swaps} swapped</div>
      <svg className="flat" viewBox={`0 0 ${w} ${H + 80}`} role="img" aria-label={frame.caption}>
        {sol.items.map((v, id) => {
          const p = frame.order.indexOf(id), active = frame.compare.includes(p), done = frame.done.includes(p);
          return (
            <g key={id} style={{ transform: `translate(${shift + p * (bw + gap)}px, ${H + 56 - height(v)}px)` }}>
              <rect width={bw} height={height(v)} rx={3} fill={active ? MARK : done ? "#a8cfa0" : SHEET} stroke={active && frame.swapped ? BLUE : INK} strokeWidth={active ? 4 : 2} />
              <text x={bw / 2} y={18} fontSize={22}>{fmt(v)}</text>
            </g>
          );
        })}
      </svg>
      <p className="caption" aria-live="polite">{frame.caption}</p>
    </>
  );
}

"use client";

import { Line, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import type { Solution } from "@/lib/scenes/types";
import { fmt } from "@/lib/units";

export interface SceneProps {
  sol: Solution;
  values: Record<string, number>;
  t: number;
  show: string[];
  /** The student's guess for horizontal distance, drawn as a flag. */
  guessAt?: number | null;
}

const INK = "#1c2b4a", OBJECT = "#ffc91f", OBJECT_2 = "#7fb2ff", VELOCITY = "#1559c7", FORCE = "#bf2d1c", NET = "#7a3fb0";
const GRID = "#a9c08f", SOLID = "#cddcb9";
const FOV = 35;
type V3 = [number, number, number];

function niceStep(rough: number) {
  const p = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= rough) ?? 10 * p;
}

const projected = new THREE.Vector3();

/**
 * An ordinary HTML label pinned to a point in the scene. Write a subscript as v_x.
 * `push` slides it clear of that point by its own size, so it never covers an arrowhead at any zoom.
 */
function Tag({ at, text, tone = "", push }: { at: V3; text: string; tone?: string; push?: [number, number] }) {
  const anchor = useRef<THREE.Group>(null);
  const el = useRef<HTMLDivElement | null>(null);
  const box = useRef<[number, number]>([0, 0]);
  const { gl, camera, size } = useThree();

  useEffect(() => {
    const div = document.createElement("div");
    div.style.cssText = "position:absolute;left:0;top:0;visibility:hidden;will-change:transform";
    gl.domElement.parentElement!.appendChild(div);
    el.current = div;
    return () => { div.remove(); el.current = null; };
  }, [gl]);
  useEffect(() => {
    if (!el.current) return;
    el.current.className = `tag ${tone}`;
    el.current.replaceChildren(...text.split(/(_\w)/).map((part) => {
      if (!/^_\w$/.test(part)) return part;
      const sub = document.createElement("sub");
      sub.textContent = part[1];
      return sub;
    }));
    box.current = [el.current.offsetWidth / 2 + 7, el.current.offsetHeight / 2 + 4];
  }, [text, tone, gl]);
  useFrame(() => {
    if (!el.current || !anchor.current) return;
    anchor.current.getWorldPosition(projected).project(camera);
    const x = ((projected.x + 1) / 2) * size.width + (push?.[0] ?? 0) * box.current[0];
    const y = ((1 - projected.y) / 2) * size.height - (push?.[1] ?? 0) * box.current[1];
    el.current.style.visibility = projected.z > 1 ? "hidden" : "visible";
    el.current.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  });
  return <group ref={anchor} position={at} />;
}

// Shared unit shapes, scaled into place, so moving arrows never rebuild geometry.
const SHAFT = new THREE.CylinderGeometry(1, 1, 1, 12);
const HEAD = new THREE.ConeGeometry(1, 1, 16);
const UP = new THREE.Vector3(0, 1, 0);

function Arrow({ from, to, color, label, tone, width = 0.045 }: { from: V3; to: V3; color: string; label?: string; tone?: string; width?: number }) {
  const a = new THREE.Vector3(...from), d = new THREE.Vector3(...to).sub(a), len = d.length();
  if (len < 0.06) return null;
  const dir = d.clone().normalize();
  const head = Math.min(0.32, len * 0.45);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const shaft = a.clone().addScaledVector(dir, (len - head) / 2);
  const tip = a.clone().addScaledVector(dir, len - head / 2);
  return (
    <group>
      <mesh geometry={SHAFT} position={shaft} quaternion={q} scale={[width, len - head, width]} renderOrder={2}><meshBasicMaterial color={color} depthTest={false} transparent /></mesh>
      <mesh geometry={HEAD} position={tip} quaternion={q} scale={[width * 2.8, head, width * 2.8]} renderOrder={2}><meshBasicMaterial color={color} depthTest={false} transparent /></mesh>
      {label && <Tag at={to} push={[dir.x, dir.y]} tone={tone} text={label} />}
    </group>
  );
}

/** The pad's grid, laid flat. One square is a round number of metres, so distances can be read off it. */
function Floor({ y = 0, origin, scale, labels = true }: { y?: number; origin: number; scale: number; labels?: boolean }) {
  const metres = niceStep(1.6 / scale), step = metres * scale;
  const half = 18, back = 6, front = 8;
  const geo = useMemo(() => {
    const p: number[] = [];
    for (let i = Math.ceil((-half - origin) / step); origin + i * step <= half; i++) p.push(origin + i * step, 0, -back, origin + i * step, 0, front);
    for (let z = 0; z >= -back; z -= step) p.push(-half, 0, z, half, 0, z);
    for (let z = step; z <= front; z += step) p.push(-half, 0, z, half, 0, z);
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  }, [origin, step]);
  useEffect(() => () => geo.dispose(), [geo]);
  const ticks = [];
  if (labels) for (let i = 0; origin + i * step <= 7.2; i++) ticks.push(i);
  return (
    <group position={[0, y, 0]}>
      <lineSegments geometry={geo}><lineBasicMaterial color={GRID} /></lineSegments>
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.004, 0]} receiveShadow><planeGeometry args={[80, 40]} /><shadowMaterial opacity={0.16} /></mesh>
      {ticks.map((i) => <Tag key={i} at={[origin + i * step, 0, 1.55]} tone="soft" text={`${fmt(i * metres)}${i === ticks.length - 1 ? " m" : ""}`} />)}
    </group>
  );
}

function Frame({ children, lookY = 2.2, onlyHeight = false }: { children: ReactNode; lookY?: number; onlyHeight?: boolean }) {
  return (
    <Canvas flat shadows="percentage" dpr={[1, 2]} camera={{ fov: FOV, position: [0, lookY + 1.8, 13.5] }}>
      <ambientLight intensity={1.7} />
      {/* Straight overhead, so a shadow always marks the spot directly underneath. */}
      <directionalLight position={[0, 14, 0]} intensity={1.1} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-12} shadow-camera-right={12} shadow-camera-top={6} shadow-camera-bottom={-6} />
      <directionalLight position={[-5, 6, 10]} intensity={1.3} />
      <Fit lookY={lookY} width={onlyHeight ? 9 : 15} />
      {children}
      <OrbitControls makeDefault target={[0, lookY, 0]} enablePan={false} enableZoom={false} minPolarAngle={0.5} maxPolarAngle={Math.PI / 2 - 0.03} minAzimuthAngle={-1.2} maxAzimuthAngle={1.2} />
    </Canvas>
  );
}

/** Back the camera off on narrow screens so the whole scene stays in view. */
function Fit({ lookY, width }: { lookY: number; width: number }) {
  const { camera, size } = useThree();
  const aspect = size.width / size.height;
  useEffect(() => {
    const d = Math.max(13.5, width / (2 * Math.tan((FOV * Math.PI) / 360) * aspect));
    camera.position.set(0, lookY + d * 0.14, d);
    camera.lookAt(0, lookY, 0);
  }, [camera, aspect, lookY, width]);
  return null;
}

function Ball({ at, r = 0.27, ghost = false, color = OBJECT }: { at: V3; r?: number; ghost?: boolean; color?: string }) {
  return (
    <mesh position={at} castShadow={!ghost}>
      <sphereGeometry args={[r, 32, 20]} />
      {ghost ? <meshBasicMaterial color={INK} transparent opacity={0.2} depthWrite={false} /> : <meshStandardMaterial color={color} roughness={0.45} />}
    </mesh>
  );
}

/** Evenly spaced moments in time, like the flashes in a strobe photograph. */
function flashes(duration: number, t: number) {
  const gap = niceStep(duration / 18);
  const out: number[] = [];
  for (let i = 0; i * gap <= Math.min(t, duration) + 1e-9; i++) out.push(i * gap);
  return { gap, times: out };
}

function Projectile({ sol, values, t, show, guessAt }: SceneProps) {
  const range = sol.outputs.range ?? 0, top = sol.outputs.maxHeight ?? 0, h = values.launchHeight;
  const k = Math.min(10.5 / Math.max(range, guessAt ?? 0, 1e-6), 4.9 / Math.max(top, 1e-6));
  const cliff = h > 0 ? 1.6 : 0;
  const ox = -(range * k) / 2 + cliff / 2;
  const p = (time: number): V3 => { const s = sol.at(time); return [ox + s.x * k, s.y * k, 0]; };
  const now = sol.at(t), at = p(t);
  const vk = 2.3 / Math.max(sol.outputs.impactSpeed ?? 1, values.launchSpeed, 1e-6);
  const { times } = flashes(sol.duration, t);
  const trail = useMemo(() => Array.from({ length: 81 }, (_, i) => p((sol.duration * i) / 80)), [sol, k, ox]);
  const upTo = Math.max(2, Math.ceil((t / sol.duration) * 80) + 1);
  const landed = t >= sol.duration - 1e-9;

  return (
    <>
      <Floor origin={ox} scale={k} />
      {h > 0 && <mesh position={[ox - cliff / 2, (h * k) / 2, 0]} castShadow receiveShadow><boxGeometry args={[cliff, h * k, 2]} /><meshStandardMaterial color={SOLID} /></mesh>}
      <group position-y={0.27}>
        {t > 0 && <Line points={trail.slice(0, upTo)} color={INK} lineWidth={1.5} transparent opacity={0.45} />}
        {times.map((s) => <Ball key={s} at={p(s)} ghost r={0.2} />)}
        <Ball at={at} />
        {show.includes("components") && <>
          <Arrow from={at} to={[at[0] + now.vx * vk, at[1], 0]} color={VELOCITY} label={`v_x ${fmt(now.vx)}`} tone="v" width={0.03} />
          <Arrow from={at} to={[at[0], at[1] + now.vy * vk, 0]} color={VELOCITY} label={`v_y ${fmt(now.vy)}`} tone="v" width={0.03} />
        </>}
        {!show.includes("range") && <Arrow from={at} to={[at[0] + now.vx * vk, at[1] + now.vy * vk, 0]} color={VELOCITY} label={show.includes("components") ? undefined : `${fmt(Math.hypot(now.vx, now.vy))} m/s`} tone="v" />}
        {show.includes("gravity") && <Arrow from={at} to={[at[0], at[1] - 1.1, 0]} color={FORCE} label="gravity" tone="f" />}
      </group>
      {show.includes("ground") && times.map((s) => {
        const [x, y] = p(s);
        return <group key={s}><Line points={[[x, y + 0.27, 0], [x, 0, 0]]} color={INK} lineWidth={1} transparent opacity={0.3} /><mesh position={[x, 0.01, 0]} rotation-x={-Math.PI / 2}><circleGeometry args={[0.1, 20]} /><meshBasicMaterial color={INK} /></mesh></group>;
      })}
      {show.includes("range") && landed && range > 0 && <>
        <Line points={[[ox, 0.02, 0.35], [ox + range * k, 0.02, 0.35]]} color={INK} lineWidth={3} />
        <Tag at={[ox + range * k, 0.02, 0.35]} push={[1.15, 0]} text={`${fmt(range)} m`} />
      </>}
      {show.includes("height") && <><Line points={[[at[0], 0, 0], [at[0], top * k, 0]]} color={INK} lineWidth={2} /><Tag at={[at[0] - 0.7, (top * k) / 2, 0]} text={`${fmt(top)} m`} /></>}
      {guessAt != null && guessAt >= 0 && <group position={[ox + guessAt * k, 0, 0]}>
        <mesh position-y={0.6}><cylinderGeometry args={[0.025, 0.025, 1.2, 8]} /><meshBasicMaterial color={INK} /></mesh>
        <mesh position={[0.27, 1.02, 0]}><planeGeometry args={[0.54, 0.34]} /><meshBasicMaterial color={FORCE} side={THREE.DoubleSide} /></mesh>
        <Tag at={[0, 1.5, 0]} tone="f" text="your guess" />
      </group>}
    </>
  );
}

function Incline({ sol, values, t, show }: SceneProps) {
  const th = (values.inclineAngle * Math.PI) / 180, L = values.rampLength;
  const c = Math.cos(th), s = Math.sin(th), half = 0.45, pad = 0.6;
  const k = Math.min(9.5 / (L * c), 3.8 / (L * s));
  const run = L * k * c, rise = L * k * s;
  const base = pad * s; // lift everything so the slope can run on a little past both ends
  const ox = -run / 2;
  const shape = useMemo(() => {
    const g = new THREE.Shape();
    g.moveTo(ox - pad * c, 0); g.lineTo(ox - pad * c, base + rise + pad * s); g.lineTo(ox + run + pad * c, 0); g.closePath();
    return g;
  }, [ox, run, rise, base, c, s]);
  const now = sol.at(t);
  const on = (d: number, out = half): V3 => [ox + d * k * c + out * s, base + rise - d * k * s + out * c, 0];
  const at = on(now.s);
  const W = values.mass * values.gravity, fk = 2.3 / W;
  const N = sol.outputs.normalForce ?? 0, f = sol.outputs.frictionForce ?? 0, along = W * s;
  const plus = (x: number, y: number): V3 => [at[0] + x, at[1] + y, 0];
  const { times } = flashes(sol.duration, sol.outputs.slideTime ? t : 0);

  return (
    <>
      <Floor origin={ox} scale={k} labels={false} />
      <mesh position-z={-1.1} castShadow receiveShadow><extrudeGeometry args={[shape, { depth: 2.2, bevelEnabled: false }]} /><meshStandardMaterial color={SOLID} /></mesh>
      <Tag at={[ox + run - 1.25, 0.24, 1.12]} text={`${fmt(values.inclineAngle)}°`} />
      <Tag at={[on(L / 2, 0)[0] - 0.3, on(L / 2, 0)[1] - 0.7, 1.12]} tone="soft" text={`${fmt(L)} m`} />
      {times.map((u) => { const q = on(sol.at(u).s, 0.02); return <mesh key={u} position={[q[0], q[1], 1.0]} rotation-z={-th}><boxGeometry args={[0.07, 0.03, 0.24]} /><meshBasicMaterial color={INK} /></mesh>; })}
      <mesh position={at} rotation-z={-th} castShadow><boxGeometry args={[half * 2, half * 2, half * 2]} /><meshStandardMaterial color={OBJECT} roughness={0.6} /></mesh>
      {show.includes("weight") && <Arrow from={at} to={plus(0, -W * fk)} color={FORCE} label={`weight ${fmt(W)} N`} tone="f" />}
      {show.includes("weightParts") && <>
        <Arrow from={at} to={plus(along * fk * c, -along * fk * s)} color={FORCE} label={`downhill ${fmt(along)} N`} tone="f" width={0.03} />
        <Arrow from={at} to={plus(-W * c * fk * s, -W * c * fk * c)} color={FORCE} label={`into ramp ${fmt(W * c)} N`} tone="f" width={0.03} />
      </>}
      {show.includes("normal") && <Arrow from={at} to={plus(N * fk * s, N * fk * c)} color={FORCE} label={`normal ${fmt(N)} N`} tone="f" />}
      {show.includes("friction") && f > 0 && <Arrow from={at} to={plus(-f * fk * c, f * fk * s)} color={FORCE} label={`friction ${fmt(f)} N`} tone="f" />}
      {show.includes("net") && <Arrow from={plus(half * 1.3 * s, half * 1.3 * c)} to={plus(half * 1.3 * s + (along - f) * fk * c, half * 1.3 * c - (along - f) * fk * s)} color={NET} label="net" width={0.06} />}
      {show.includes("velocity") && now.v > 0 && <Arrow from={at} to={plus((2.2 * now.v * c) / (sol.outputs.bottomSpeed ?? 1), (-2.2 * now.v * s) / (sol.outputs.bottomSpeed ?? 1))} color={VELOCITY} label={`${fmt(now.v)} m/s`} tone="v" />}
    </>
  );
}

function Pendulum({ sol, values, t, show }: SceneProps) {
  const L = values.pendulumLength, th0 = (Math.abs(values.releaseAngle) * Math.PI) / 180;
  const len = th0 > Math.PI / 2 ? 2.3 : 4;
  const k = len / L, py = len + 0.75;
  const spot = (theta: number, r = len): V3 => [r * Math.sin(theta), py - r * Math.cos(theta), 0];
  const now = sol.at(t), at = spot(now.theta);
  const period = sol.outputs.exactPeriod ?? 1, vmax = sol.outputs.maxSpeed ?? 1, v = now.omega * L;
  const { times } = flashes(period / 2, t);
  const arc = (from: number, to: number, r: number) => Array.from({ length: 41 }, (_, i) => spot(from + ((to - from) * i) / 40, r));
  const pull = Math.sin(now.theta) * 2.1;

  return (
    <>
      <Floor origin={0} scale={k} labels={false} />
      <mesh position={[0, py + 0.08, 0]} castShadow><boxGeometry args={[2.2, 0.16, 0.7]} /><meshStandardMaterial color={SOLID} /></mesh>
      <Line points={[[0, py, 0], [0, py - len, 0]]} color={INK} lineWidth={1} dashed dashSize={0.14} gapSize={0.1} transparent opacity={0.5} />
      <Line points={arc(-th0, th0, len)} color={INK} lineWidth={1} transparent opacity={0.3} />
      {times.map((u) => <Ball key={u} at={spot(sol.at(u).theta)} ghost r={0.22} />)}
      <Line points={[[0, py, 0], at]} color={INK} lineWidth={2.5} />
      <Ball at={at} r={0.32} />
      <Tag at={[spot(now.theta, len * 0.55)[0] + (now.theta >= 0 ? 0.55 : -0.55), spot(now.theta, len * 0.55)[1], 0]} tone="soft" text={`${fmt(L)} m`} />
      {show.includes("angle") && Math.abs(now.theta) > 0.02 && <>
        <Line points={arc(0, now.theta, 1)} color={INK} lineWidth={2} />
        <Tag at={spot(now.theta / 2, 1.4)} text={`${fmt(Math.abs(now.theta * 180) / Math.PI)}°`} />
      </>}
      {show.includes("weight") && <Arrow from={at} to={[at[0], at[1] - 2.1, 0]} color={FORCE} label="gravity" tone="f" width={0.03} />}
      {show.includes("restoring") && <Arrow from={at} to={[at[0] - pull * Math.cos(now.theta), at[1] - pull * Math.sin(now.theta), 0]} color={FORCE} label="pull back" tone="f" />}
      {show.includes("velocity") && <Arrow from={at} to={[at[0] + (2.2 * v * Math.cos(now.theta)) / vmax, at[1] + (2.2 * v * Math.sin(now.theta)) / vmax, 0]} color={VELOCITY} label={`${fmt(Math.abs(v))} m/s`} tone="v" />}
      {show.includes("drop") && (() => { const y0 = spot(th0)[1], x = -spot(Math.min(th0, Math.PI / 2))[0] - 0.4; return <>
        <Line points={[[x, y0, 0], [spot(th0)[0], y0, 0]]} color={INK} lineWidth={1} dashed dashSize={0.14} gapSize={0.1} />
        <Line points={[[x, y0, 0], [x, py - len, 0]]} color={INK} lineWidth={2} />
        <Tag at={[x - 0.7, (y0 + py - len) / 2, 0]} text={`${fmt(L * (1 - Math.cos(th0)))} m`} /></>; })()}
    </>
  );
}

function Cart({ x, w, color, name, note }: { x: number; w: number; color: string; name: string; note: string }) {
  const y = 0.22 + w * 0.35;
  return (
    <group position-x={x}>
      <mesh position-y={y} castShadow><boxGeometry args={[w, w * 0.7, 1.1]} /><meshStandardMaterial color={color} roughness={0.6} /></mesh>
      {[-1, 1].flatMap((i) => [-0.42, 0.42].map((z) => <mesh key={`${i}${z}`} position={[i * w * 0.28, 0.16, z]} rotation-x={Math.PI / 2} castShadow><cylinderGeometry args={[0.16, 0.16, 0.12, 20]} /><meshStandardMaterial color={INK} /></mesh>))}
      <Tag at={[0, y, 0.6]} text={`${name}, ${note}`} />
    </group>
  );
}

function Collision({ sol, values, t, show }: SceneProps) {
  const size = (m: number) => 0.95 + 0.9 * Math.cbrt(m / Math.max(values.mass1, values.mass2));
  const w1 = size(values.mass1), w2 = size(values.mass2);
  const a = sol.at(0), b = sol.at(sol.duration), now = sol.at(t);
  const far = Math.max(...[a.x1, a.x2, b.x1, b.x2].map(Math.abs), 1e-6);
  const k = 4.6 / far;
  const x1 = now.x1 * k - w1 / 2, x2 = now.x2 * k + w2 / 2;
  const vk = 2 / Math.max(Math.abs(a.v1), Math.abs(a.v2), Math.abs(b.v1), Math.abs(b.v2), 1e-6);
  const top = 1.75;
  const arrow = (x: number, v: number) => Math.abs(v) < 1e-9
    ? <Tag at={[x, top, 0]} tone="v" text="at rest" />
    : <Arrow from={[x, top, 0]} to={[x + v * vk, top, 0]} color={VELOCITY} label={`${fmt(v)} m/s`} tone="v" />;
  return (
    <>
      <Floor origin={0} scale={k} labels={false} />
      <Cart x={x1} w={w1} color={OBJECT} name="A" note={`${fmt(values.mass1)} kg`} />
      <Cart x={x2} w={w2} color={OBJECT_2} name="B" note={`${fmt(values.mass2)} kg`} />
      {show.includes("contact")
        ? <><Arrow from={[x1, top, 0]} to={[x1 - 1.6, top, 0]} color={FORCE} label="B on A" tone="f" /><Arrow from={[x2, top, 0]} to={[x2 + 1.6, top, 0]} color={FORCE} label="A on B" tone="f" /></>
        : <>{arrow(x1, now.v1)}{arrow(x2, now.v2)}</>}
    </>
  );
}

const BY_TYPE: Record<string, (p: SceneProps) => ReactNode> = { projectile: Projectile, incline: Incline, pendulum: Pendulum, collision: Collision };
const LOOK: Record<string, number> = { projectile: 2.3, incline: 2.2, pendulum: 2.5, collision: 1.5 };

export default function Scene3D({ type, ...props }: SceneProps & { type: string }) {
  const Scene = BY_TYPE[type];
  return <Frame lookY={LOOK[type]} onlyHeight={type === "pendulum"}><Scene {...props} /></Frame>;
}

/**
 * Measures how often a problem is read correctly. Calls the API, so it costs a little each run.
 *   npm run eval              every case
 *   npm run eval -- mph drag  just those
 */
import Anthropic from "@anthropic-ai/sdk";
import { interpret } from "../lib/extraction.ts";
import { MODEL, readProblem } from "../lib/read-problem.ts";
import { CASES, type Case } from "./cases.ts";

const PRICE = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 }; // dollars per million tokens for MODEL

const wanted = process.argv.slice(2);
const cases = wanted.length ? CASES.filter((c) => wanted.includes(c.id)) : CASES;
if (!cases.length) { console.error(`No such case. Choose from: ${CASES.map((c) => c.id).join(", ")}`); process.exit(1); }

function grade(c: Case, r: ReturnType<typeof interpret>): string[] {
  if (c.expect === "refuse") return r.ok ? [`should have been refused, but was read as ${r.problem.scene}`] : [];
  if (!r.ok) return [`refused: ${r.reason}`];
  const { problem: p } = r, wrong: string[] = [];
  if (p.scene !== c.expect.scene) return [`scene ${p.scene}, expected ${c.expect.scene}`];
  for (const [k, v] of Object.entries(c.expect.values ?? {}))
    if (Math.abs((p.values[k] ?? NaN) - v) > 1e-3 * Math.max(1, Math.abs(v)) || p.values[k] === undefined) wrong.push(`${k} = ${p.values[k]}, expected ${v}`);
  if (c.expect.asked && c.expect.asked.join() !== p.asked.join()) wrong.push(`asked ${p.asked}, expected ${c.expect.asked}`);
  if (c.expect.list && c.expect.list.join() !== p.list.join()) wrong.push(`list ${p.list}`);
  if (c.expect.variant && c.expect.variant !== p.variant) wrong.push(`variant ${p.variant}`);
  const loose = p.givens.filter((g) => g.status === "check");
  if (loose.length) wrong.push(`not traceable to the text: ${loose.map((g) => g.key)}`);
  return wrong;
}

const client = new Anthropic();
const started = performance.now();
const results = await Promise.all(cases.map(async (c) => {
  const t = performance.now();
  try {
    const { extraction, usage: u } = await readProblem(client, { text: c.text });
    const read = interpret(extraction);
    const cost = (u.input_tokens * PRICE.input + u.output_tokens * PRICE.output + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite + (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead) / 1e6;
    return { c, wrong: grade(c, read), said: read.ok ? "" : read.reason, cost, secs: (performance.now() - t) / 1000 };
  } catch (e) { return { c, wrong: [`error: ${(e as Error).message.slice(0, 300)}`], said: "", cost: 0, secs: (performance.now() - t) / 1000 }; }
}));

for (const { c, wrong, said, secs } of results) {
  console.log(`${wrong.length ? "FAIL" : "pass"}  ${c.id.padEnd(12)} ${secs.toFixed(1)}s  ${wrong.join("; ") || (said && `refused: ${said}`)}`);
}
const passed = results.filter((r) => !r.wrong.length).length;
const cost = results.reduce((s, r) => s + r.cost, 0);
console.log(`\n${passed}/${results.length} read correctly with ${MODEL} in ${((performance.now() - started) / 1000).toFixed(0)}s, about $${cost.toFixed(3)} ($${(cost / results.length).toFixed(4)} each)`);
process.exit(passed === results.length ? 0 : 1);

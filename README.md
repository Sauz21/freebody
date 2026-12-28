# Freebody

Paste a screenshot of a physics or data structures problem and get a model you can play, pause and change.

![The cliff example](docs/screenshot.jpg)

## Why not just ask a chatbot?

ChatGPT, Claude and Gemini can all draw interactive visuals now. They do it by writing new code for every question, and generated simulations can run perfectly while showing the wrong physics. A student has no way to tell.

Freebody splits the job so that can't happen quietly:

1. **Claude only reads.** It copies the problem out and fills in a typed form: which scene, which values, and the exact words each value came from. The form has no field for an answer.
2. **The reading is checked.** Each number has to appear in the words it was quoted from, and those words have to appear in the problem. Anything that doesn't line up is flagged, and anything not stated is labelled as an assumption.
3. **Tested code does the physics.** The key answers are computed two independent ways, such as a formula and a step-by-step simulation. If they disagree, the app says not to trust it.
4. **It says no.** Air resistance, pulleys, AVL trees or a missing value get a plain explanation instead of a plausible wrong picture.

Before anything plays, the student is asked to guess. The answer stays covered until the run finishes.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev
```

The six built-in examples work straight away. To read your own problems, the server needs Claude API access:

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

## What it covers

| Scene | Answers |
| --- | --- |
| Projectile motion | distance, time, highest point, landing speed |
| Block on a ramp, with or without friction | acceleration, time, speed, normal force, friction |
| Pendulum, including wide angles | textbook period, exact period, top speed |
| Collision in a line, elastic to sticking | final velocities, energy lost |
| Binary search tree | height, search path, leaves |
| Bubble, insertion and selection sort | swaps, comparisons |

It works forwards only: "how far does it go?" but not yet "what angle do I need?"

## How it's built

Next.js, TypeScript, Three.js through React Three Fiber, KaTeX, and the Claude API with structured outputs.

```
lib/scenes/       one file per scene: what it needs, how to solve it, how to check it
lib/extraction.ts the form Claude fills in, built from the scenes, and its validation
lib/numeric.ts    the independent simulator used for checking
components/       the interface and the renderers
evals/            problems with known readings, including ones that must be refused
```

Adding a scene means adding one file to `lib/scenes` and a renderer. Claude's instructions, the validation and the sliders are all generated from it.

## Tests

```bash
npm test         # solvers against known answers and over a thousand random inputs, validation, usage limits
npm run eval     # how often Claude reads problems correctly (14 cases, a few cents per run)
```

Requests use `claude-opus-5-6` with a fallback model if a request is wrongly declined. That model requires 30-day data retention.

## Putting it online

Every problem read costs a cent or two, so the server enforces two daily limits: 10 per visitor and 100 for the whole site. Change them with `DAILY_LIMIT_PER_VISITOR` and `DAILY_LIMIT_TOTAL`. If the counts can't be trusted, it refuses to read problems rather than spend money it can't track. The examples always work.

On [Vercel](https://vercel.com):

1. Import this repository. The examples work at this point, and reading your own problems is off.
2. Add the Upstash Redis integration from the Marketplace. This is where the counts are kept.
3. Add `ANTHROPIC_API_KEY` as an environment variable, using a new key made just for this site.
4. In the Claude Console, set a monthly spend limit as a backstop.
5. Redeploy.

On a server you run yourself, the counts are kept in memory and reset when it restarts. Put it behind a proxy that sets `X-Forwarded-For`, otherwise a visitor can fake their address and only the whole-site limit protects you.

Visitor addresses are never stored. Only a scrambled ID that changes every day is, for two days.

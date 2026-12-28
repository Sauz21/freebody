import type { Kind } from "../units.ts";

export interface ParamDef {
  key: string;
  label: string;
  symbol: string; // TeX
  kind: Kind;
  min: number;
  max: number;
  step: number;
  /** Used when the problem doesn't state it. The UI marks these as assumptions. */
  fallback?: number;
  /** Outputs that make no sense unless the problem actually states this value. */
  neededFor?: string[];
  /** Guidance for the model when it fills in the form. */
  hint?: string;
}

export interface OutputDef {
  key: string;
  label: string;
  kind: Kind;
  /** The prediction prompt shown before anything is revealed. */
  question: string;
}

export interface Step {
  title: string;
  text: string;
  tex?: string[];
  /** Moment on the timeline this step talks about. */
  t: number;
  /** Overlays the renderer should draw while this step is open. */
  show: string[];
}

export interface Check {
  label: string;
  detail: string;
  ok: boolean;
}

export interface Solution {
  duration: number;
  /** null means "this never happens", e.g. a block that doesn't slide. */
  outputs: Record<string, number | null>;
  steps: Step[];
  checks: Check[];
  notes: string[];
  /** Present on scenes that move in discrete steps rather than continuously. */
  frames?: unknown[];
  at(t: number): Record<string, number>;
}

export interface SceneInput {
  values: Record<string, number>;
  list: number[];
  variant: string;
}

export interface SceneModule<S extends Solution = Solution> {
  type: string;
  title: string;
  /** Told to the model so it can tell whether a problem fits. */
  fits: string;
  params: ParamDef[];
  outputs: OutputDef[];
  usesList?: { min: number; max: number; label: string };
  variants?: string[];
  /** Fill in anything derivable from what was given, before fallbacks apply. */
  derive?(given: Record<string, number>): Record<string, number>;
  /** A plain-language reason these numbers can't be modelled, or null. */
  problem?(input: SceneInput): string | null;
  solve(input: SceneInput): S;
}

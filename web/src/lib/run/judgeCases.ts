/**
 * Browser-safe compatibility helpers for the runner-case generator.
 * Hidden inputs, comparators, and expectations live only under server/judge and
 * are evaluated by the trusted production judge. Guest Practice intentionally
 * receives only the public sample suite.
 */
import type { RunnerCase, RunnerJsonValue } from '@linear-anim/runtime/core/types';
export type HiddenCaseTransform = 'duplicates' | 'reversed' | 'sample' | 'scale';

export interface HiddenSampleInput {
  id: string;
  value: unknown;
}

export interface ResolvedHiddenCase {
  id: string;
  /** Sample input id this case was built from. */
  from: string;
  transform: HiddenCaseTransform;
  input: unknown;
  runnerCase: RunnerCase;
  scale: 'small' | 'large';
}

/** A published example whose expectation the run pane stops repeating; see the docblock. */
export function isWithheldSampleTransform(transform: HiddenCaseTransform): boolean {
  return transform === 'sample';
}

function isPlainRecord(value: unknown): value is Record<string, RunnerJsonValue> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

/** Rewrite every array in a JSON value, deepest first. */
function mapArrays(
  value: RunnerJsonValue,
  fn: (items: RunnerJsonValue[]) => RunnerJsonValue[],
): RunnerJsonValue {
  if (Array.isArray(value)) return fn(value.map((entry) => mapArrays(entry, fn)));
  if (isPlainRecord(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, mapArrays(entry, fn)]),
    );
  }
  return value;
}

/** Longest array anywhere in the input — what a scale factor is measured against. */
export function longestArrayLength(value: RunnerJsonValue): number {
  if (Array.isArray(value)) {
    return value.reduce<number>(
      (longest, entry) => Math.max(longest, longestArrayLength(entry)),
      value.length,
    );
  }
  if (isPlainRecord(value)) {
    return Object.values(value).reduce<number>(
      (longest, entry) => Math.max(longest, longestArrayLength(entry)),
      0,
    );
  }
  return 0;
}

/**
 * Rebuild a held-out input from its sample and recipe. Deterministic and pure —
 * the generator ran the oracle on exactly this value.
 */
export function hiddenTransformedInput(
  sample: RunnerJsonValue,
  transform: HiddenCaseTransform,
  repeats: number,
): RunnerJsonValue {
  if (transform === 'sample') return sample;
  if (transform === 'reversed') return mapArrays(sample, (items) => [...items].reverse());
  if (transform === 'duplicates') {
    return mapArrays(sample, (items) =>
      items.length === 0 ? items : [...items, ...items.slice(0, Math.max(1, items.length - 1))],
    );
  }
  return mapArrays(sample, (items) =>
    items.length === 0
      ? items
      : Array.from({ length: items.length * repeats }, (_, index) => items[index % items.length]!),
  );
}

/** The browser never resolves server-only cases. */
export function resolveHiddenCases(
  _problemId: string,
  _samples: readonly HiddenSampleInput[],
): ResolvedHiddenCase[] {
  return [];
}

/** Public samples remain visible and locally runnable in guest Practice. */
export function withheldSampleIds(_problemId: string): ReadonlySet<string> {
  return EMPTY_WITHHELD;
}

const EMPTY_WITHHELD: ReadonlySet<string> = new Set<string>();

/** Total number of JSON array elements in an input, at any depth. */
function elementCount(value: unknown): number {
  if (Array.isArray(value)) {
    return value.reduce<number>((total, entry) => total + Math.max(1, elementCount(entry)), 0);
  }
  if (value !== null && typeof value === 'object') {
    return Object.values(value).reduce<number>((total, entry) => total + elementCount(entry), 0);
  }
  return 0;
}

/**
 * What the learner may be told about a held-out case: a size class, never a value.
 * Size is the one property that teaches something (a brute force fails the large
 * ones) without handing over an answer.
 */
export function hiddenCaseHint(hidden: ResolvedHiddenCase): string {
  // A withheld sample must claim neither a secret input (it is on screen) nor a
  // secret expectation (the problem panel still publishes the example's outcome).
  if (isWithheldSampleTransform(hidden.transform)) return 'Expected output not repeated here';
  if (hidden.scale !== 'large') return 'Held-out edge case';
  const count = elementCount(hidden.input);
  return count > 0
    ? `Held-out large input · ${count.toLocaleString('en-US')} elements`
    : 'Held-out large input';
}

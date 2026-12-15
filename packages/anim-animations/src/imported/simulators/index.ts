/// <reference types="vite/client" />
export type { ProblemSimulator, ProblemModule } from './types';
export { loadSimulator, invalidateSimulator } from './runtime';

import type { ProblemSimulator } from './types';

/** Filled only after `loadSimulator`; do not eager-import the problem glob. */
export const simulatorsById: Record<string, ProblemSimulator> = {};
export const simulatorsByTitle: Record<string, ProblemSimulator> = {};

export function resolveSimulator(
  manifestId: string,
  title: string,
  category: string,
): ProblemSimulator | undefined {
  const SIMULATED = new Set(['dynamic-programming', 'graph', 'backtracking', 'binary-search']);
  if (!SIMULATED.has(category)) return undefined;
  return simulatorsById[manifestId] ?? simulatorsByTitle[title];
}

/// <reference types="vite/client" />
export type { ProblemSimulator, ProblemModule } from './types';
export {
  invalidatePrepSimulator,
  loadPrepSimulator,
  loadPrepSimulatorById,
} from './runtime';

import type { ProblemSimulator } from './types';

/** Filled only after `loadPrepSimulator`; the eager glob lives in tests only. */
export const prepSimulatorsById: Record<string, ProblemSimulator> = {};

export function resolvePrepSimulator(manifestId: string): ProblemSimulator | undefined {
  return prepSimulatorsById[manifestId];
}

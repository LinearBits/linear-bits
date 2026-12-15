import { declareAbsent, rangeEmpty, type BisectLevel, type BisectState } from './search';

export type BisectGuidedAction = { key: string; label: string; action: string };

export function guidedActionForBisect(
  level: BisectLevel,
  state: BisectState,
): BisectGuidedAction | null {
  if (rangeEmpty(state)) {
    return declareAbsent(level, state).ok
      ? { key: 'x', label: 'x', action: 'Declare "not here" (range is empty)' }
      : null;
  }
  if (state.probedMid === null) {
    return { key: 'm', label: 'm', action: 'Flip middle card' };
  }
  const value = level.values[state.probedMid]!;
  if (value < level.target) {
    return { key: 'l', label: 'l', action: `Discard left half (${value} < ${level.target})` };
  }
  if (value > level.target) {
    return { key: 'h', label: 'h', action: `Discard right half (${value} > ${level.target})` };
  }
  return level.mode === 'lowerBound'
    ? { key: 'h', label: 'h', action: 'Keep searching left for 1st match' }
    : null;
}

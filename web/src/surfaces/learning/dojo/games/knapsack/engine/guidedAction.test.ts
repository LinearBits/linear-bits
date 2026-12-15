import { describe, expect, it } from 'vitest';
import { guidedActionForSack } from './guidedAction';
import { LEVELS, applyMove, createState, type SackMove } from './sack';

const moveForKey: Record<string, SackMove> = {
  ArrowLeft: { kind: 'sweepLeft' },
  ArrowRight: { kind: 'sweepRight' },
  t: { kind: 'write' },
  s: { kind: 'skip' },
};

describe('Knapsack next action', () => {
  it.each(LEVELS)('only suggests accepted keys throughout $id', (level) => {
    let state = createState(level);
    let steps = 0;

    while (!state.done && steps < 500) {
      const action = guidedActionForSack(level, state);
      expect(action, `${level.id} step ${steps}`).not.toBeNull();
      const move = moveForKey[action!.key];
      expect(move, `${level.id} step ${steps} key ${action!.key}`).toBeDefined();
      const result = applyMove(level, state, move!);
      expect(result.ok, `${level.id} step ${steps} key ${action!.key}`).toBe(true);
      if (!result.ok) break;
      state = result.state;
      steps += 1;
    }

    expect(state.done, `${level.id} did not complete within ${steps} guided moves`).toBe(true);
    expect(guidedActionForSack(level, state)).toBeNull();
  });

  it('changes from a sweep key to the write or skip key at the first cell', () => {
    for (const level of [
      LEVELS.find((item) => item.mode === 'once')!,
      LEVELS.find((item) => item.mode === 'count')!,
    ]) {
      const initial = guidedActionForSack(level, createState(level));
      expect(initial?.key).toBe(level.mode === 'once' ? 'ArrowLeft' : 'ArrowRight');
      const started = applyMove(level, createState(level), moveForKey[initial!.key]!);
      expect(started.ok).toBe(true);
      if (!started.ok || started.state.done) continue;
      expect(['t', 's']).toContain(guidedActionForSack(level, started.state)?.key);
    }
  });
});

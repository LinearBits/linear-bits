import { describe, expect, it } from 'vitest';
import { masteredRollup } from './rollup';
import type { ItemStat } from './ports';

const statFor =
  (masteredIds: string[]) =>
  (id: string): ItemStat | undefined =>
    masteredIds.includes(id) ? { attempts: 3, correct: 3, mastered: true } : undefined;

describe('masteredRollup', () => {
  it('counts mastered items and points at the first unmastered id', () => {
    const rollup = masteredRollup(['a', 'b', 'c'], statFor(['a']));
    expect(rollup).toEqual({ mastered: 1, total: 3, nextUnmasteredId: 'b' });
  });

  it('returns a null next id when everything is mastered', () => {
    const rollup = masteredRollup(['a', 'b'], statFor(['a', 'b']));
    expect(rollup.mastered).toBe(2);
    expect(rollup.nextUnmasteredId).toBeNull();
  });

  it('handles an empty item list', () => {
    expect(masteredRollup([], statFor([]))).toEqual({
      mastered: 0,
      total: 0,
      nextUnmasteredId: null,
    });
  });

  it('treats items without stats as unmastered', () => {
    const rollup = masteredRollup(['a', 'b'], () => undefined);
    expect(rollup.mastered).toBe(0);
    expect(rollup.nextUnmasteredId).toBe('a');
  });

  it('buckets by difficulty only when a lookup is supplied', () => {
    const difficultyFor = (id: string) => (id === 'a' ? 'Easy' : id === 'b' ? 'Hard' : undefined);
    const withBuckets = masteredRollup(['a', 'b', 'c'], statFor(['a']), difficultyFor);
    expect(withBuckets.byDifficulty).toEqual({
      Easy: { mastered: 1, total: 1 },
      Hard: { mastered: 0, total: 1 },
    });
    expect(masteredRollup(['a'], statFor([])).byDifficulty).toBeUndefined();
  });
});

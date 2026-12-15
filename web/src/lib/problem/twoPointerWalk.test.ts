import { describe, expect, it } from 'vitest';
import {
  WALK_CELLS,
  WALK_FRAMES,
  WALK_TARGET,
  WALK_TOO_BIG_FRAME,
  WALK_VERDICT_COPY,
} from './twoPointerWalk';

describe('twoPointerWalk', () => {
  it('is computed by running the algorithm, so every caption is true for its frame', () => {
    for (const frame of WALK_FRAMES) {
      const sum = WALK_CELLS[frame.l]! + WALK_CELLS[frame.r]!;
      expect(frame.sum).toBe(sum);
      expect(frame.verdict).toBe(sum === WALK_TARGET ? 'hit' : sum < WALK_TARGET ? 'lt' : 'gt');
      expect(WALK_VERDICT_COPY[frame.verdict]).toMatch(/sum [<>=] target/);
    }
    expect(WALK_FRAMES.at(-1)?.verdict).toBe('hit');
  });

  it('matches the room painting jars [2, 7, 11, 15] and target 9, and the question has a real frame', () => {
    expect(WALK_CELLS).toEqual([2, 7, 11, 15]);
    expect(WALK_TARGET).toBe(9);
    const verdicts = new Set(WALK_FRAMES.map((frame) => frame.verdict));
    expect(verdicts.has('gt')).toBe(true);
    expect(verdicts.has('hit')).toBe(true);
    expect(WALK_TOO_BIG_FRAME.verdict).toBe('gt');
    // the frame AFTER the overshoot is the answer made physical: R stepped left onto 7
    const next = WALK_FRAMES[WALK_FRAMES.indexOf(WALK_TOO_BIG_FRAME) + 1];
    expect(next?.r).toBe(WALK_TOO_BIG_FRAME.r - 1);
    expect(next?.l).toBe(WALK_TOO_BIG_FRAME.l);
    expect(next?.verdict).toBe('hit');
  });

  it('keeps the cells sorted — the invariant the room encodes', () => {
    expect([...WALK_CELLS].sort((a, b) => a - b)).toEqual([...WALK_CELLS]);
  });
});

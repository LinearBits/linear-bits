import { describe, expect, it } from 'vitest';
import { recordGridBfs } from './gridRecord';

describe('recordGridBfs', () => {
  it('snapshots visited and dist per frame instead of mutating historical frames in place', () => {
    const frames = recordGridBfs(
      [
        [0, 0],
        [0, 0],
      ],
      [0, 0],
      {
        initCaption: 'start',
        passable: () => true,
        onFinish: (emit) => emit('DONE', 'done', 'finished', { done: true }),
      },
    );

    expect(frames[0]?.state.visited).toEqual([
      [true, false],
      [false, false],
    ]);
    expect(frames[0]?.state.dist).toEqual([
      [0, -1],
      [-1, -1],
    ]);
    const final = frames[frames.length - 1];
    expect(final?.state.visited).toEqual([
      [true, true],
      [true, true],
    ]);
    expect(final?.state.dist).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });

  it('returns an empty frame sequence for empty grids or out-of-bounds start coordinates', () => {
    expect(recordGridBfs([], [0, 0], { initCaption: 'x', passable: () => true })).toEqual([]);
    expect(recordGridBfs([[0]], [2, 0], { initCaption: 'x', passable: () => true })).toEqual([]);
  });
});

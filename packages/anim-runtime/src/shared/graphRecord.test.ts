import { describe, expect, it } from 'vitest';
import { recordGraphBfs } from './graphRecord';

describe('recordGraphBfs', () => {
  it('preserves live visited, dist, and queue state on onDequeue and onFinish emits', () => {
    const frames = recordGraphBfs(
      [[1], [2], []],
      [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 20, y: 0 },
      ],
      0,
      {
        initCaption: 'bfs',
        onFinish: (emit, { dist }) =>
          emit('DONE', 'done', 'finished', { done: true, result: dist[2] }),
      },
    );

    expect(frames[0]?.state.visited).toEqual([true, false, false]);
    const final = frames[frames.length - 1]!;
    expect(final.state.done).toBe(true);
    expect(final.state.result).toBe(2);
    expect(final.state.visited).toEqual([true, true, true]);
    expect(final.state.dist).toEqual([0, 1, 2]);
    expect(final.state.queue).toEqual([]);
  });

  it('guards empty adjacency lists and out-of-bounds start nodes', () => {
    expect(recordGraphBfs([], [], 0, { initCaption: 'empty' })).toEqual([]);
    expect(recordGraphBfs([[0]], [{ x: 0, y: 0 }], 3, { initCaption: 'oob' })).toEqual([]);
  });
});

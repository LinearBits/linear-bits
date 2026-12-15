import { describe, expect, it } from 'vitest';
import { recordGraphBfs } from './graphRecord';
import { recordGridBfs } from './gridRecord';

describe('breadth-first recorder adapters', () => {
  const adj = [[1, 2], [0, 3], [3], [1, 2]];
  const pos = adj.map((_, x) => ({ x, y: 0 }));

  it('only enqueues the first route to a graph node and preserves each skip snapshot', () => {
    const frames = recordGraphBfs(adj, pos, 0, { initCaption: 'start' });
    const enqueued = frames.filter(({ move }) => move.type === 'ENQUEUE');
    expect(enqueued.map(({ state }) => state.edge)).toEqual([
      [0, 1],
      [0, 2],
      [1, 3],
    ]);
    expect(enqueued[0]?.state.queue).toEqual([1]);
    expect(enqueued[0]?.state.dist).toEqual([0, 1, -1, -1]);
    const skipped = frames.filter(({ move }) => move.type === 'SKIP');
    expect(skipped.map(({ state }) => state.edge)).toEqual([
      [1, 0],
      [2, 3],
      [3, 1],
      [3, 2],
    ]);
    expect(skipped[0]?.state.queue).toEqual([2]);
  });

  it('exposes the actual frontier and calls finish after an early stop', () => {
    const seen: number[] = [];
    const frames = recordGraphBfs(adj, pos, 0, {
      initCaption: 'start',
      onDequeue(u, _emit, { queue }) {
        seen.push(u);
        if (u === 1) queue.shift();
        return u === 3;
      },
      onFinish: (emit) => emit('DONE', 'done', 'finished', { done: true }),
    });
    expect(seen).toEqual([0, 1, 3]);
    expect(frames.filter(({ move }) => move.type === 'DEQUEUE')[1]?.state.queue).toEqual([2]);
    expect(frames.slice(-2).map(({ move }) => move.type)).toEqual(['DEQUEUE', 'DONE']);
  });

  it('keeps grid direction order, retries blocked cells and skips visited cells before testing passability', () => {
    const checked: number[][] = [];
    const frames = recordGridBfs(
      [
        [1, 1, 1],
        [1, 0, 1],
        [1, 1, 1],
      ],
      [0, 0],
      {
        initCaption: 'start',
        passable(r, c, value) {
          checked.push([r, c]);
          return value === 1;
        },
      },
    );
    const visits = frames.filter(({ move }) => move.type === 'VISIT');
    expect(visits.map(({ state }) => state.cur)).toEqual([
      [0, 0],
      [0, 1],
      [1, 0],
      [0, 2],
      [2, 0],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
    expect(checked.filter(([r, c]) => r === 1 && c === 1)).toHaveLength(4);
    expect(checked).toHaveLength(11);
    expect(visits[1]?.state.dist[2]).toEqual([-1, -1, -1]);
    expect(visits[visits.length - 1]?.state.dist).toEqual([
      [0, 1, 2],
      [1, -1, 3],
      [2, 3, 4],
    ]);
  });

  it('keeps the grid frontier live and stops before exploring the current cell', () => {
    const frames = recordGridBfs(
      [
        [1, 1],
        [1, 1],
      ],
      [0, 0],
      {
        initCaption: 'start',
        passable: () => true,
        onCell(r, c, _emit, { queue }) {
          if (r === 0 && c === 1) queue.shift();
          return r === 1;
        },
        onFinish: (emit) => emit('DONE', 'done', 'finished', { done: true }),
      },
    );
    expect(
      frames.filter(({ move }) => move.type === 'VISIT').map(({ state }) => state.cur),
    ).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
    ]);
    expect(frames[frames.length - 1]?.state.done).toBe(true);
  });
});

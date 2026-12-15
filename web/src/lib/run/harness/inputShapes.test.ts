import { describe, expect, it } from 'vitest';
import { runnerOneIndexedGraph } from './inputShapes';

describe('runnerOneIndexedGraph', () => {
  it('is decided by the problem, not by the learner source', () => {
    expect(runnerOneIndexedGraph('imp-0-01-bfs-shortest-reach', 'bfs')).toBe(true);
    expect(runnerOneIndexedGraph('imp-0-01-bfs-shortest-reach', 'BFS')).toBe(true);
    expect(runnerOneIndexedGraph('imp-0-01-bfs-shortest-reach', 'helper')).toBe(false);
    expect(runnerOneIndexedGraph('imp-7-is-graph-bipartite', 'bfs')).toBe(false);
    expect(runnerOneIndexedGraph(undefined, 'bfs')).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import {
  SORT_EDGES,
  SORT_NODES,
  buildKahnTimeline,
  getSortEdges,
  isValidTopologicalOrder,
  type SortNodeId,
  type TopologicalSortEdge,
} from './topologicalSortData';

describe('topological sort teaching model', () => {
  it('builds the exact alphabetical Kahn queue transitions', () => {
    const timeline = buildKahnTimeline(SORT_NODES, SORT_EDGES, 'alphabetical');
    expect(timeline.map((step) => step.queueAfter)).toEqual([
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'D', 'E'],
      ['D', 'E'],
      ['E', 'F'],
      ['F', 'G'],
      ['G'],
      ['H'],
      [],
    ]);
    expect(timeline[timeline.length - 1]?.output).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']);
    expect(timeline[timeline.length - 1]?.status).toBe('complete');
  });

  it('shows that a different tie-break produces another valid order', () => {
    const alphabetical = buildKahnTimeline(SORT_NODES, SORT_EDGES, 'alphabetical');
    const reverse = buildKahnTimeline(SORT_NODES, SORT_EDGES, 'reverse');
    const reverseOutput = reverse[reverse.length - 1]?.output ?? [];
    expect(reverseOutput).toEqual(['B', 'E', 'A', 'D', 'G', 'C', 'F', 'H']);
    expect(reverseOutput).not.toEqual(alphabetical[alphabetical.length - 1]?.output);
    expect(isValidTopologicalOrder(SORT_NODES, SORT_EDGES, reverseOutput)).toBe(true);
  });

  it('distinguishes blocked nodes from the actual cycle witness', () => {
    const timeline = buildKahnTimeline(SORT_NODES, getSortEdges(true), 'alphabetical');
    const last = timeline[timeline.length - 1];
    expect(timeline.map((step) => step.selected)).toEqual([null, 'B', 'E']);
    expect(last?.status).toBe('cycle');
    expect(last?.output).toEqual(['B', 'E']);
    expect(last?.blockedIds).toEqual(['A', 'C', 'D', 'F', 'G', 'H']);
    expect(last?.cyclePath).toEqual(['A', 'C', 'F', 'H', 'A']);
  });

  it('unlocks C after A while D still has one prerequisite', () => {
    const afterA = buildKahnTimeline(SORT_NODES, SORT_EDGES, 'alphabetical')[1];
    expect(afterA?.updates).toEqual([
      { edgeId: 'A-C', nodeId: 'C', before: 1, after: 0, unlocked: true },
      { edgeId: 'A-D', nodeId: 'D', before: 2, after: 1, unlocked: false },
    ]);
    expect(afterA?.indegree.D).toBe(1);
  });

  it('rejects invalid orders and malformed graph endpoints', () => {
    expect(
      isValidTopologicalOrder(SORT_NODES, SORT_EDGES, ['H', 'G', 'F', 'E', 'D', 'C', 'B', 'A']),
    ).toBe(false);
    const invalid = [
      ...SORT_EDGES,
      { id: 'bad', source: 'A', target: 'Z' as SortNodeId },
    ] satisfies readonly TopologicalSortEdge[];
    expect(() => buildKahnTimeline(SORT_NODES, invalid)).toThrow('Unknown endpoint');
  });
});

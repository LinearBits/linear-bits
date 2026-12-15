import { describe, expect, it } from 'vitest';
import { DP_MEMORY_PROBLEM_IDS } from '@/lib/memory/memorizeDpData';
import {
  DP_MIND_MAP_BRANCHES,
  DP_MIND_MAP_FRONTIER_COUNT,
  DP_MIND_MAP_LEARN_COUNT,
  DP_MIND_MAP_SOURCES,
  learnProblemsForBranch,
} from './dpMindMapData';

describe('DP mind map model', () => {
  it('places every Learn DP memory problem on exactly one route', () => {
    const mappedIds = DP_MIND_MAP_BRANCHES.flatMap((branch) =>
      learnProblemsForBranch(branch).map(({ id }) => id),
    );

    expect(mappedIds).toHaveLength(DP_MEMORY_PROBLEM_IDS.length);
    expect(new Set(mappedIds)).toEqual(new Set(DP_MEMORY_PROBLEM_IDS));
    expect(DP_MIND_MAP_LEARN_COUNT).toBe(16);
  });

  it('adds a broad, chunked frontier without duplicate labels', () => {
    const frontier = DP_MIND_MAP_BRANCHES.flatMap(({ frontier }) => frontier);

    expect(DP_MIND_MAP_BRANCHES).toHaveLength(7);
    expect(new Set(DP_MIND_MAP_BRANCHES.map(({ verb }) => verb)).size).toBe(7);
    expect(new Set(frontier).size).toBe(frontier.length);
    expect(DP_MIND_MAP_FRONTIER_COUNT).toBe(23);
    expect(frontier).toEqual(
      expect.arrayContaining([
        'DAG longest path',
        'Tree independent set',
        'Bitmask matching',
        'Digit DP',
        'Probability DP',
        'Matrix chain / Slimes',
      ]),
    );
  });

  it('does not expose third-party research links', () => {
    expect(DP_MIND_MAP_SOURCES).toEqual([]);
  });
});

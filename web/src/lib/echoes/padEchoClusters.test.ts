import { describe, expect, it } from 'vitest';
import { mergeEchoGroups, padClustersToEchoGroups } from './padEchoClusters';
import type { EchoGroup } from './types';

describe('padClustersToEchoGroups', () => {
  it('keys groups as cluster:<id> and dedupes problem ids', () => {
    const groups = padClustersToEchoGroups([
      {
        clusterId: 3,
        key: 'cluster:3',
        label: 'Cluster 3',
        size: 2,
        hits: [
          { problemId: 'two-sum', blockId: 'b1', cosine: 0.9, clusterId: 3 },
          { problemId: 'two-sum', blockId: 'b1b', cosine: 0.85, clusterId: 3 },
          { problemId: 'three-sum', blockId: 'b2', cosine: 0.8, clusterId: 3 },
        ],
      },
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]?.key).toBe('cluster:3');
    expect(groups[0]?.members.map((m) => m.problemId)).toEqual(['two-sum', 'three-sum']);
  });
});

describe('mergeEchoGroups', () => {
  it('keeps static groups and appends unique ML clusters', () => {
    const staticGroups: EchoGroup[] = [
      {
        key: 'concept:swap',
        concept: 'swap',
        kind: 'statement',
        label: 'Swap',
        members: [],
        size: 0,
      },
    ];
    const ml: EchoGroup[] = [
      {
        key: 'cluster:9',
        kind: 'statement',
        label: 'Cluster 9',
        members: [],
        size: 0,
      },
    ];
    expect(mergeEchoGroups(staticGroups, ml).map((g) => g.key)).toEqual([
      'concept:swap',
      'cluster:9',
    ]);
  });

  it('skips malformed network rows instead of dropping the whole batch', () => {
    const groups = padClustersToEchoGroups([
      { clusterId: 1, key: 'cluster:1', label: 'Bad', hits: null, size: 1 },
      {
        clusterId: 2,
        key: '',
        label: '',
        hits: [{ problemId: 7 }, null, { problemId: ' p2 ' }],
        size: 0,
      },
    ] as never);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ key: 'cluster:2', label: 'Cluster 2', size: 1 });
    expect(groups[0]!.members.map((m) => m.problemId)).toEqual(['p2']);
    expect(padClustersToEchoGroups(undefined as never)).toEqual([]);
  });
});

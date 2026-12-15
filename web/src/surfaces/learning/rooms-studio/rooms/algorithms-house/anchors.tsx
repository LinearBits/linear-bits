import { lazy, type ComponentType } from 'react';
import type { AnchorProps } from '@linearbits/rooms-3d/shared/types';

type Anchor = ComponentType<AnchorProps>;

export const ALGORITHM_ANCHORS: Readonly<Record<string, Anchor>> = {
  'two-pointers': lazy(() =>
    import('./front-hall/TwoPointersAnchor').then((module) => ({
      default: module.TwoPointersCrossover,
    })),
  ),
  'sliding-window': lazy(() =>
    import('./living-room/SlidingWindowAnchor').then((module) => ({
      default: module.SlidingWindowCrossover,
    })),
  ),
  'prefix-sum': lazy(() =>
    import('./kitchen-counter/PrefixSumAnchor').then((module) => ({
      default: module.PrefixSumCrossover,
    })),
  ),
  'hash-map': lazy(() =>
    import('./post-room/HashMapAnchor').then((module) => ({ default: module.HashMapCrossover })),
  ),
  'sort-then-solve': lazy(() =>
    import('./sort-then-solve/sortThenSolve').then((module) => ({
      default: module.SortThenSolveCrossover,
    })),
  ),
  'binary-search': lazy(() =>
    import('./binary-search/binarySearch').then((module) => ({
      default: module.BinarySearchCrossover,
    })),
  ),
  'monotonic-stack': lazy(() =>
    import('./monotonic-stack/monotonicStack').then((module) => ({
      default: module.MonotonicStackCrossover,
    })),
  ),
  'merge-intervals': lazy(() =>
    import('./merge-intervals/mergeIntervals').then((module) => ({
      default: module.MergeIntervalsCrossover,
    })),
  ),
  'top-k': lazy(() => import('./top-k/topK').then((module) => ({ default: module.TopKCrossover }))),
  'fast-slow-pointers': lazy(() =>
    import('./fast-slow-pointers/fastSlowPointers').then((module) => ({
      default: module.FastSlowCrossover,
    })),
  ),
  'reverse-linked-list': lazy(() =>
    import('./reverse-linked-list/reverseLinkedList').then((module) => ({
      default: module.ReverseLinkedListCrossover,
    })),
  ),
  trie: lazy(() => import('./trie/trie').then((module) => ({ default: module.TreesCrossover }))),
  'bit-manipulation': lazy(() =>
    import('./bit-manipulation/bitManipulation').then((module) => ({
      default: module.NeoBitTricksAnchor,
    })),
  ),
  'breadth-first-search': lazy(() =>
    import('./breadth-first-search/breadthFirstSearch').then((module) => ({
      default: module.GodzillaBfsAnchor,
    })),
  ),
  'depth-first-search': lazy(() =>
    import('./depth-first-search/depthFirstSearch').then((module) => ({
      default: module.IndianaDfsAnchor,
    })),
  ),
  'graph-coloring': lazy(() =>
    import('./graph-coloring/graphColoring').then((module) => ({
      default: module.BobRossGraphColoringAnchor,
    })),
  ),
  'topological-sort': lazy(() =>
    import('./topological-sort/topologicalSort').then((module) => ({
      default: module.TopologicalDominoAnchor,
    })),
  ),
  'union-find': lazy(() =>
    import('./union-find/unionFind').then((module) => ({
      default: module.VinDieselUnionFindAnchor,
    })),
  ),
  'minimum-spanning-tree': lazy(() =>
    import('./minimum-spanning-tree/minimumSpanningTree').then((module) => ({
      default: module.SpiderManMstAnchor,
    })),
  ),
  dijkstra: lazy(() =>
    import('./dijkstra/dijkstra').then((module) => ({ default: module.MarioDijkstraAnchor })),
  ),
  'greedy-choice': lazy(() =>
    import('./greedy-choice/greedyChoice').then((module) => ({
      default: module.MrKrabsGreedyAnchor,
    })),
  ),
  backtracking: lazy(() =>
    import('./backtracking/backtracking').then((module) => ({
      default: module.AliceBacktrackingAnchor,
    })),
  ),
  'dynamic-programming': lazy(() =>
    import('./dynamic-programming/dynamicProgramming').then((module) => ({
      default: module.TonyStarkDynamicProgrammingAnchor,
    })),
  ),
  'divide-and-conquer': lazy(() =>
    import('./divide-and-conquer/divideAndConquer').then((module) => ({
      default: module.VaderDivideConquerAnchor,
    })),
  ),
};

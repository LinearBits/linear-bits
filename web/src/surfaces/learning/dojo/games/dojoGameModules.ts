import type { ComponentType } from 'react';
import { makeArcadeInstance } from '@/surfaces/learning/dojo/problem-arcade/makeArcadeInstance';
import type { ProblemArcadeSpec } from '@/surfaces/learning/dojo/problem-arcade/levels/arcadeSpec';
import type { ProblemArcadeInstanceProps } from '@/surfaces/learning/dojo/problem-arcade/problemArcadeInstance';
import type { DojoGameInstanceProps } from '@/surfaces/learning/dojo/ui/dojoLevelSet';

/**
 * What a Dojo game contributes as code: the page the catalog opens, and — for
 * every game a training family plays as — the level builder that turns one
 * problem's seed into that game's ladder.
 *
 * This is the ONLY place a game's modules are named. `DOJO_GAME_PAGES` and the
 * per-problem instance map are both derived from it, and everything else about
 * a game (title, tone, level ids, engine kind) lives in the content-layer
 * registry, so adding a game means one entry here and one there.
 */
export interface DojoGameModule {
  page: () => Promise<{ default: ComponentType }>;
  /** Absent for a catalog-only game (Vim), which no problem plays as. */
  instance?: () => Promise<{ default: ComponentType<ProblemArcadeInstanceProps> }>;
}

/**
 * Page and levels stay behind the same dynamic imports they always were, so a
 * problem's game still pulls its own chunk and nothing else.
 */
function defineGame<L extends { id: string; par: number }>(
  loadPage: () => Promise<ComponentType<DojoGameInstanceProps<L>>>,
  loadLevels: () => Promise<(spec: ProblemArcadeSpec) => L[]>,
): DojoGameModule {
  return {
    page: () => loadPage().then((Page) => ({ default: Page })),
    instance: () =>
      Promise.all([loadPage(), loadLevels()]).then(([Page, build]) => ({
        default: makeArcadeInstance(Page, build),
      })),
  };
}

export const DOJO_GAME_MODULES: Readonly<Record<string, DojoGameModule>> = {
  vim: {
    page: () => import('./vim/VimDojoPage').then((m) => ({ default: m.VimDojoPage })),
  },
  backtrack: defineGame(
    () => import('./backtrack/BacktrackDojoPage').then((m) => m.BacktrackDojoPage),
    () => import('../problem-arcade/levels/queensLevels').then((m) => m.buildQueensArcadeLevels),
  ),
  toposort: defineGame(
    () => import('./toposort/TopoSortDojoPage').then((m) => m.TopoSortDojoPage),
    () => import('../problem-arcade/levels/topoLevels').then((m) => m.buildTopoArcadeLevels),
  ),
  'binary-search': defineGame(
    () => import('./binary-search/BinarySearchDojoPage').then((m) => m.BinarySearchDojoPage),
    () => import('../problem-arcade/levels/bisectLevels').then((m) => m.buildBisectArcadeLevels),
  ),
  'two-pointers': defineGame(
    () => import('./two-pointers/TwoPointersDojoPage').then((m) => m.TwoPointersDojoPage),
    () => import('../problem-arcade/levels/pincerLevels').then((m) => m.buildPincerArcadeLevels),
  ),
  'sliding-window': defineGame(
    () => import('./sliding-window/SlidingWindowDojoPage').then((m) => m.SlidingWindowDojoPage),
    () => import('../problem-arcade/levels/windowLevels').then((m) => m.buildWindowArcadeLevels),
  ),
  'bfs-flood': defineGame(
    () => import('./bfs-flood/BfsFloodDojoPage').then((m) => m.BfsFloodDojoPage),
    () => import('../problem-arcade/levels/floodLevels').then((m) => m.buildFloodArcadeLevels),
  ),
  heap: defineGame(
    () => import('./heap/HeapDojoPage').then((m) => m.HeapDojoPage),
    () => import('../problem-arcade/levels/heapLevels').then((m) => m.buildHeapArcadeLevels),
  ),
  'dp-coins': defineGame(
    () => import('./dp-coins/DpCoinsDojoPage').then((m) => m.DpCoinsDojoPage),
    () => import('../problem-arcade/levels/forgeLevels').then((m) => m.buildForgeArcadeLevels),
  ),
  'union-find': defineGame(
    () => import('./union-find/UnionFindDojoPage').then((m) => m.UnionFindDojoPage),
    () => import('../problem-arcade/levels/bridgeLevels').then((m) => m.buildBridgeArcadeLevels),
  ),
  'mono-stack': defineGame(
    () => import('./mono-stack/MonoStackDojoPage').then((m) => m.MonoStackDojoPage),
    () => import('../problem-arcade/levels/skylineLevels').then((m) => m.buildSkylineArcadeLevels),
  ),
  'greedy-intervals': defineGame(
    () =>
      import('./greedy-intervals/GreedyIntervalsDojoPage').then((m) => m.GreedyIntervalsDojoPage),
    () =>
      import('../problem-arcade/levels/scheduleLevels').then((m) => m.buildScheduleArcadeLevels),
  ),
  dijkstra: defineGame(
    () => import('./dijkstra/DijkstraDojoPage').then((m) => m.DijkstraDojoPage),
    () => import('../problem-arcade/levels/signalLevels').then((m) => m.buildSignalArcadeLevels),
  ),
  'tree-walk': defineGame(
    () => import('./tree-walk/TreeWalkDojoPage').then((m) => m.TreeWalkDojoPage),
    () => import('../problem-arcade/levels/canopyLevels').then((m) => m.buildCanopyArcadeLevels),
  ),
  'merge-sort': defineGame(
    () => import('./merge-sort/MergeSortDojoPage').then((m) => m.MergeSortDojoPage),
    () => import('../problem-arcade/levels/mergeLevels').then((m) => m.buildMergeArcadeLevels),
  ),
  brackets: defineGame(
    () => import('./brackets/BracketsDojoPage').then((m) => m.BracketsDojoPage),
    () => import('../problem-arcade/levels/bracketLevels').then((m) => m.buildBracketArcadeLevels),
  ),
  'linked-list': defineGame(
    () => import('./linked-list/LinkedListDojoPage').then((m) => m.LinkedListDojoPage),
    () => import('../problem-arcade/levels/chainLevels').then((m) => m.buildChainArcadeLevels),
  ),
  'hash-map': defineGame(
    () => import('./hash-map/HashMapDojoPage').then((m) => m.HashMapDojoPage),
    () => import('../problem-arcade/levels/bucketLevels').then((m) => m.buildBucketArcadeLevels),
  ),
  trie: defineGame(
    () => import('./trie/TrieDojoPage').then((m) => m.TrieDojoPage),
    () => import('../problem-arcade/levels/groveLevels').then((m) => m.buildGroveArcadeLevels),
  ),
  'string-scan': defineGame(
    () => import('./string-scan/StringScanDojoPage').then((m) => m.StringScanDojoPage),
    () => import('../problem-arcade/levels/pressLevels').then((m) => m.buildPressArcadeLevels),
  ),
  'prefix-sum': defineGame(
    () => import('./prefix-sum/PrefixSumDojoPage').then((m) => m.PrefixSumDojoPage),
    () => import('../problem-arcade/levels/ledgerLevels').then((m) => m.buildLedgerArcadeLevels),
  ),
  voting: defineGame(
    () => import('./voting/VotingDojoPage').then((m) => m.VotingDojoPage),
    () => import('../problem-arcade/levels/ballotLevels').then((m) => m.buildBallotArcadeLevels),
  ),
  'matrix-walk': defineGame(
    () => import('./matrix-walk/MatrixWalkDojoPage').then((m) => m.MatrixWalkDojoPage),
    () => import('../problem-arcade/levels/patrolLevels').then((m) => m.buildPatrolArcadeLevels),
  ),
  bitwise: defineGame(
    () => import('./bitwise/BitwiseDojoPage').then((m) => m.BitwiseDojoPage),
    () => import('../problem-arcade/levels/bitsLevels').then((m) => m.buildBitsArcadeLevels),
  ),
  'digit-math': defineGame(
    () => import('./digit-math/DigitMathDojoPage').then((m) => m.DigitMathDojoPage),
    () => import('../problem-arcade/levels/digitsLevels').then((m) => m.buildDigitsArcadeLevels),
  ),
  'design-desk': defineGame(
    () => import('./design-desk/DesignDeskDojoPage').then((m) => m.DesignDeskDojoPage),
    () => import('../problem-arcade/levels/deskLevels').then((m) => m.buildDeskArcadeLevels),
  ),
  'design-lab': defineGame(
    () => import('./design-lab/DesignLabDojoPage').then((m) => m.DesignLabDojoPage),
    () =>
      import('../problem-arcade/levels/designLabLevels').then((m) => m.buildDesignLabArcadeLevels),
  ),
  'grid-dp': defineGame(
    () => import('./grid-dp/GridDpDojoPage').then((m) => m.GridDpDojoPage),
    () => import('../problem-arcade/levels/weaveLevels').then((m) => m.buildWeaveArcadeLevels),
  ),
  'interval-dp': defineGame(
    () => import('./interval-dp/IntervalDpDojoPage').then((m) => m.IntervalDpDojoPage),
    () => import('../problem-arcade/levels/spanLevels').then((m) => m.buildSpanArcadeLevels),
  ),
  bitmask: defineGame(
    () => import('./bitmask/BitmaskDojoPage').then((m) => m.BitmaskDojoPage),
    () => import('../problem-arcade/levels/maskLevels').then((m) => m.buildMaskArcadeLevels),
  ),
  'segment-tree': {
    page: () =>
      import('./segment-tree/SegmentTreeDojoPage').then((m) => ({
        default: m.SegmentTreeDojoPage,
      })),
  },
  bridges: defineGame(
    () => import('./bridges/BridgesDojoPage').then((m) => m.BridgesDojoPage),
    () =>
      import('../problem-arcade/levels/faultlineLevels').then((m) => m.buildFaultlineArcadeLevels),
  ),
  'state-machine': defineGame(
    () => import('./state-machine/StateMachineDojoPage').then((m) => m.StateMachineDojoPage),
    () =>
      import('../problem-arcade/levels/turnstileLevels').then((m) => m.buildTurnstileArcadeLevels),
  ),
  'search-answer': defineGame(
    () => import('./search-answer/SearchAnswerDojoPage').then((m) => m.SearchAnswerDojoPage),
    () =>
      import('../problem-arcade/levels/thresholdLevels').then((m) => m.buildThresholdArcadeLevels),
  ),
  quickselect: defineGame(
    () => import('./quickselect/QuickselectDojoPage').then((m) => m.QuickselectDojoPage),
    () => import('../problem-arcade/levels/pivotLevels').then((m) => m.buildPivotArcadeLevels),
  ),
  'sweep-line': defineGame(
    () => import('./sweep-line/SweepLineDojoPage').then((m) => m.SweepLineDojoPage),
    () => import('../problem-arcade/levels/horizonLevels').then((m) => m.buildHorizonArcadeLevels),
  ),
  deque: defineGame(
    () => import('./deque/DequeDojoPage').then((m) => m.DequeDojoPage),
    () => import('../problem-arcade/levels/glideLevels').then((m) => m.buildGlideArcadeLevels),
  ),
  'meet-middle': defineGame(
    () => import('./meet-middle/MeetMiddleDojoPage').then((m) => m.MeetMiddleDojoPage),
    () => import('../problem-arcade/levels/halvesLevels').then((m) => m.buildHalvesArcadeLevels),
  ),
  'postorder-fold': defineGame(
    () => import('./postorder-fold/PostorderFoldDojoPage').then((m) => m.PostorderFoldDojoPage),
    () => import('../problem-arcade/levels/foldLevels').then((m) => m.buildFoldArcadeLevels),
  ),
  'level-order': defineGame(
    () => import('./level-order/LevelOrderDojoPage').then((m) => m.LevelOrderDojoPage),
    () => import('../problem-arcade/levels/tiersLevels').then((m) => m.buildLevelOrderArcadeLevels),
  ),
  'memo-dfs': defineGame(
    () => import('./memo-dfs/MemoDfsDojoPage').then((m) => m.MemoDfsDojoPage),
    () => import('../problem-arcade/levels/vaultLevels').then((m) => m.buildMemoDfsArcadeLevels),
  ),
  'frequency-count': defineGame(
    () => import('./frequency-count/FrequencyCountDojoPage').then((m) => m.FrequencyCountDojoPage),
    () =>
      import('../problem-arcade/levels/tallyLevels').then((m) => m.buildFrequencyCountArcadeLevels),
  ),
  'boundary-search': defineGame(
    () => import('./boundary-search/BoundarySearchDojoPage').then((m) => m.BoundarySearchDojoPage),
    () =>
      import('../problem-arcade/levels/vergeLevels').then((m) => m.buildBoundarySearchArcadeLevels),
  ),
  lca: defineGame(
    () => import('./lca/LcaDojoPage').then((m) => m.LcaDojoPage),
    () => import('../problem-arcade/levels/forkLevels').then((m) => m.buildLcaArcadeLevels),
  ),
  'product-enum': defineGame(
    () => import('./product-enum/ProductEnumDojoPage').then((m) => m.ProductEnumDojoPage),
    () =>
      import('../problem-arcade/levels/odometerLevels').then((m) => m.buildProductEnumArcadeLevels),
  ),
  'list-splice': defineGame(
    () => import('./list-splice/ListSpliceDojoPage').then((m) => m.ListSpliceDojoPage),
    () =>
      import('../problem-arcade/levels/spliceLevels').then((m) => m.buildListSpliceArcadeLevels),
  ),
  reversal: defineGame(
    () => import('./reversal/ReversalDojoPage').then((m) => m.ReversalDojoPage),
    () => import('../problem-arcade/levels/flipLevels').then((m) => m.buildFlipArcadeLevels),
  ),
  'interval-merge': defineGame(
    () => import('./interval-merge/IntervalMergeDojoPage').then((m) => m.IntervalMergeDojoPage),
    () =>
      import('../problem-arcade/levels/fuseLevels').then((m) => m.buildIntervalMergeArcadeLevels),
  ),
  'two-heaps': defineGame(
    () => import('./two-heaps/TwoHeapsDojoPage').then((m) => m.TwoHeapsDojoPage),
    () => import('../problem-arcade/levels/seesawLevels').then((m) => m.buildTwoHeapsArcadeLevels),
  ),
  'cut-dp': defineGame(
    () => import('./cut-dp/CutDpDojoPage').then((m) => m.CutDpDojoPage),
    () => import('../problem-arcade/levels/seamLevels').then((m) => m.buildCutDpArcadeLevels),
  ),
  postfix: defineGame(
    () => import('./postfix/PostfixDojoPage').then((m) => m.PostfixDojoPage),
    () => import('../problem-arcade/levels/postfixLevels').then((m) => m.buildPostfixArcadeLevels),
  ),
  staircase: defineGame(
    () => import('./staircase/StaircaseDojoPage').then((m) => m.StaircaseDojoPage),
    () => import('../problem-arcade/levels/stairLevels').then((m) => m.buildStaircaseArcadeLevels),
  ),
  'shorter-wall': defineGame(
    () => import('./shorter-wall/ShorterWallDojoPage').then((m) => m.ShorterWallDojoPage),
    () => import('../problem-arcade/levels/wallsLevels').then((m) => m.buildWallsArcadeLevels),
  ),
  'word-search': defineGame(
    () => import('./word-search/WordSearchDojoPage').then((m) => m.WordSearchDojoPage),
    () => import('../problem-arcade/levels/trailLevels').then((m) => m.buildTrailArcadeLevels),
  ),
  'path-dfs': defineGame(
    () => import('./path-dfs/PathDfsDojoPage').then((m) => m.PathDfsDojoPage),
    () => import('../problem-arcade/levels/delveLevels').then((m) => m.buildPathDfsArcadeLevels),
  ),
  'take-skip': defineGame(
    () => import('./take-skip/TakeSkipDojoPage').then((m) => m.TakeSkipDojoPage),
    () => import('../problem-arcade/levels/chooseLevels').then((m) => m.buildTakeSkipArcadeLevels),
  ),
  'tree-build': defineGame(
    () => import('./tree-build/TreeBuildDojoPage').then((m) => m.TreeBuildDojoPage),
    () => import('../problem-arcade/levels/plantLevels').then((m) => m.buildTreeBuildArcadeLevels),
  ),
  histogram: defineGame(
    () => import('./histogram/HistogramDojoPage').then((m) => m.HistogramDojoPage),
    () => import('../problem-arcade/levels/valleyLevels').then((m) => m.buildHistogramArcadeLevels),
  ),
  'elementary-sorts': defineGame(
    () =>
      import('./elementary-sorts/ElementarySortsDojoPage').then((m) => m.ElementarySortsDojoPage),
    () =>
      import('../problem-arcade/levels/rippleLevels').then(
        (m) => m.buildElementarySortsArcadeLevels,
      ),
  ),
  knapsack: defineGame(
    () => import('./knapsack/KnapsackDojoPage').then((m) => m.KnapsackDojoPage),
    () => import('../problem-arcade/levels/sackLevels').then((m) => m.buildKnapsackArcadeLevels),
  ),
  'prefix-suffix': defineGame(
    () => import('./prefix-suffix/PrefixSuffixDojoPage').then((m) => m.PrefixSuffixDojoPage),
    () =>
      import('../problem-arcade/levels/sidesLevels').then((m) => m.buildPrefixSuffixArcadeLevels),
  ),
  'task-frames': defineGame(
    () => import('./task-frames/TaskFramesDojoPage').then((m) => m.TaskFramesDojoPage),
    () =>
      import('../problem-arcade/levels/framesLevels').then((m) => m.buildTaskFramesArcadeLevels),
  ),
  'running-scan': defineGame(
    () => import('./running-scan/RunningScanDojoPage').then((m) => m.RunningScanDojoPage),
    () => import('../problem-arcade/levels/carryLevels').then((m) => m.buildCarryArcadeLevels),
  ),
  'next-permutation': defineGame(
    () =>
      import('./next-permutation/NextPermutationDojoPage').then((m) => m.NextPermutationDojoPage),
    () =>
      import('../problem-arcade/levels/permuteLevels').then(
        (m) => m.buildNextPermutationArcadeLevels,
      ),
  ),
  'read-write': defineGame(
    () => import('./read-write/ReadWriteDojoPage').then((m) => m.ReadWriteDojoPage),
    () => import('../problem-arcade/levels/compactLevels').then((m) => m.buildCompactArcadeLevels),
  ),
  'pulse-wave': {
    page: () =>
      import('./pulse-wave/PulseWaveDojoPage').then((m) => ({ default: m.PulseWaveDojoPage })),
  },
  'orbit-chase': {
    page: () =>
      import('./orbit-chase/OrbitChaseDojoPage').then((m) => ({ default: m.OrbitChaseDojoPage })),
  },
  'fenwick-loom': {
    page: () =>
      import('./fenwick-loom/FenwickLoomDojoPage').then((m) => ({
        default: m.FenwickLoomDojoPage,
      })),
  },
  'hash-needle': {
    page: () =>
      import('./hash-needle/HashNeedleDojoPage').then((m) => ({ default: m.HashNeedleDojoPage })),
  },
  'star-scout': {
    page: () =>
      import('./star-scout/StarScoutDojoPage').then((m) => ({ default: m.StarScoutDojoPage })),
  },
};

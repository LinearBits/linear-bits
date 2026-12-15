import { describe, expect, it } from 'vitest';
import { PROBLEM_ARCADE_ENGINES } from '@/content/dojo/problem-arcade/_generated/problemArcadeIndex';
import {
  PROBLEM_ARCADE_LEVEL_IDS,
  type ProblemArcadeEngineKind,
} from '@/content/dojo/problem-arcade/problemArcadeEngines';
import { authoringProblemDojoSeed } from '@/content/dojo/problem/problemDojoAuthoring.testSupport';
import { simulateCanonical as simulatePincer } from '@/surfaces/learning/dojo/games/two-pointers/engine/pincer';
import { simulateOptimal as simulateBisect } from '@/surfaces/learning/dojo/games/binary-search/engine/search';
import {
  bruteForceBest,
  canonicalActions,
  runCanonical,
} from '@/surfaces/learning/dojo/games/sliding-window/engine/window';
import {
  parseGrid,
  simulateOptimal as simulateFlood,
} from '@/surfaces/learning/dojo/games/bfs-flood/engine/flood';
import { referenceRun } from '@/surfaces/learning/dojo/games/dijkstra/engine/signal';
import {
  applyUnion,
  createLevelDsu,
  isConnected,
  rootOf,
  type UfLevel,
} from '@/surfaces/learning/dojo/games/union-find/engine/dsu';
import {
  createPlayState,
  isComplete as topoComplete,
  lockNode,
  readyIndices,
} from '@/surfaces/learning/dojo/games/toposort/engine/graph';
import { simulateCanonical as simulateForge } from '@/surfaces/learning/dojo/games/dp-coins/engine/forge';
import {
  exhaustiveOptimum,
  simulateEarliestEnd,
} from '@/surfaces/learning/dojo/games/greedy-intervals/engine/schedule';
import { computePar } from '@/surfaces/learning/dojo/games/mono-stack/engine/skyline';
import {
  isComplete as groveComplete,
  simulateCanonical as simulateGrove,
  wordsIn,
} from '@/surfaces/learning/dojo/games/trie/engine/grove';
import {
  hashOf,
  isComplete as bucketsComplete,
  simulateCanonical as simulateBuckets,
} from '@/surfaces/learning/dojo/games/hash-map/engine/buckets';
import {
  chainOrder,
  isComplete as chainComplete,
  simulateCanonical as simulateChain,
} from '@/surfaces/learning/dojo/games/linked-list/engine/chain';
import {
  isComplete as bracketComplete,
  simulateCanonical as simulateBrackets,
} from '@/surfaces/learning/dojo/games/brackets/engine/brackets';
import {
  isComplete as mergeComplete,
  mergedValues,
  sharedValues as mergeShared,
  simulateCanonical as simulateMerge,
} from '@/surfaces/learning/dojo/games/merge-sort/engine/merge';
import {
  isComplete as canopyComplete,
  simulateCanonical as simulateCanopy,
  traversalSequence,
} from '@/surfaces/learning/dojo/games/tree-walk/engine/canopy';
import {
  isComplete as bitsComplete,
  simulateCanonical as simulateBits,
} from '@/surfaces/learning/dojo/games/bitwise/engine/bits';
import {
  isComplete as ballotComplete,
  simulateCanonical as simulateBallot,
} from '@/surfaces/learning/dojo/games/voting/engine/ballot';
import {
  isComplete as deskComplete,
  simulateCanonical as simulateDesk,
} from '@/surfaces/learning/dojo/games/design-desk/engine/desk';
import {
  isComplete as digitsComplete,
  simulateCanonical as simulateDigits,
} from '@/surfaces/learning/dojo/games/digit-math/engine/digits';
import {
  isComplete as ledgerComplete,
  simulateCanonical as simulateLedger,
} from '@/surfaces/learning/dojo/games/prefix-sum/engine/ledger';
import {
  isComplete as patrolComplete,
  simulateCanonical as simulatePatrol,
} from '@/surfaces/learning/dojo/games/matrix-walk/engine/patrol';
import {
  isComplete as pressComplete,
  simulateCanonical as simulatePress,
} from '@/surfaces/learning/dojo/games/string-scan/engine/press';
import { buildPincerArcadeLevels } from './levels/pincerLevels';
import { buildBisectArcadeLevels } from './levels/bisectLevels';
import { buildWindowArcadeLevels } from './levels/windowLevels';
import { buildFloodArcadeLevels } from './levels/floodLevels';
import { buildSignalArcadeLevels } from './levels/signalLevels';
import { buildTopoArcadeLevels } from './levels/topoLevels';
import { buildBridgeArcadeLevels } from './levels/bridgeLevels';
import { HEAP_TREE_CAPACITY } from '@/surfaces/learning/dojo/games/heap/engine/heap';
import { buildHeapArcadeLevels, canonicalHeapActions } from './levels/heapLevels';
import { buildForgeArcadeLevels } from './levels/forgeLevels';
import { buildScheduleArcadeLevels } from './levels/scheduleLevels';
import { buildQueensArcadeLevels, canonicalQueensActions } from './levels/queensLevels';
import { buildSkylineArcadeLevels } from './levels/skylineLevels';
import { buildCanopyArcadeLevels } from './levels/canopyLevels';
import {
  bruteForceProducts as sidesExpected,
  isComplete as sidesComplete,
  simulateCanonical as simulateSides,
} from '@/surfaces/learning/dojo/games/prefix-suffix/engine/sides';
import { buildPrefixSuffixArcadeLevels } from './levels/sidesLevels';
import {
  simulateCanonical as simulateFrames,
  isComplete as framesComplete,
  minimumIntervals as framesReference,
  countBars as framesBars,
} from '@/surfaces/learning/dojo/games/task-frames/engine/frames';
import { buildTaskFramesArcadeLevels } from './levels/framesLevels';
import {
  simulateCanonical as simulateCarry,
  isComplete as carryComplete,
  answerOf as carryAnswer,
  referenceAnswer as carryReference,
} from '@/surfaces/learning/dojo/games/running-scan/engine/carry';
import { buildCarryArcadeLevels } from './levels/carryLevels';
import {
  bruteForceNext as permuteReference,
  isComplete as permuteComplete,
  simulateCanonical as simulatePermute,
} from '@/surfaces/learning/dojo/games/next-permutation/engine/permute';
import { buildNextPermutationArcadeLevels } from './levels/permuteLevels';
import {
  answerOf as compactAnswer,
  expectedRow as compactExpected,
  isComplete as compactComplete,
  keeperCount as compactKeepers,
  simulateCanonical as simulateCompact,
} from '@/surfaces/learning/dojo/games/read-write/engine/compact';
import { buildCompactArcadeLevels } from './levels/compactLevels';
import { buildMergeArcadeLevels } from './levels/mergeLevels';
import { buildBracketArcadeLevels } from './levels/bracketLevels';
import { buildChainArcadeLevels } from './levels/chainLevels';
import { buildBucketArcadeLevels } from './levels/bucketLevels';
import { buildGroveArcadeLevels } from './levels/groveLevels';
import { buildBitsArcadeLevels } from './levels/bitsLevels';
import { buildBallotArcadeLevels } from './levels/ballotLevels';
import { buildDeskArcadeLevels } from './levels/deskLevels';
import {
  buildDesignLabArcadeLevels,
  paintJumpTrace,
  type DesignLabLevel,
} from './levels/designLabLevels';
import { fileSystemTrace } from './levels/fileSystemTrace';
import { detectSquaresTrace, parkingTrace, ticTacToeTrace } from './levels/designLabSimpleTraces';
import { dictionaryTrace } from './levels/dictionaryTrace';
import { sparseDotTrace } from './levels/sparseDotTrace';
import { exclusiveTimeTrace } from './levels/exclusiveTimeTrace';
import { busiestServersTrace } from './levels/busiestServersTrace';
import {
  guessWordTrace,
  loadBalancerTrace,
  logAnalyzerTrace,
  loggerRateTrace,
  randomSetTrace,
} from './levels/designLabStreamTraces';
import {
  calendarTrace,
  meetingRoomsTrace,
  phoneDirectoryTrace,
  randomPickIndexCallsTrace,
  randomPickIndexTrace,
} from './levels/designLabServiceTraces';
import {
  rangeModuleTrace,
  read4Trace,
  rleIteratorTrace,
  stockPriceTrace,
  tinyUrlTrace,
  versionSnapshotTrace,
} from './levels/designLabStorageTraces';
import { buildDigitsArcadeLevels } from './levels/digitsLevels';
import { buildLedgerArcadeLevels } from './levels/ledgerLevels';
import { buildPatrolArcadeLevels } from './levels/patrolLevels';
import { buildPressArcadeLevels } from './levels/pressLevels';
import {
  interiorCount as weaveInteriorCount,
  isComplete as weaveComplete,
  simulateCanonical as simulateWeave,
} from '@/surfaces/learning/dojo/games/grid-dp/engine/weave';
import { buildWeaveArcadeLevels } from './levels/weaveLevels';
import {
  answer as spanAnswer,
  isComplete as spanComplete,
  simulateCanonical as simulateSpan,
} from '@/surfaces/learning/dojo/games/interval-dp/engine/span';
import { buildSpanArcadeLevels } from './levels/spanLevels';
import {
  isComplete as maskComplete,
  popcount as maskPopcount,
  simulateCanonical as simulateMask,
} from '@/surfaces/learning/dojo/games/bitmask/engine/mask';
import { buildMaskArcadeLevels } from './levels/maskLevels';
import {
  isComplete as faultlineComplete,
  simulateCanonical as simulateFaultline,
} from '@/surfaces/learning/dojo/games/bridges/engine/faultline';
import { buildFaultlineArcadeLevels } from './levels/faultlineLevels';
import {
  isComplete as turnstileComplete,
  simulateCanonical as simulateTurnstile,
  stationIsWellFormed,
  totalIn as turnstileTotal,
} from '@/surfaces/learning/dojo/games/state-machine/engine/turnstile';
import { buildTurnstileArcadeLevels } from './levels/turnstileLevels';
import {
  answerOf,
  isComplete as thresholdComplete,
  simulateCanonical as simulateThreshold,
} from '@/surfaces/learning/dojo/games/search-answer/engine/threshold';
import { buildThresholdArcadeLevels } from './levels/thresholdLevels';
import {
  isComplete as pivotComplete,
  simulateCanonical as simulatePivot,
} from '@/surfaces/learning/dojo/games/quickselect/engine/pivot';
import { buildPivotArcadeLevels } from './levels/pivotLevels';
import {
  buildEvents as buildHorizonEvents,
  isComplete as horizonComplete,
  peakOf as horizonPeak,
  simulateCanonical as simulateHorizon,
} from '@/surfaces/learning/dojo/games/sweep-line/engine/horizon';
import { buildHorizonArcadeLevels } from './levels/horizonLevels';
import {
  isComplete as glideComplete,
  simulateCanonical as simulateGlide,
  windowMaxima as glideMaxima,
} from '@/surfaces/learning/dojo/games/deque/engine/glide';
import { buildGlideArcadeLevels } from './levels/glideLevels';
import {
  isComplete as halvesComplete,
  leftHalf as halvesLeft,
  rightHalf as halvesRight,
  rightTable as halvesTable,
  simulateCanonical as simulateHalves,
} from '@/surfaces/learning/dojo/games/meet-middle/engine/halves';
import { buildHalvesArcadeLevels } from './levels/halvesLevels';
import { problemArcadeSpecFromSeed, type ProblemArcadeSpec } from './levels/arcadeSpec';
import {
  simulateCanonical as simulateKnapsack,
  isComplete as sackComplete,
  solveReference as sackReference,
  bestValueBruteForce as sackBest,
  waysBruteForce as sackWays,
  packedItems as sackPacked,
  requiredDirection as sackDirection,
} from '@/surfaces/learning/dojo/games/knapsack/engine/sack';
import { buildKnapsackArcadeLevels } from './levels/sackLevels';
import {
  simulateCanonical as simulateElementarySorts,
  isComplete as rippleComplete,
  inversionCount as rippleInversions,
} from '@/surfaces/learning/dojo/games/elementary-sorts/engine/ripple';
import { buildElementarySortsArcadeLevels } from './levels/rippleLevels';
import {
  simulateCanonical as simulateHistogram,
  isComplete as valleyComplete,
  bestAreaOf as valleyBestArea,
  chunkCount as valleyChunkCount,
} from '@/surfaces/learning/dojo/games/histogram/engine/valley';
import { buildHistogramArcadeLevels } from './levels/valleyLevels';
import {
  simulateCanonical as simulatePlant,
  isComplete as plantComplete,
  referenceTree as plantReference,
  inorderValues as plantInorder,
  isHeightBalanced as plantBalanced,
} from '@/surfaces/learning/dojo/games/tree-build/engine/plant';
import { buildTreeBuildArcadeLevels } from './levels/plantLevels';
import {
  simulateCanonical as simulateTakeSkip,
  isComplete as chooseComplete,
  expectedAnswers as chooseAnswers,
} from '@/surfaces/learning/dojo/games/take-skip/engine/choose';
import { buildTakeSkipArcadeLevels } from './levels/chooseLevels';
import {
  simulateCanonical as simulatePathDfs,
  isComplete as delveComplete,
  allSimplePaths as delveSimplePaths,
  allLeafPaths as delveLeafPaths,
  pathNodes as delvePathNodes,
} from '@/surfaces/learning/dojo/games/path-dfs/engine/delve';
import { buildPathDfsArcadeLevels } from './levels/delveLevels';
import {
  simulateCanonical as simulateTrail,
  isComplete as trailComplete,
  isTraceable as trailTraceable,
  traceableWords as trailWords,
} from '@/surfaces/learning/dojo/games/word-search/engine/trail';
import { buildTrailArcadeLevels } from './levels/trailLevels';
import {
  simulateCanonical as simulateWalls,
  isComplete as wallsComplete,
  mostWater as wallsMostWater,
  trappedWater as wallsTrapped,
} from '@/surfaces/learning/dojo/games/shorter-wall/engine/walls';
import { buildWallsArcadeLevels } from './levels/wallsLevels';
import {
  simulateCanonical as simulateStaircase,
  isComplete as stairComplete,
  isStaircaseSorted as stairSorted,
  bruteAnswer as stairAnswer,
} from '@/surfaces/learning/dojo/games/staircase/engine/stair';
import { buildStaircaseArcadeLevels } from './levels/stairLevels';
import {
  simulateCanonical as simulatePostfix,
  isComplete as postfixComplete,
  referenceResult as postfixReference,
  canonicalPar as postfixPar,
} from '@/surfaces/learning/dojo/games/postfix/engine/postfix';
import { buildPostfixArcadeLevels } from './levels/postfixLevels';
import {
  simulateCanonical as simulateCutDp,
  isComplete as seamComplete,
  solveFinal as seamSolveFinal,
  finalCell as seamFinalCell,
  segmentMeasure as seamMeasure,
  traceCuts as seamTrace,
} from '@/surfaces/learning/dojo/games/cut-dp/engine/seam';
import { buildCutDpArcadeLevels } from './levels/seamLevels';
import {
  simulateCanonical as simulateTwoHeaps,
  isComplete as seesawComplete,
  expectedAnswers as seesawExpected,
  rankReadsCovered as seesawReadsCovered,
  heapsHold as seesawHeapsHold,
  orderingHolds as seesawOrdered,
} from '@/surfaces/learning/dojo/games/two-heaps/engine/seesaw';
import { buildTwoHeapsArcadeLevels } from './levels/seesawLevels';
import {
  coverageTotal as fuseCoverageTotal,
  isComplete as fuseComplete,
  isStartSorted as fuseStartSorted,
  overlaps as fuseOverlaps,
  referenceTray as fuseReferenceTray,
  simulateCanonical as simulateIntervalMerge,
} from '@/surfaces/learning/dojo/games/interval-merge/engine/fuse';
import { buildIntervalMergeArcadeLevels } from './levels/fuseLevels';
import {
  simulateCanonical as simulateFlip,
  isComplete as flipComplete,
  expectedRow as flipExpected,
  segmentsFor as flipSegments,
  effectiveRotation as flipRotation,
} from '@/surfaces/learning/dojo/games/reversal/engine/flip';
import { buildFlipArcadeLevels } from './levels/flipLevels';
import {
  simulateCanonical as simulateListSplice,
  isComplete as spliceComplete,
  walkOrder as spliceWalk,
  josephusSurvivor as spliceSurvivor,
  lruReference as spliceLruReference,
} from '@/surfaces/learning/dojo/games/list-splice/engine/splice';
import { buildListSpliceArcadeLevels } from './levels/spliceLevels';
import {
  allReadings as odometerReadings,
  isComplete as odometerComplete,
  readingCount as odometerCount,
  simulateCanonical as simulateProductEnum,
} from '@/surfaces/learning/dojo/games/product-enum/engine/odometer';
import { buildProductEnumArcadeLevels } from './levels/odometerLevels';
import {
  simulateCanonical as simulateLca,
  isComplete as forkComplete,
  lcaOf as forkLcaOf,
  depthOf as forkDepthOf,
  distanceOf as forkDistanceOf,
} from '@/surfaces/learning/dojo/games/lca/engine/fork';
import { buildLcaArcadeLevels } from './levels/forkLevels';
import {
  simulateCanonical as simulateBoundarySearch,
  isComplete as vergeComplete,
  boundaryIndex as vergeBoundary,
  lampsMonotone as vergeMonotone,
  LAW_INFO as VERGE_LAWS,
} from '@/surfaces/learning/dojo/games/boundary-search/engine/verge';
import { buildBoundarySearchArcadeLevels } from './levels/vergeLevels';
import {
  expectedOutcome as tallyOutcome,
  isComplete as tallyComplete,
  rackKeys as tallyRack,
  simulateCanonical as simulateTally,
} from '@/surfaces/learning/dojo/games/frequency-count/engine/tally';
import { buildFrequencyCountArcadeLevels } from './levels/tallyLevels';
import {
  simulateCanonical as simulateMemoDfs,
  isComplete as vaultComplete,
  vaultAudit,
} from '@/surfaces/learning/dojo/games/memo-dfs/engine/vault';
import { buildMemoDfsArcadeLevels } from './levels/vaultLevels';
import {
  simulateCanonical as simulateLevelOrder,
  isComplete as tiersComplete,
  expectedRows as tiersExpectedRows,
  levelsOf as tiersLevelsOf,
} from '@/surfaces/learning/dojo/games/level-order/engine/tiers';
import { buildLevelOrderArcadeLevels } from './levels/tiersLevels';
import {
  simulateCanonical as simulateFold,
  isComplete as foldComplete,
  expectedReturns as foldExpected,
  trueDiameter as foldDiameter,
} from '@/surfaces/learning/dojo/games/postorder-fold/engine/fold';
import { buildFoldArcadeLevels } from './levels/foldLevels';

interface ArcadeLevelLike {
  id: string;
  title: string;
  objective: string;
  lesson: string;
  par: number;
}

/** Build + verify one problem's ladder through the engine's own reference run. */
const ENGINES: Record<
  ProblemArcadeEngineKind,
  {
    build: (spec: ProblemArcadeSpec) => ArcadeLevelLike[];
    verify: (level: never) => void;
  }
> = {
  pincer: {
    build: buildPincerArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePincer>[0];
      expect(simulatePincer(typed).actions).toBe(typed.par);
      expect([...typed.values].sort((a, b) => a - b)).toEqual(typed.values);
    },
  },
  bisect: {
    build: buildBisectArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateBisect>[0];
      expect(simulateBisect(typed).actions).toBe(typed.par);
    },
  },
  window: {
    build: buildWindowArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof canonicalActions>[0];
      expect(canonicalActions(typed)).toBe(typed.par);
      if (typed.mode === 'max-distinct') expect(typed.fruits?.length).toBeGreaterThan(typed.target);
      else expect(bruteForceBest(typed)).not.toBeNull();
    },
  },
  flood: {
    build: buildFloodArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateFlood>[0];
      const parsed = parseGrid(typed.grid);
      expect(parsed.star).not.toBeNull();
      const run = simulateFlood(typed);
      expect(run.expansions).toBe(typed.par);
      expect(run.starDistance).toBeGreaterThan(0);
    },
  },
  signal: {
    build: buildSignalArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof referenceRun>[0];
      const run = referenceRun(typed);
      expect(run.order).toHaveLength(typed.par);
      expect(run.order[run.order.length - 1]).toBe(typed.target);
      // The objective names the target: a target sharing the source's name reads as a loop.
      const names = typed.nodes.map((node) => node.name);
      expect(new Set(names).size, typed.id).toBe(names.length);
    },
  },
  topo: {
    build: buildTopoArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof createPlayState>[0];
      let state = createPlayState(typed);
      let locked = 0;
      while (!topoComplete(state)) {
        const ready = readyIndices(state.level.nodes, state.level.edges, new Set(state.locked));
        expect(ready.length, typed.id).toBeGreaterThan(0);
        state = lockNode(state, ready[0]!);
        locked += 1;
      }
      expect(locked).toBe(typed.par);
    },
  },
  bridge: {
    build: buildBridgeArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as UfLevel;
      expect(typed.ops).toHaveLength(typed.par);
      for (const [a, b] of typed.preBridges) {
        expect(a).not.toBe(b);
        expect(Math.max(a, b)).toBeLessThan(typed.islands.length);
      }
      // Replay the log: every op must be answerable, and a union op must still
      // have two distinct components to merge when the player reaches it.
      let state = createLevelDsu(typed);
      for (const op of typed.ops) {
        expect(op.a, typed.id).not.toBe(op.b);
        expect(Math.max(op.a, op.b), typed.id).toBeLessThan(typed.islands.length);
        if (op.type === 'union') {
          expect(rootOf(state, op.a), `${typed.id} union`).not.toBe(rootOf(state, op.b));
          state = applyUnion(state, op.a, op.b);
        } else if (op.type === 'edge' && !isConnected(state, op.a, op.b)) {
          state = applyUnion(state, op.a, op.b);
        }
      }
    },
  },
  heap: {
    build: buildHeapArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof canonicalHeapActions>[0];
      expect(canonicalHeapActions(typed)).toBe(typed.par);
      // The tree board draws at most HEAP_TREE_CAPACITY nodes; a script that
      // grows past it would render truncated with the sifting chip invisible.
      let live = typed.seed.length;
      let peak = live;
      for (const op of typed.ops) {
        live += op.kind === 'insert' ? 1 : -1;
        peak = Math.max(peak, live);
      }
      expect(peak, typed.id).toBeLessThanOrEqual(HEAP_TREE_CAPACITY);
    },
  },
  forge: {
    build: buildForgeArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateForge>[0];
      expect(simulateForge(typed).actions).toBe(typed.par);
      expect(typed.par).toBe(typed.n);
    },
  },
  schedule: {
    build: buildScheduleArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof exhaustiveOptimum>[0];
      expect(exhaustiveOptimum(typed)).toBe(typed.par);
      expect(simulateEarliestEnd(typed)).toHaveLength(typed.par);
      for (const meeting of typed.meetings) {
        expect(meeting.start).toBeGreaterThanOrEqual(typed.dayStart);
        expect(meeting.end).toBeLessThanOrEqual(typed.dayEnd);
        expect(meeting.end).toBeGreaterThan(meeting.start);
      }
    },
  },
  queens: {
    build: buildQueensArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof canonicalQueensActions>[0];
      expect(canonicalQueensActions(typed)).toBe(typed.par);
      expect(typed.par).toBeGreaterThanOrEqual(typed.n);
    },
  },
  grove: {
    build: buildGroveArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateGrove>[0];
      const run = simulateGrove(typed);
      expect(run.actions).toBe(typed.par);
      expect(groveComplete(run.state)).toBe(true);
      const inserted = typed.ops.filter((op) => op.kind === 'insert').map((op) => op.word);
      expect(wordsIn(run.state)).toEqual([...new Set([...typed.seed, ...inserted])].sort());
    },
  },
  buckets: {
    build: buildBucketArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateBuckets>[0];
      const run = simulateBuckets(typed);
      expect(run.actions).toBe(typed.par);
      expect(bucketsComplete(run.state)).toBe(true);
      run.state.chains.forEach((chain, bucket) => {
        for (const key of chain) expect(hashOf(typed, key)).toBe(bucket);
      });
    },
  },
  chain: {
    build: buildChainArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateChain>[0];
      const run = simulateChain(typed);
      expect(run.actions).toBe(typed.par);
      expect(chainComplete(run.state)).toBe(true);
      if (typed.mode === 'reverse') {
        expect(chainOrder(typed, run.state).map((index) => typed.values[index])).toEqual(
          [...typed.values].reverse(),
        );
      }
    },
  },
  brackets: {
    build: buildBracketArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateBrackets>[0];
      const run = simulateBrackets(typed);
      expect(run.actions).toBe(typed.par);
      expect(bracketComplete(run.state)).toBe(true);
      expect(typed.tokens.length).toBeGreaterThan(3);
    },
  },
  merge: {
    build: buildMergeArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateMerge>[0];
      const run = simulateMerge(typed);
      expect(run.actions).toBe(typed.par);
      expect(mergeComplete(typed, run.state)).toBe(true);
      if (typed.mode === 'intersect') {
        // The walk stops when a run is empty, so it never reads more than every value.
        expect(typed.par).toBeLessThanOrEqual(typed.left.length + typed.right.length);
        expect(mergedValues(typed)).toEqual(mergeShared(typed));
        return;
      }
      expect(typed.par).toBe(typed.left.length + typed.right.length);
      expect(mergedValues(typed)).toEqual([...typed.left, ...typed.right].sort((a, b) => a - b));
    },
  },
  canopy: {
    build: buildCanopyArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateCanopy>[0];
      const run = simulateCanopy(typed);
      expect(run.actions).toBe(typed.par);
      expect(canopyComplete(typed, run.state)).toBe(true);
      expect(run.state.visited).toEqual(traversalSequence(typed.nodes, typed.order));
      expect(typed.nodes.length).toBeGreaterThanOrEqual(5);
    },
  },
  skyline: {
    build: buildSkylineArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as { heights: number[]; par: number };
      expect(computePar(typed.heights)).toBe(typed.par);
      expect(typed.heights.every((height) => height > 0)).toBe(true);
    },
  },
  bits: {
    build: buildBitsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateBits>[0];
      const run = simulateBits(typed);
      expect(run.actions).toBe(typed.par);
      expect(bitsComplete(run.state)).toBe(true);
    },
  },
  ballot: {
    build: buildBallotArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateBallot>[0];
      const run = simulateBallot(typed);
      expect(run.actions).toBe(typed.par);
      expect(ballotComplete(run.state)).toBe(true);
    },
  },
  desk: {
    build: buildDeskArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateDesk>[0];
      const run = simulateDesk(typed);
      expect(run.actions).toBe(typed.par);
      expect(deskComplete(run.state)).toBe(true);
    },
  },
  'design-lab': {
    build: buildDesignLabArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as DesignLabLevel;
      expect(typed.par).toBe(typed.steps.length);
      for (const step of typed.steps) {
        expect(step.choices.length).toBeGreaterThanOrEqual(2);
        expect(step.choices[step.correct]).toBeDefined();
        expect(step.state.length).toBeGreaterThan(0);
      }
    },
  },
  digits: {
    build: buildDigitsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateDigits>[0];
      const run = simulateDigits(typed);
      expect(run.actions).toBe(typed.par);
      expect(digitsComplete(run.state)).toBe(true);
    },
  },
  ledger: {
    build: buildLedgerArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateLedger>[0];
      const run = simulateLedger(typed);
      expect(run.actions).toBe(typed.par);
      expect(ledgerComplete(run.state)).toBe(true);
    },
  },
  patrol: {
    build: buildPatrolArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePatrol>[0];
      const run = simulatePatrol(typed);
      expect(run.actions).toBe(typed.par);
      expect(patrolComplete(run.state)).toBe(true);
    },
  },
  press: {
    build: buildPressArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePress>[0];
      const run = simulatePress(typed);
      expect(run.actions).toBe(typed.par);
      expect(pressComplete(run.state)).toBe(true);
    },
  },
  weave: {
    build: buildWeaveArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateWeave>[0];
      const run = simulateWeave(typed);
      expect(run.actions).toBe(typed.par);
      expect(weaveComplete(run.state)).toBe(true);
      // Par IS the interior square count — one key per square, none skipped —
      // and the canonical run has to leave every one of them woven.
      expect(run.actions).toBe(weaveInteriorCount(typed));
      expect(typed.top).toHaveLength(typed.cols);
      expect(typed.left).toHaveLength(typed.rows);
      for (let row = 1; row <= typed.rows; row += 1) {
        for (let col = 1; col <= typed.cols; col += 1) {
          expect(run.state.table[row]![col], `${typed.id} ${row},${col}`).not.toBeNull();
        }
      }
    },
  },
  span: {
    build: buildSpanArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateSpan>[0];
      const run = simulateSpan(typed);
      expect(run.actions).toBe(typed.par);
      expect(spanComplete(run.state)).toBe(true);
      // Interval DP fills exactly the cells above the diagonal, by span.
      expect(typed.par).toBe((typed.text.length * (typed.text.length - 1)) / 2);
      expect(spanAnswer(typed, run.state)).not.toBeNull();
      // A hall whose ends never agree would drill only half the recurrence.
      expect(
        [...typed.text].some((letter, l) =>
          [...typed.text].some((other, r) => r > l && other === letter),
        ),
      ).toBe(true);
    },
  },
  mask: {
    build: buildMaskArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateMask>[0];
      const run = simulateMask(typed);
      expect(run.actions).toBe(typed.par);
      expect(maskComplete(run.state)).toBe(true);
      expect(typed.items).toHaveLength(typed.n);
      for (const op of typed.ops) {
        // Nothing may name a dial the vault does not have, or an empty subset.
        const mask = op.kind === 'build' ? op.want : op.mask;
        expect(mask).toBeGreaterThan(0);
        expect(mask & ~((1 << typed.n) - 1)).toBe(0);
      }
      const last = typed.ops[typed.ops.length - 1];
      if (last?.kind === 'enumerate') {
        // (sub - 1) & mask stops on every submask of the mask, and on nothing else.
        expect(run.state.trail).toHaveLength(1 << maskPopcount(last.mask));
        for (const sub of run.state.trail) expect(sub & ~last.mask).toBe(0);
      }
    },
  },
  faultline: {
    build: buildFaultlineArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateFaultline>[0];
      const run = simulateFaultline(typed);
      expect(run.actions).toBe(typed.par);
      expect(faultlineComplete(run.state)).toBe(true);
      // Every tunnel is examined from both ends, every cavern entered exactly once.
      expect(typed.par).toBe(typed.nodes + 2 * typed.edges.length - 1);
      expect(run.state.disc.every((arrival) => arrival > 0)).toBe(true);
      expect(run.state.bridges.length).toBeGreaterThan(0);
    },
  },
  turnstile: {
    build: buildTurnstileArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateTurnstile>[0];
      const run = simulateTurnstile(typed);
      expect(run.actions).toBe(typed.par);
      expect(turnstileComplete(run.state)).toBe(true);
      // Every gate must name an outcome for every symbol — a gate that exists,
      // or null — or the board would ask a question the machine cannot answer.
      expect(stationIsWellFormed(typed), typed.id).toBe(true);
      // The total is typed as digits, and a generated station always settles on
      // a single one: nobody should have to key in a four-digit answer.
      const total = turnstileTotal(run.state);
      expect(total, typed.id).toBeGreaterThanOrEqual(1);
      expect(total, typed.id).toBeLessThanOrEqual(9);
    },
  },
  threshold: {
    build: buildThresholdArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateThreshold>[0];
      const run = simulateThreshold(typed);
      expect(run.actions).toBe(typed.par);
      expect(thresholdComplete(run.state)).toBe(true);
      // The dial must close on the level's true boundary, not on whichever end
      // of the range the halving happened to run out at.
      expect(run.state.answer).not.toBeNull();
      expect(run.state.answer).toBe(answerOf(typed));
      // Two actions per probe, and every window is a power of two wide, so par
      // is 2·log2(width) whichever way the verdicts fall.
      expect(run.actions).toBe(2 * run.state.history.length);
      expect(Math.log2(typed.hi - typed.lo + 1) % 1).toBe(0);
      // A capacity dial below the heaviest package could never ship it at all.
      if (typed.mode === 'capacity') {
        expect(typed.lo).toBeGreaterThanOrEqual(Math.max(...typed.values));
      }
    },
  },
  pivot: {
    build: buildPivotArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePivot>[0];
      const run = simulatePivot(typed);
      expect(run.actions).toBe(typed.par);
      expect(pivotComplete(run.state)).toBe(true);
      // The rank the level asks for really is parked in its own slot, and the
      // yard still holds exactly the wagons it started with.
      expect(run.state.values[typed.k - 1]).toBe(
        [...typed.values].sort((a, b) => a - b)[typed.k - 1],
      );
      expect(new Set(typed.values).size).toBe(typed.values.length);
    },
  },
  horizon: {
    build: buildHorizonArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateHorizon>[0];
      const run = simulateHorizon(typed);
      expect(run.actions).toBe(typed.par);
      expect(horizonComplete(run.state)).toBe(true);
      expect(run.state.best).toBe(horizonPeak(typed).overlap);
      const events = buildHorizonEvents(typed);
      expect(events).toHaveLength(typed.spans.length * 2);
      // Ends must sort before starts at a shared coordinate, or the count reads high.
      const rank = (kind: string): number => (kind === 'end' ? 0 : 1);
      events.forEach((event, index) => {
        const prev = events[index - 1];
        if (!prev) return;
        expect(prev.pos < event.pos || rank(prev.kind) <= rank(event.kind)).toBe(true);
      });
      for (const span of typed.spans) expect(span.end).toBeGreaterThan(span.start);
    },
  },
  glide: {
    build: buildGlideArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateGlide>[0];
      const run = simulateGlide(typed);
      expect(run.actions).toBe(typed.par);
      expect(glideComplete(run.state)).toBe(true);
      // The deque answers exactly what scanning every window would answer, and
      // the survivors it ends on are in-window and falling front to back.
      expect(run.state.answers).toEqual(glideMaxima(typed));
      expect(typed.width).toBeLessThan(typed.values.length);
      const tail = [...run.state.deque];
      expect(tail[0], typed.id).toBeGreaterThanOrEqual(typed.values.length - typed.width);
      for (let i = 1; i < tail.length; i += 1) {
        expect(typed.values[tail[i - 1]!]!, typed.id).toBeGreaterThan(typed.values[tail[i]!]!);
      }
    },
  },
  halves: {
    build: buildHalvesArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateHalves>[0];
      const run = simulateHalves(typed);
      expect(run.actions).toBe(typed.par);
      expect(halvesComplete(run.state)).toBe(true);
      // The valley really is split down the middle, and the table the join
      // searches really is the far half's own subset sums — a level that lies
      // about either strands the player mid-search.
      expect(halvesLeft(typed)).toHaveLength(halvesRight(typed).length);
      expect([...typed.rightSums].sort((a, b) => a - b)).toEqual(halvesTable(typed));
      if (typed.phases === 3) {
        expect(run.state.pairs.length, typed.id).toBeGreaterThan(0);
        for (const pair of run.state.pairs) expect(pair.left + pair.right).toBe(typed.target);
      }
    },
  },
  fold: {
    build: buildFoldArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateFold>[0];
      const run = simulateFold(typed);
      expect(run.actions).toBe(typed.par);
      expect(foldComplete(run.state)).toBe(true);
      const expected = foldExpected(typed);
      expect(run.state.returned[0]).toBe(expected[0]);
      run.state.returned.forEach((value, index) => {
        if (value !== null) expect(value, `${typed.id} node ${index}`).toBe(expected[index]);
      });
      if (typed.mode === 'diameter') expect(run.state.best).toBe(foldDiameter(typed));
      if (typed.mode === 'balanced' && typed.id !== 'arcade-1' && typed.id !== 'arcade-2')
        expect(expected[0]).toBe(-1);
      if (typed.arity === 'binary')
        for (const node of typed.nodes) expect(node.children).toHaveLength(2);
      if (typed.arity === 'nary')
        for (const node of typed.nodes) expect(node.children.length).toBeLessThanOrEqual(4);
    },
  },
  tiers: {
    build: buildLevelOrderArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateLevelOrder>[0];
      const run = simulateLevelOrder(typed);
      expect(run.actions).toBe(typed.par);
      expect(tiersComplete(run.state)).toBe(true);
      // The rows the drain closes are exactly the answer the mode's loop owes, and
      // every node is reachable from the root — a stranded node would never be popped.
      expect(run.state.rows).toEqual(tiersExpectedRows(typed));
      expect(tiersLevelsOf(typed.nodes).flat().length).toBe(typed.nodes.length);
      expect(run.state.rows.length).toBe(tiersLevelsOf(typed.nodes).length);
      if (typed.mode === 'sideview') {
        for (const row of run.state.rows) expect(row).toHaveLength(1);
      }
      if (typed.arity === 'binary') {
        for (const node of typed.nodes) expect(node.children).toHaveLength(2);
      }
    },
  },
  vault: {
    build: buildMemoDfsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateMemoDfs>[0];
      const run = simulateMemoDfs(typed);
      expect(run.actions).toBe(typed.par);
      expect(vaultComplete(run.state)).toBe(true);
      expect(vaultAudit(typed), typed.id).toBeNull();
      expect(typed.nodes.length, typed.id).toBeLessThanOrEqual(14);
      expect(typed.roots.length, typed.id).toBeGreaterThan(0);
    },
  },
  tally: {
    build: buildFrequencyCountArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateTally>[0];
      const run = simulateTally(typed);
      expect(run.actions).toBe(typed.par);
      expect(tallyComplete(run.state)).toBe(true);
      // Nine keycaps, and the second pass must land on the brute-force answer.
      expect(tallyRack(typed).length).toBeLessThanOrEqual(9);
      expect(typed.source.length).toBeGreaterThan(0);
      const want = tallyOutcome(typed);
      if ('verdicts' in want) expect(run.state.verdicts).toEqual(want.verdicts);
      if ('emitted' in want) expect(run.state.emitted).toEqual(want.emitted);
      if ('answer' in want) expect(run.state.answer).toBe(want.answer);
      if (typed.mode === 'buckets') expect(typed.k).toBeGreaterThan(0);
      if (typed.mode === 'custom') expect(new Set(typed.order).size).toBe(typed.order.length);
    },
  },
  verge: {
    build: buildBoundarySearchArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateBoundarySearch>[0];
      const run = simulateBoundarySearch(typed);
      expect(run.actions).toBe(typed.par);
      expect(vergeComplete(run.state)).toBe(true);
      for (let i = 1; i < typed.cards.length; i += 1)
        expect(typed.cards[i]!, typed.id).toBeGreaterThan(typed.cards[i - 1]!);
      expect(vergeMonotone(typed), typed.id).toBe(true);
      const boundary = vergeBoundary(typed);
      expect(run.state.candidate, typed.id).toBe(boundary);
      expect(run.state.verdict, typed.id).toBe(boundary === null ? 'none' : 'emit');
      if (boundary === null) expect(VERGE_LAWS[typed.law].noneMeaning, typed.id).not.toBeNull();
      if (typed.law === 'atMost') expect(typed.values, typed.id).toHaveLength(typed.cards.length);
      if (typed.law === 'atLeast') {
        // Every start belongs to exactly one input interval.
        expect(
          [...(typed.owners ?? [])].sort((a, b) => a - b),
          typed.id,
        ).toEqual(typed.cards.map((_, index) => index));
      }
      if (typed.law === 'reach') {
        expect(typed.key, typed.id).toBeGreaterThanOrEqual(1);
        expect(typed.key, typed.id).toBeLessThanOrEqual(typed.cards[typed.cards.length - 1]!);
      }
    },
  },
  fork: {
    build: buildLcaArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateLca>[0];
      const run = simulateLca(typed);
      expect(run.actions).toBe(typed.par);
      expect(forkComplete(run.state)).toBe(true);
      expect(run.state.lca).toBe(forkLcaOf(typed));
      expect(typed.targets[0]).not.toBe(typed.targets[1]);
      const wide = Math.max(...typed.nodes.map((node) => node.children.length));
      if (typed.fold === 'stop') expect(wide).toBeLessThanOrEqual(2);
      if (typed.legs) {
        const [p, q] = typed.targets;
        const fork = forkLcaOf(typed);
        expect(forkDistanceOf(run.state)).toBe(
          forkDepthOf(typed.nodes, p) +
            forkDepthOf(typed.nodes, q) -
            2 * forkDepthOf(typed.nodes, fork),
        );
      } else {
        expect(run.state.legLengths).toEqual([null, null]);
      }
    },
  },
  odometer: {
    build: buildProductEnumArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateProductEnum>[0];
      const run = simulateProductEnum(typed);
      expect(run.actions).toBe(typed.par);
      expect(odometerComplete(run.state)).toBe(true);
      expect(run.state.visited).toBe(odometerCount(typed));
      expect(run.state.emitted).toEqual([...new Set(odometerReadings(typed))]);
      expect(typed.slots.length).toBeGreaterThanOrEqual(2);
      for (const slot of typed.slots) {
        expect(slot.menu.length).toBeGreaterThanOrEqual(2);
        expect(slot.menu.length).toBeLessThanOrEqual(4);
      }
      expect(typed.start).toBeLessThan(odometerCount(typed));
    },
  },
  splice: {
    build: buildListSpliceArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateListSplice>[0];
      const run = simulateListSplice(typed);
      expect(run.actions).toBe(typed.par);
      expect(spliceComplete(run.state)).toBe(true);
      const order = spliceWalk(run.state).map((i) => run.state.nodes[i]!);
      const vals = order.map((n) => n.value);
      if (typed.mode === 'josephus') {
        expect(vals, typed.id).toEqual([spliceSurvivor(typed.values, typed.k!)]);
        expect(typed.k!).toBeGreaterThanOrEqual(2);
      }
      if (typed.mode === 'kth') {
        expect(vals, typed.id).toEqual(typed.values.filter((_, i) => (i + 1) % typed.k! !== 0));
        expect(run.state.back).toBeNull();
        expect(typed.k!).toBeGreaterThanOrEqual(2);
      }
      if (typed.mode === 'sortedRing') {
        expect(vals).toHaveLength(typed.values.length + typed.inserts!.length);
        expect(
          vals.filter((v, i) => v > vals[(i + 1) % vals.length]!).length,
          typed.id,
        ).toBeLessThanOrEqual(1);
      }
      if (typed.mode === 'lru') {
        const ref = spliceLruReference(typed);
        expect(
          order.map((n) => n.key),
          typed.id,
        ).toEqual(ref.keys);
        expect(run.state.answers, typed.id).toEqual(ref.answers);
        expect(run.state.size).toBeLessThanOrEqual(typed.capacity!);
      }
    },
  },
  flip: {
    build: buildFlipArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateFlip>[0];
      const run = simulateFlip(typed);
      expect(run.actions).toBe(typed.par);
      expect(flipComplete(run.state)).toBe(true);
      expect(run.state.row).toEqual(flipExpected(typed));
      expect(typed.tiles.length).toBeGreaterThanOrEqual(3);
      expect(typed.tiles.length).toBeLessThanOrEqual(15);
      const segments = flipSegments(typed);
      for (const segment of segments) {
        expect(segment.lo).toBeGreaterThanOrEqual(0);
        expect(segment.hi).toBeLessThan(typed.tiles.length);
        expect(segment.label.length).toBeGreaterThan(0);
      }
      if (typed.mode === 'rotate') {
        expect(segments).toHaveLength(3);
        expect(flipRotation(typed)).toBeGreaterThan(0);
      } else if (typed.mode === 'words') {
        expect(segments.length).toBeGreaterThanOrEqual(2);
        expect(typed.tiles[0]).not.toBe(' ');
        expect(typed.tiles[typed.tiles.length - 1]).not.toBe(' ');
      } else {
        expect(segments).toHaveLength(1);
      }
    },
  },
  fuse: {
    build: buildIntervalMergeArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateIntervalMerge>[0];
      const run = simulateIntervalMerge(typed);
      expect(run.actions).toBe(typed.par);
      expect(fuseComplete(run.state)).toBe(true);
      expect(run.state.tray).toEqual(fuseReferenceTray(typed));
      if (typed.mode === 'coverage')
        expect(run.state.total).toBe(fuseCoverageTotal(run.state.tray));
      expect(fuseStartSorted(typed.intervals)).toBe(typed.sorted);
      if (typed.mode === 'insert') {
        expect(typed.fresh).toBeDefined();
        for (let i = 1; i < typed.intervals.length; i += 1) {
          expect(fuseOverlaps(typed.intervals[i - 1]!, typed.intervals[i]!)).toBe(false);
        }
      }
    },
  },
  seesaw: {
    build: buildTwoHeapsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateTwoHeaps>[0];
      const run = simulateTwoHeaps(typed);
      expect(run.actions).toBe(typed.par);
      expect(seesawComplete(run.state)).toBe(true);
      expect(run.state.answers).toEqual(seesawExpected(typed));
      expect(run.state.answers.length).toBeGreaterThan(0);
      expect(seesawReadsCovered(typed)).toBe(true);
      expect(seesawHeapsHold(run.state)).toBe(true);
      expect(seesawOrdered(run.state)).toBe(true);
      expect(typed.ops.filter((op) => op.kind === 'add').length).toBeLessThanOrEqual(8);
    },
  },
  seam: {
    build: buildCutDpArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateCutDp>[0];
      const run = simulateCutDp(typed);
      expect(run.actions).toBe(typed.par);
      expect(seamComplete(run.state)).toBe(true);
      expect(run.state.dp[seamFinalCell(typed)]).toBe(seamSolveFinal(typed));
      for (let i = 0; i < typed.items.length; i += 1) {
        expect(seamMeasure(typed, i, i + 1), typed.id).toBeLessThanOrEqual(typed.limit);
      }
      expect(typed.items.length, typed.id).toBeLessThanOrEqual(9);
      const trace = seamTrace(typed, run.state);
      if (trace) {
        expect(trace[0]!.lo).toBe(0);
        expect(trace[trace.length - 1]!.hi).toBe(typed.items.length);
        for (const segment of trace) {
          expect(seamMeasure(typed, segment.lo, segment.hi)).toBeLessThanOrEqual(typed.limit);
        }
      } else {
        expect(typed.mode).toBe('or');
      }
      if (typed.mode === 'or') {
        expect(typed.words.length).toBeGreaterThan(0);
        expect(typed.limit).toBe(Math.max(...typed.words.map((w) => w.length)));
      }
    },
  },
  postfix: {
    build: buildPostfixArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePostfix>[0];
      const run = simulatePostfix(typed);
      expect(run.actions).toBe(typed.par);
      expect(typed.par).toBe(postfixPar(typed));
      expect(postfixComplete(run.state)).toBe(true);
      expect(run.state.stack).toHaveLength(1);
      expect(run.state.stack[0]).toEqual(postfixReference(typed));
      if (typed.mode !== 'prefix') expect(run.state.stack[0]!.value, typed.id).not.toBeNull();
    },
  },
  stair: {
    build: buildStaircaseArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateStaircase>[0];
      const run = simulateStaircase(typed);
      expect(run.actions).toBe(typed.par);
      expect(stairComplete(run.state)).toBe(true);
      expect(stairSorted(typed), typed.id).toBe(true);
      expect(run.state.outcome, typed.id).toEqual(stairAnswer(typed));
      expect(typed.par, typed.id).toBeLessThanOrEqual(typed.rows + typed.cols);
    },
  },
  walls: {
    build: buildWallsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateWalls>[0];
      const run = simulateWalls(typed);
      expect(run.actions).toBe(typed.par);
      expect(wallsComplete(run.state)).toBe(true);
      expect(run.state.l).toBe(run.state.r);
      expect(typed.heights.length).toBeGreaterThanOrEqual(4);
      for (const h of typed.heights) expect(h, typed.id).toBeGreaterThanOrEqual(0);
      if (typed.mode === 'rain') {
        expect(run.state.water, typed.id).toBe(wallsTrapped(typed.heights));
        expect(run.state.water, typed.id).toBeGreaterThan(0);
        expect(run.actions, typed.id).toBe(2 * (typed.heights.length - 1));
      } else {
        expect(run.state.best, typed.id).toBe(wallsMostWater(typed.heights));
        expect(run.state.best, typed.id).toBeGreaterThan(0);
        expect(run.state.bestPair, typed.id).not.toBeNull();
      }
    },
  },
  trail: {
    build: buildTrailArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateTrail>[0];
      const run = simulateTrail(typed);
      expect(run.actions).toBe(typed.par);
      expect(trailComplete(run.state)).toBe(true);
      expect(typed.rows.length).toBeGreaterThanOrEqual(3);
      expect(typed.rows.every((row) => row.length === typed.rows[0]!.length)).toBe(true);
      if (typed.mode === 'single') {
        expect(typed.words).toHaveLength(1);
        expect(run.state.outcome).toBe(
          trailTraceable(typed, typed.words[0]!) ? 'found' : 'exhausted',
        );
      } else {
        expect(run.state.outcome).toBe('exhausted');
        expect([...run.state.found].sort()).toEqual(trailWords(typed));
        expect(run.state.found.length).toBeGreaterThan(0);
      }
    },
  },
  delve: {
    build: buildPathDfsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePathDfs>[0];
      const run = simulatePathDfs(typed);
      expect(run.actions).toBe(typed.par);
      expect(delveComplete(run.state)).toBe(true);
      expect(run.state.ledger.length, typed.id).toBeGreaterThan(0);
      for (const exits of typed.adj) expect(exits.length, typed.id).toBeLessThanOrEqual(4);
      if (typed.mode === 'paths') expect(run.state.ledger).toEqual(delveSimplePaths(typed));
      if (typed.mode === 'leaves') expect(run.state.ledger).toEqual(delveLeafPaths(typed));
      if (typed.mode === 'first') {
        expect(run.state.ledger).toHaveLength(1);
        expect(delvePathNodes(run.state)).toEqual(run.state.ledger[0]);
        expect(run.state.ledger[0]![0]).toBe(typed.source);
        expect(run.state.ledger[0]![run.state.ledger[0]!.length - 1]).toBe(typed.dest);
      }
    },
  },
  choose: {
    build: buildTakeSkipArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateTakeSkip>[0];
      const run = simulateTakeSkip(typed);
      expect(run.actions).toBe(typed.par);
      expect(chooseComplete(run.state)).toBe(true);
      expect(run.state.ledger).toEqual(chooseAnswers(typed));
      expect(run.state.path).toEqual([]);
      if (typed.mode === 'subsets') {
        expect(run.state.ledger, typed.id).toHaveLength(2 ** typed.items.length);
        expect(new Set(typed.items).size).toBe(typed.items.length);
      } else if (typed.mode === 'choose') {
        expect(typed.items).toEqual(typed.items.map((_, i) => i + 1));
        expect(run.state.ledger.length, typed.id).toBeGreaterThan(0);
        for (const answer of run.state.ledger) {
          expect(answer).toHaveLength(typed.k!);
          for (let i = 1; i < answer.length; i += 1)
            expect(answer[i - 1]!).toBeLessThan(answer[i]!);
        }
      } else {
        expect([...typed.items].sort((a, b) => a - b)).toEqual(typed.items);
        expect(run.state.ledger.length, typed.id).toBeGreaterThan(0);
        for (const answer of run.state.ledger)
          expect(answer.reduce((a, b) => a + b, 0)).toBe(typed.target);
        const keys = run.state.ledger.map((answer) => answer.join(','));
        expect(new Set(keys).size).toBe(keys.length);
      }
    },
  },
  plant: {
    build: buildTreeBuildArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePlant>[0];
      const run = simulatePlant(typed);
      expect(run.actions).toBe(typed.par);
      expect(plantComplete(run.state)).toBe(true);
      expect(run.state.root).toEqual(plantReference(typed));
      if (typed.mode === 'stream') {
        expect(run.state.next).toBe(typed.tokens.length);
      } else {
        expect(plantInorder(run.state.root)).toEqual(typed.tokens);
        expect(plantBalanced(run.state.root)).toBe(true);
      }
    },
  },
  valley: {
    build: buildHistogramArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateHistogram>[0];
      const run = simulateHistogram(typed);
      expect(run.actions).toBe(typed.par);
      expect(valleyComplete(run.state)).toBe(true);
      if (typed.mode === 'area') {
        expect(run.state.stack, typed.id).toEqual([]);
        expect(run.state.best, typed.id).toBe(valleyBestArea(typed));
        expect(run.state.best, typed.id).toBeGreaterThan(0);
      } else {
        expect(run.state.stack.length, typed.id).toBe(valleyChunkCount(typed.values));
        expect(run.actions, typed.id).toBeGreaterThan(typed.values.length);
      }
    },
  },
  ripple: {
    build: buildElementarySortsArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateElementarySorts>[0];
      const run = simulateElementarySorts(typed);
      expect(run.actions).toBe(typed.par);
      expect(rippleComplete(run.state)).toBe(true);
      expect(run.state.values).toEqual([...typed.values].sort((a, b) => a - b));
      if (typed.mode === 'selection') {
        expect(run.state.swaps, typed.id).toBeLessThanOrEqual(typed.values.length - 1);
        expect(run.state.comparisons, typed.id).toBe(
          (typed.values.length * (typed.values.length - 1)) / 2,
        );
      } else {
        expect(run.state.swaps, typed.id).toBe(rippleInversions(typed.values));
      }
    },
  },
  sack: {
    build: buildKnapsackArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateKnapsack>[0];
      const run = simulateKnapsack(typed);
      expect(run.actions).toBe(typed.par);
      expect(sackComplete(run.state)).toBe(true);
      expect(run.state.dp).toEqual(sackReference(typed));
      expect(sackDirection(typed.mode)).toBe(typed.mode === 'once' ? 'left' : 'right');
      for (const item of typed.items) expect(item.weight, typed.id).toBeGreaterThan(0);
      if (typed.mode === 'once') {
        expect(run.state.dp[typed.capacity], typed.id).toBe(sackBest(typed));
        const packed = sackPacked(typed, run.state);
        expect(packed.length, typed.id).toBeGreaterThan(0);
        const weight = packed.reduce((sum, i) => sum + typed.items[i]!.weight, 0);
        expect(weight, typed.id).toBeLessThanOrEqual(typed.capacity);
      } else {
        for (const item of typed.items) expect(item.weight, typed.id).toBeGreaterThan(1);
        expect(run.state.dp[typed.capacity], typed.id).toBe(sackWays(typed));
        expect(run.state.dp[typed.capacity], typed.id).toBeGreaterThan(1);
      }
      expect(run.skips, typed.id).toBeGreaterThan(0);
      expect(run.writes, typed.id).toBeGreaterThan(0);
    },
  },
  sides: {
    build: buildPrefixSuffixArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateSides>[0];
      const run = simulateSides(typed);
      expect(run.actions).toBe(typed.par);
      // A write and a fold at every cell in both passes, plus the one turn.
      expect(typed.par).toBe(4 * typed.nums.length + 1);
      expect(sidesComplete(run.state)).toBe(true);
      // The two passes land on the O(n²) product-of-the-others answer.
      expect(run.state.out).toEqual(sidesExpected(typed.nums));
      expect(typed.nums.length).toBeGreaterThanOrEqual(3);
      expect(typed.nums.length).toBeLessThanOrEqual(6);
      for (const value of typed.nums) expect(Math.abs(value)).toBeLessThanOrEqual(5);
    },
  },
  frames: {
    build: buildTaskFramesArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateFrames>[0];
      const run = simulateFrames(typed);
      expect(run.actions).toBe(typed.par);
      expect(framesComplete(run.state)).toBe(true);
      // The formula's answer equals an interval-by-interval greedy simulation.
      expect(run.state.answer).toBe(framesReference(typed));
      const bars = framesBars(typed.tasks);
      expect(typed.par).toBe(bars.length + 1);
      expect(bars.length).toBeGreaterThanOrEqual(3);
      expect(bars.length).toBeLessThanOrEqual(8);
      expect(typed.tasks.length).toBeLessThanOrEqual(20);
      expect(typed.n).toBeGreaterThanOrEqual(0);
      expect(typed.n).toBeLessThanOrEqual(3);
      for (const task of typed.tasks) expect(task).toMatch(/^[A-Z]$/);
    },
  },
  carry: {
    build: buildCarryArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateCarry>[0];
      const run = simulateCarry(typed);
      expect(run.actions).toBe(typed.par);
      expect(carryComplete(run.state)).toBe(true);
      // The walk's answer matches brute force: every buy/sell pair, every subarray product, or BFS over jumps.
      expect(carryAnswer(typed, run.state)).toBe(carryReference(typed));
      expect(typed.nums.length).toBeGreaterThanOrEqual(4);
      expect(typed.nums.length).toBeLessThanOrEqual(12);
      if (typed.mode === 'product') {
        expect(typed.nums.length).toBeLessThanOrEqual(9);
        for (const value of typed.nums) expect(Math.abs(value)).toBeLessThanOrEqual(4);
      } else {
        for (const value of typed.nums) expect(value).toBeGreaterThanOrEqual(0);
      }
      if (typed.mode === 'reach') {
        for (const value of typed.nums) expect(value).toBeLessThanOrEqual(4);
      }
    },
  },
  permute: {
    build: buildNextPermutationArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulatePermute>[0];
      const run = simulatePermute(typed);
      expect(run.actions).toBe(typed.par);
      expect(permuteComplete(run.state)).toBe(true);
      // The brute force walks the distinct arrangements in sorted order.
      expect(run.state.row).toEqual(permuteReference(typed.nums));
      expect(typed.nums.length).toBeGreaterThanOrEqual(3);
      expect(typed.nums.length).toBeLessThanOrEqual(9);
      // The row has to move: a board whose answer is itself teaches nothing.
      expect(run.state.row).not.toEqual(typed.nums);
      const n = typed.nums.length;
      let dip = n - 2;
      while (dip >= 0 && typed.nums[dip]! >= typed.nums[dip + 1]!) dip -= 1;
      let successor = n - 1;
      while (dip >= 0 && typed.nums[successor]! <= typed.nums[dip]!) successor -= 1;
      const tail = typed.nums.slice(dip + 1);
      const hasEqualNeighbours = tail.some((value, at) => at > 0 && value === tail[at - 1]);
      // Each rung's mechanic sentence describes exactly the board it builds.
      if (typed.id === 'arcade-1') {
        expect(dip).toBe(n - 2);
      } else if (typed.id === 'arcade-2') {
        expect(n - 1 - dip).toBeGreaterThanOrEqual(2);
        expect(successor).toBe(n - 1);
        expect(new Set(typed.nums).size).toBe(n);
      } else if (typed.id === 'arcade-3') {
        expect(dip).toBeGreaterThanOrEqual(0);
        expect(successor).toBeLessThan(n - 1);
        expect(new Set(typed.nums).size).toBe(n);
      } else if (typed.id === 'arcade-4') {
        expect(dip).toBeGreaterThanOrEqual(0);
        expect(hasEqualNeighbours).toBe(true);
        // A copy of the dip's value sits right of its successor.
        expect(tail.slice(successor - dip)).toContain(typed.nums[dip]);
      } else {
        expect(dip).toBe(-1);
        expect(new Set(typed.nums).size).toBe(n);
      }
    },
  },
  compact: {
    build: buildCompactArcadeLevels,
    verify: (level: never) => {
      const typed = level as unknown as Parameters<typeof simulateCompact>[0];
      const run = simulateCompact(typed);
      expect(run.actions).toBe(typed.par);
      expect(compactComplete(run.state)).toBe(true);
      expect(compactAnswer(typed, run.state)).toEqual(compactExpected(typed));
      expect(typed.values.length).toBeGreaterThanOrEqual(5);
      expect(typed.values.length).toBeLessThanOrEqual(14);
      if (typed.mode === 'zeros') {
        // Every move-zeroes board has a zero to skip and a keeper to write.
        expect(typed.values).toContain(0);
        expect(compactKeepers(typed)).toBeGreaterThan(0);
        expect(run.state.w).toBe(typed.values.length);
      } else {
        // Remove duplicates reads a sorted row and returns k.
        expect(typed.values.every((v, i) => i === 0 || typed.values[i - 1]! <= v)).toBe(true);
        expect(run.state.k).toBe(compactKeepers(typed));
      }
    },
  },
};

const ENTRIES = Object.entries(PROBLEM_ARCADE_ENGINES) as [string, ProblemArcadeEngineKind][];

describe('Design Lab paint machine', () => {
  it('counts the published overlap once and follows links through old paint', () => {
    const trace = paintJumpTrace([
      [1, 4],
      [2, 5],
    ]);
    expect(trace.counts).toEqual([3, 1]);
    expect(trace.steps.some((step) => step.correct === 1 && step.call.startsWith('Day 2'))).toBe(
      true,
    );
  });
});

describe('Design Lab path cabinet', () => {
  it('walks nested folders, appends to a file, and lists only the reached node', () => {
    const trace = fileSystemTrace([
      { kind: 'mkdir', path: '/a/b' },
      { kind: 'add', path: '/a/b/c', content: 'hello' },
      { kind: 'add', path: '/a/b/c', content: ' world' },
      { kind: 'ls', path: '/a/b' },
      { kind: 'read', path: '/a/b/c' },
    ]);
    expect(trace.results).toEqual([['c'], 'hello world']);
    expect(trace.steps.some((step) => step.feedback.includes('"hello world"'))).toBe(true);
    expect(
      fileSystemTrace([
        { kind: 'add', path: '/a/b/c', content: 'x' },
        { kind: 'ls', path: '/a/b/c' },
      ]).results,
    ).toEqual([['c']]);
  });
});

describe('Design Lab API machines', () => {
  it('never borrows a parking bay from another car type', () => {
    expect(parkingTrace([1, 1, 0], [1, 2, 1, 3]).results).toEqual([true, true, false, false]);
  });

  it('updates every touched tic-tac-toe axis and recognizes the published row win', () => {
    expect(
      ticTacToeTrace(3, [
        { row: 0, col: 0, player: 1 },
        { row: 1, col: 0, player: 2 },
        { row: 0, col: 1, player: 1 },
        { row: 1, col: 1, player: 2 },
        { row: 0, col: 2, player: 1 },
      ]).results,
    ).toEqual([0, 0, 0, 0, 1]);
  });

  it('multiplies stored corner frequencies and rejects non-square diagonals', () => {
    expect(
      detectSquaresTrace([
        { kind: 'add', point: [0, 0] },
        { kind: 'add', point: [0, 0] },
        { kind: 'add', point: [0, 1] },
        { kind: 'add', point: [1, 0] },
        { kind: 'count', point: [1, 1] },
      ]).results,
    ).toEqual([2]);
    expect(
      detectSquaresTrace([
        { kind: 'add', point: [0, 0] },
        { kind: 'add', point: [0, 1] },
        { kind: 'add', point: [2, 0] },
        { kind: 'count', point: [2, 1] },
      ]).results,
    ).toEqual([0]);
  });
});

describe('Design Lab trie, sparse vectors, and call stack', () => {
  it('distinguishes a stored word from its prefix and limits sorted suggestions', () => {
    expect(
      dictionaryTrace(
        ['cat', 'cats', 'car', 'card'],
        [
          { kind: 'search', word: 'cat' },
          { kind: 'search', word: 'ca' },
          { kind: 'suggest', prefix: 'ca', limit: 3 },
        ],
      ).results,
    ).toEqual([true, false, ['car', 'card', 'cat']]);
  });

  it('multiplies only equal nonzero indices', () => {
    expect(sparseDotTrace([1, 0, 0, 2, 3], [0, 3, 0, 4, 0]).result).toBe(8);
    expect(sparseDotTrace([2, 0, 3, 0, 4, 0, 5], [0, 7, 3, 8, 0, 9, 5]).result).toBe(34);
  });

  it('pauses a parent and counts an end timestamp once', () => {
    expect(exclusiveTimeTrace(2, ['0:start:0', '1:start:2', '1:end:5', '0:end:6']).result).toEqual([
      3, 4,
    ]);
    expect(exclusiveTimeTrace(1, ['0:start:0', '0:end:0']).result).toEqual([1]);
  });
});

describe('Design Lab busy servers', () => {
  it('releases at the arrival boundary, wraps availability, and reports the published winner', () => {
    expect(busiestServersTrace(3, [1, 2, 3, 4, 5], [5, 1, 4, 3, 2]).result).toEqual([1]);
    expect(busiestServersTrace(2, [1, 2, 3, 4], [5, 5, 5, 1]).result).toEqual([0, 1]);
  });
});

describe('Design Lab word, set, ring, and log machines', () => {
  it('finds the published secret through position-match partitions', () => {
    expect(guessWordTrace(['acckzz', 'ccbazz', 'eiowzz', 'abcczz'], 'acckzz').result).toEqual({
      word: 'acckzz',
      guesses: 1,
    });
  });

  it('swaps the random set tail and samples its dense array', () => {
    expect(
      randomSetTrace([
        { kind: 'insert', value: 1 },
        { kind: 'insert', value: 2 },
        { kind: 'insert', value: 3 },
        { kind: 'remove', value: 2 },
        { kind: 'getRandom', draw: 0 },
      ]).results,
    ).toEqual([true, true, true, true, 1]);
  });

  it('routes the published round-robin line and preserves the due server when adding', () => {
    expect(
      loadBalancerTrace(
        ['A', 'B'],
        [
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'next' },
          { kind: 'add', server: 'C' },
          { kind: 'next' },
        ],
      ).results,
    ).toEqual(['A', 'B', 'A', 'B']);
    expect(
      loadBalancerTrace(
        [],
        [
          { kind: 'next' },
          { kind: 'add', server: 'A' },
          { kind: 'next' },
          { kind: 'remove', server: 'A' },
          { kind: 'next' },
        ],
      ).results,
    ).toEqual([null, 'A', null]);
  });

  it('counts all log levels and keeps rejected messages from extending cooldown', () => {
    expect(
      logAnalyzerTrace(['INFO boot', 'WARN slow', 'ERROR failed', 'INFO ready']).result,
    ).toEqual({
      TOTAL: 4,
      INFO: 2,
      WARN: 1,
      ERROR: 1,
    });
    expect(logAnalyzerTrace(['', 'debug: a WARN word', 'warn: warning']).result).toEqual({
      TOTAL: 3,
      DEBUG: 1,
      WARN: 1,
    });
    expect(
      logAnalyzerTrace([
        'warn: disk at 91',
        '',
        'INFO retry ok',
        'Warn: disk at 95',
        'ERROR: db: timeout',
      ]).result,
    ).toEqual({
      TOTAL: 5,
      WARN: 2,
      INFO: 1,
      ERROR: 1,
    });
    expect(
      loggerRateTrace([
        [1, 'foo'],
        [5, 'bar'],
        [8, 'foo'],
        [9, 'foo'],
      ]).results,
    ).toEqual([true, true, false, false]);
    expect(
      loggerRateTrace([
        [1, 'x'],
        [9, 'x'],
        [11, 'x'],
      ]).results,
    ).toEqual([true, false, true]);
  });
});

describe('Design Lab scheduling, directory, and reservoir machines', () => {
  it('delays meetings without shrinking duration and counts the published most-booked room', () => {
    const published = meetingRoomsTrace(2, [
      [0, 10],
      [1, 5],
      [2, 7],
      [3, 4],
    ]);
    expect(published.result).toBe(0);
    expect(published.bookings).toEqual([2, 2]);
  });

  it('treats touching calendar endpoints as non-overlapping', () => {
    expect(
      calendarTrace([
        [10, 20],
        [15, 25],
        [20, 30],
      ]).results,
    ).toEqual([true, false, true]);
  });

  it('keeps exact phone lookup separate from prefix suggestion', () => {
    expect(
      phoneDirectoryTrace([
        { kind: 'add', number: '123', name: 'Alice' },
        { kind: 'add', number: '124', name: 'Bob' },
        { kind: 'lookup', number: '123' },
        { kind: 'suggest', prefix: '12' },
      ]).results,
    ).toEqual(['Alice', ['Alice', 'Bob']]);
    expect(
      phoneDirectoryTrace([
        { kind: 'add', number: '500', name: 'Zoe' },
        { kind: 'add', number: '501', name: 'Amy' },
        { kind: 'suggest', prefix: '50' },
      ]).results,
    ).toEqual([['Zoe', 'Amy']]);
    expect(
      phoneDirectoryTrace([
        { kind: 'add', number: '5550100', name: 'Dana' },
        { kind: 'add', number: '5551234', name: 'Fay' },
        { kind: 'add', number: '5550199', name: 'Eli' },
        { kind: 'suggest', prefix: '5550' },
        { kind: 'suggest', prefix: '5551' },
        { kind: 'suggest', prefix: '556' },
        { kind: 'suggest', prefix: '' },
        { kind: 'lookup', number: '5550199' },
        { kind: 'lookup', number: '5550000' },
      ]).results,
    ).toEqual([['Dana', 'Eli'], ['Fay'], [], ['Dana', 'Fay', 'Eli'], 'Eli', null]);
  });

  it('replaces the pick only on zero among target occurrences', () => {
    expect(randomPickIndexTrace([1, 2, 3, 3, 3], 3, [0, 0, 1]).result).toBe(3);
    expect(
      randomPickIndexCallsTrace(
        [7, 7, 7],
        [
          { target: 7, draws: [0, 1, 2] },
          { target: 7, draws: [0, 0, 2] },
        ],
      ).results,
    ).toEqual([0, 1]);
  });
});

describe('Design Lab interval, stream, and version machines', () => {
  it('merges ranges, answers full coverage, and splits on remove', () => {
    const run = rangeModuleTrace([
      { kind: 'add', left: 10, right: 20 },
      { kind: 'add', left: 15, right: 25 },
      { kind: 'query', left: 12, right: 18 },
      { kind: 'remove', left: 14, right: 16 },
    ]);
    expect(run.results).toEqual([true]);
    expect(run.intervals).toEqual([
      [10, 14],
      [16, 25],
    ]);
  });

  it('carries read4 leftovers across calls and reports the actual EOF count', () => {
    expect(read4Trace(['abc'], [1, 3, 1]).results).toEqual([
      { count: 1, text: 'a' },
      { count: 2, text: 'bc' },
      { count: 0, text: '' },
    ]);
  });

  it('consumes RLE runs and returns the final consumed value', () => {
    expect(rleIteratorTrace([3, 0, 2, 2, 1, 1], [4, 2]).results).toEqual([2, 1]);
  });

  it('cleans corrected stock prices without changing the latest timestamp rule', () => {
    expect(
      stockPriceTrace([
        { kind: 'update', timestamp: 1, price: 10 },
        { kind: 'update', timestamp: 2, price: 5 },
        { kind: 'maximum' },
        { kind: 'minimum' },
        { kind: 'current' },
      ]).results,
    ).toEqual([10, 5, 5]);
    expect(
      stockPriceTrace([
        { kind: 'update', timestamp: 1, price: 10 },
        { kind: 'update', timestamp: 2, price: 5 },
        { kind: 'update', timestamp: 1, price: 3 },
        { kind: 'maximum' },
        { kind: 'minimum' },
      ]).results,
    ).toEqual([5, 3]);
  });

  it('round-trips short codes and preserves earlier immutable snapshots', () => {
    expect(
      tinyUrlTrace('https://tiny.example', [
        { kind: 'encode', url: 'https://example.com/a' },
        { kind: 'encode', url: 'https://example.com/b' },
        { kind: 'decode', code: '1' },
      ]).results,
    ).toEqual(['https://tiny.example/1', 'https://tiny.example/2', 'https://example.com/a']);
    expect(
      tinyUrlTrace('https://tiny.example', [
        { kind: 'encode', url: 'https://example.com/a' },
        { kind: 'decode', code: '9' },
      ]).results,
    ).toEqual(['https://tiny.example/1', null]);
    expect(
      versionSnapshotTrace([
        { kind: 'set', key: 'a', value: 1 },
        { kind: 'set', key: 'b', value: 2 },
        { kind: 'get', key: 'a', version: 0 },
        { kind: 'get', key: 'b', version: 1 },
      ]).results,
    ).toEqual([
      [0, false],
      [0, false],
    ]);
    expect(
      versionSnapshotTrace([
        { kind: 'set', key: 'x', value: 0 },
        { kind: 'get', key: 'x', version: 1 },
        { kind: 'get', key: 'x', version: 9 },
        { kind: 'currentVersion' },
      ]).results,
    ).toEqual([[0, true], [0, false], 1]);
  });
});

describe('per-problem arcade levels', () => {
  it('teaches a fixed-width maximum sum for the size-K problems', () => {
    for (const id of ['max-subarray-sum-k', 'prep-arrays-max-sum-of-subarray-size-k']) {
      const seed = authoringProblemDojoSeed(id);
      expect(seed).toBeDefined();
      const levels = buildWindowArcadeLevels(problemArcadeSpecFromSeed(seed!));
      expect(levels).toHaveLength(5);
      for (const level of levels) {
        expect(level.mode).toBe('fixed-max-sum');
        expect(level.objective).toContain(`exactly ${level.target} consecutive`);
        expect(runCanonical(level).state.best?.sum).toBe(bruteForceBest(level));
      }
    }
  });

  it('starts Linked List Cycle with Floyd practice and distinguishes repeated values from a loop', () => {
    const cycleSeed = authoringProblemDojoSeed('linked-list-cycle');
    const reverseSeed = authoringProblemDojoSeed('reverse-linked-list');
    expect(cycleSeed).toBeDefined();
    expect(reverseSeed).toBeDefined();
    const cycleLevels = buildChainArcadeLevels(problemArcadeSpecFromSeed(cycleSeed!));
    const reverseLevels = buildChainArcadeLevels(problemArcadeSpecFromSeed(reverseSeed!));

    expect(cycleLevels.map((level) => level.mode)).toEqual(Array(5).fill('cycle'));
    expect(cycleLevels.map((level) => level.cycleAt)).toEqual([
      null,
      expect.any(Number),
      null,
      expect.any(Number),
      expect.any(Number),
    ]);
    expect(cycleLevels[2]!.values[2]).toBe(cycleLevels[2]!.values[0]);
    expect(reverseLevels[0]!.mode).toBe('reverse');
    for (const level of cycleLevels) {
      const run = simulateChain(level);
      expect(chainComplete(run.state)).toBe(true);
      expect(run.actions).toBe(level.par);
    }
  });

  it('gives every mapped problem a solvable five-level ladder of its own', async () => {
    expect(ENTRIES.length).toBeGreaterThan(150);
    const boards = new Map<string, string>();

    for (const [pluginId, kind] of ENTRIES) {
      const seed = authoringProblemDojoSeed(pluginId);
      expect(seed, pluginId).toBeDefined();
      const spec = problemArcadeSpecFromSeed(seed!);
      const engine = ENGINES[kind];
      const levels = engine.build(spec);

      expect(
        levels.map((level) => level.id),
        pluginId,
      ).toEqual([...PROBLEM_ARCADE_LEVEL_IDS]);
      for (const level of levels) {
        // A board that ends in one action is not a level, and a hundred-action
        // slog is not one either: every generated par sits in the range the
        // hand-authored ladders of these games use.
        const floor = kind === 'schedule' ? 2 : 3;
        expect(level.par, `${pluginId}/${level.id}`).toBeGreaterThanOrEqual(floor);
        expect(level.par, `${pluginId}/${level.id}`).toBeLessThanOrEqual(30);
        expect(Number.isFinite(level.par), `${pluginId}/${level.id}`).toBe(true);
        expect(level.title.length, `${pluginId}/${level.id}`).toBeGreaterThan(0);
        expect(level.objective.length, `${pluginId}/${level.id}`).toBeGreaterThan(0);
        // The lesson explains this problem's generated board and mechanic.
        expect(level.lesson.length, `${pluginId}/${level.id}`).toBeGreaterThan(40);
        engine.verify(level as never);
      }

      // Same problem, same board — every visit and every device.
      expect(engine.build(spec), pluginId).toEqual(levels);
      boards.set(pluginId, JSON.stringify(levels));
    }

    // No two problems play the same board, even inside one engine.
    expect(new Set(boards.values()).size).toBe(boards.size);
  }, 120_000);
});

describe('verge ladders follow their problem’s solution', () => {
  function vergeLadder(pluginId: string) {
    const seed = authoringProblemDojoSeed(pluginId);
    expect(seed, pluginId).toBeDefined();
    return buildBoundarySearchArcadeLevels(problemArcadeSpecFromSeed(seed!));
  }

  it('plays Find Right Interval as the first start at or after the end', () => {
    const levels = vergeLadder('imp-50-find-right-interval');
    expect([...new Set(levels.map((level) => level.law))]).toEqual(['atLeast']);
    const edge = levels[1]!;
    const present = levels[2]!;
    const none = levels[3]!;
    expect(vergeBoundary(edge), edge.id).toBe(edge.cards.length - 1);
    // `≥` is inclusive: the start that sits exactly on the end is the answer.
    expect(vergeBoundary(present), present.id).toBe(present.cards.indexOf(present.key));
    // An end past every start has no right interval.
    expect(vergeBoundary(none), none.id).toBeNull();
    expect(simulateBoundarySearch(none).state.verdict).toBe('none');
    expect(VERGE_LAWS.atLeast.noneMeaning).toContain('return -1');
    expect(levels[0]!.objective).toMatch(/^Find the right interval for end \d+: the first start ≥/);
  });

  it('wraps Find Smallest Letter Greater Than Target around to the first letter', () => {
    const levels = vergeLadder('imp-48-find-smallest-letter-greater-than-target');
    expect([...new Set(levels.map((level) => level.law))]).toEqual(['greater']);
    const none = levels[3]!;
    expect(vergeBoundary(none), none.id).toBeNull();
    expect(simulateBoundarySearch(none).state.verdict).toBe('none');
    expect(none.lesson).toContain('the letters wrap around and the answer is the first letter');
    expect(VERGE_LAWS.greater.noneMeaning).toContain('return the first letter');
    expect(VERGE_LAWS.greater.noneMeaning).not.toContain('-1');
  });
});

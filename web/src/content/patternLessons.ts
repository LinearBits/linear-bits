import patternReference from '@linearbits/course-algorithms/pattern-reference';
import { PATTERN_LESSON_LANGUAGE_PORTS } from './patternLessonLanguagePorts';

interface PatternLessonResource {
  label: string;
  href: string;
}

interface PatternLessonImplementation {
  title: string;
  summary: string;
  lang: string;
  code: string;
}

interface PatternLessonDesign {
  id: string;
  title: string;
  note: string;
  spec: {
    nodes: {
      id: string;
      label: string;
      accent: 'blue' | 'violet' | 'mint' | 'amber' | 'pink';
      x: number;
      y: number;
      meta?: string;
    }[];
    edges: [string, string][];
  };
}

export interface PatternLesson {
  id: string;
  title: string;
  oneLine: string;
  idea: string;
  whenToUse: string;
  complexity: string;
  patterns: string[];
  pitfalls: string[];
  /** Core loop or recursion invariant that proves each transition stays sound. */
  invariant?: string;
  /** High-signal boundary inputs to dry-run before submitting. */
  boundaryChecks?: readonly string[];
  implementations: PatternLessonImplementation[];
  links: PatternLessonResource[];
  designs: PatternLessonDesign[];
}

const PATTERN_LESSON_ENRICHMENTS: Readonly<
  Record<
    string,
    {
      invariant: string;
      boundaryChecks: readonly string[];
      extraPitfall?: string;
    }
  >
> = {
  bfs: {
    invariant:
      'Every node in the queue at distance d is processed before any node at distance d + 1, and each node enters the queue at most once.',
    boundaryChecks: ['Start equals target (0 steps)', 'Disconnected target', 'Cycle back to start'],
    extraPitfall:
      'Deferring visited-marking until dequeue duplicates frontier nodes in dense grids.',
  },
  dfs: {
    invariant:
      'The active call stack holds the current root-to-node path, and any node in `visited` has had its reachable component explored.',
    boundaryChecks: ['Single-node graph', 'Deep chain (recursion depth)', 'Self-loop edge'],
    extraPitfall:
      'Forgetting to distinguish active-path ancestors from finished nodes during directed cycle checks.',
  },
  '2-coloring': {
    invariant:
      'Every traversed edge connects nodes of opposite colors (0 and 1); an edge between two same-colored nodes witnesses an odd cycle.',
    boundaryChecks: ['Multiple disconnected components', 'Isolated vertices', 'Even vs odd ring'],
    extraPitfall:
      'Starting coloring from only node 0 misses odd cycles in disconnected components.',
  },
  'binary-search': {
    invariant:
      'The first `true` index of the monotonic predicate always stays inside the active search interval.',
    boundaryChecks: [
      'Two-element range [lo, hi]',
      'Target outside array bounds',
      'All duplicate values',
    ],
    extraPitfall: 'Setting `lo = mid` with floor division stalls forever when `hi == lo + 1`.',
  },
  'two-pointers': {
    invariant:
      'No valid pair can use an index already stepped past by `left` or `right` under the sorted or monotonic ordering.',
    boundaryChecks: [
      'Length 0 or 1 input',
      'All identical elements',
      'Negative numbers with positive target',
    ],
    extraPitfall:
      'Advancing both pointers simultaneously when only one side can improve the objective.',
  },
  'sliding-window': {
    invariant:
      'After the inner `while` loop finishes, the active slice `s[left..right]` satisfies the window validity constraint.',
    boundaryChecks: [
      'Window size k == n',
      'No valid window exists',
      'Repeated character at left boundary',
    ],
    extraPitfall:
      'Updating the best answer before restoring the window invariant after a right-side expansion.',
  },
  sorting: {
    invariant:
      'After sorting, equal or adjacent keys sit contiguously so local neighbor checks replace all-pairs comparisons.',
    boundaryChecks: ['Already sorted input', 'Reverse-sorted input', 'Many duplicate keys'],
    extraPitfall: 'Mutating the caller’s array in place when original indices are still needed.',
  },
  dp: {
    invariant:
      'Every state `dp[s]` is evaluated only after all smaller dependency states in the DAG have been finalized.',
    boundaryChecks: [
      'n = 0 and n = 1 base cases',
      'Unreachable state sentinel (Infinity vs -1)',
      '0-weight or 0-cost transitions',
    ],
    extraPitfall:
      'Reusing an item multiple times in 0/1 knapsack by iterating capacity forward instead of backward.',
  },
  greedy: {
    invariant:
      'There exists an optimal global solution that extends the greedy prefix chosen so far (the exchange argument).',
    boundaryChecks: [
      'Ties on primary sort key',
      'Nested intervals [1,10] vs [2,3],[4,5]',
      'Negative weights where greedy fails',
    ],
    extraPitfall:
      'Sorting intervals by start time instead of end time when maximizing non-overlapping count.',
  },
  backtracking: {
    invariant:
      'On return from any recursive call, the partial state and used-set are restored byte-for-byte to their pre-call values.',
    boundaryChecks: [
      'Empty choice set',
      'Duplicate candidates requiring skip-after-sort',
      'Max-depth leaf harvest',
    ],
    extraPitfall:
      'Pushing a mutable `path` reference into `results` without cloning (`[...path]`).',
  },
  'union-find': {
    invariant:
      'Each disjoint set forms a rooted tree where `find(x)` returns the unique representative of `x`’s connected component.',
    boundaryChecks: [
      'Redundant edge within same component',
      '1-indexed vs 0-indexed node ids',
      'Isolated nodes never unioned',
    ],
    extraPitfall: 'Comparing `parent[x] === parent[y]` directly instead of `find(x) === find(y)`.',
  },
  mst: {
    invariant:
      'Every accepted lightest cut edge belongs to some minimum spanning forest of the graph.',
    boundaryChecks: [
      'Disconnected graph (< n - 1 edges)',
      'Parallel edges with different weights',
      'Single vertex (0 edges)',
    ],
    extraPitfall:
      'Returning a total cost without verifying that `edgesUsed === n - 1` on disconnected inputs.',
  },
  dijkstra: {
    invariant:
      'The first time a node is popped with `d === dist[u]`, `dist[u]` is its final shortest distance from the source.',
    boundaryChecks: [
      'Stale heap entries (`d > dist[u]`)',
      'Unreachable destination',
      'Zero-weight edges',
    ],
    extraPitfall:
      'Applying Dijkstra to graphs with negative edge weights where settled distances can still drop.',
  },
  'topological-sort': {
    invariant:
      'A node enters the output order only after every incoming prerequisite edge has been removed (`inDegree === 0`).',
    boundaryChecks: [
      'Cycle present (`order.length < n`)',
      'Multiple 0-indegree roots',
      'Duplicate prerequisite pairs',
    ],
    extraPitfall: 'Incrementing `inDegree` of the prerequisite instead of the dependent course.',
  },
  'cycle-detection': {
    invariant:
      'In Floyd tortoise-and-hare, if a cycle of length L exists, the fast pointer gains 1 step per turn inside the cycle until they meet.',
    boundaryChecks: [
      'Empty list or single node with no cycle',
      'Self-loop at head',
      'Two-node cycle',
    ],
    extraPitfall: 'Checking `fast.next` without first checking `fast !== null`.',
  },
};

function normalize(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .replace(/-+$/, '');
}

const PATTERN_LESSONS = patternReference.lessons as unknown as readonly PatternLesson[];

const SUPPORTED_PATTERN_LESSONS: PatternLesson[] = PATTERN_LESSONS.map((lesson) => {
  const enrichment = PATTERN_LESSON_ENRICHMENTS[lesson.id];
  const pitfalls =
    enrichment?.extraPitfall && !lesson.pitfalls.includes(enrichment.extraPitfall)
      ? [...lesson.pitfalls, enrichment.extraPitfall]
      : lesson.pitfalls;
  return {
    ...lesson,
    ...(enrichment
      ? {
          invariant: enrichment.invariant,
          boundaryChecks: enrichment.boundaryChecks,
        }
      : {}),
    pitfalls,
    implementations: [
      ...lesson.implementations,
      ...(PATTERN_LESSON_LANGUAGE_PORTS[lesson.id] ?? []),
    ],
  };
});

const LESSON_BY_NORMALIZED_ID = new Map(
  SUPPORTED_PATTERN_LESSONS.map((lesson) => [normalize(lesson.id), lesson] as const),
);

export function normalizePatternLessonId(raw: string): string {
  return normalize(raw);
}

export function getPatternLesson(id: string): PatternLesson | undefined {
  return LESSON_BY_NORMALIZED_ID.get(normalize(id));
}

export function allPatternLessons(): readonly PatternLesson[] {
  return SUPPORTED_PATTERN_LESSONS;
}

export const PATTERN_MEMORY_SCENE_IDS = [
  'pattern-two-pointers',
  'pattern-sliding-window',
  'pattern-prefix-sum',
  'pattern-hash-map',
  'pattern-sorting',
  'pattern-binary-search',
  'pattern-monotonic-stack',
  'pattern-intervals',
  'pattern-heap-top-k',
  'pattern-cycle-detection',
  'pattern-linked-list-reversal',
  'pattern-trie',
  'pattern-bit-manipulation',
  'pattern-bfs',
  'pattern-dfs',
  'pattern-2-coloring',
  'pattern-topological-sort',
  'pattern-union-find',
  'pattern-mst',
  'pattern-dijkstra',
  'pattern-greedy',
  'pattern-backtracking',
  'pattern-dp',
  'pattern-divide-and-conquer',
] as const;

export const DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID = 'pattern-directed-cycle-detection' as const;

type PatternCourseMemorySceneId = (typeof PATTERN_MEMORY_SCENE_IDS)[number];
export type PatternMemorySceneId =
  | PatternCourseMemorySceneId
  | typeof DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID;

/** Canvas playbooks predate the `pattern-*` course ids and are not always semantic aliases. */
export const CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID = {
  bfs: 'pattern-bfs',
  dfs: 'pattern-dfs',
  '2-coloring': 'pattern-2-coloring',
  'binary-search': 'pattern-binary-search',
  'two-pointers': 'pattern-two-pointers',
  'sliding-window': 'pattern-sliding-window',
  sorting: 'pattern-sorting',
  dp: 'pattern-dp',
  greedy: 'pattern-greedy',
  backtracking: 'pattern-backtracking',
  'union-find': 'pattern-union-find',
  mst: 'pattern-mst',
  dijkstra: 'pattern-dijkstra',
  'topological-sort': 'pattern-topological-sort',
  'cycle-detection': DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID,
} as const satisfies Readonly<Record<string, PatternMemorySceneId>>;

type CanvasPatternLessonId = keyof typeof CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID;

export type PatternMemoryScene = {
  id: PatternMemorySceneId;
  ordinal: number;
  title: string;
  sceneName: string;
  room: string;
  anchor: string;
  mechanism: string;
  recall: string;
  recognition: string;
  invariant: string;
  moves: readonly [string, string, string];
  pitfall: string;
  complexity: string;
  accent: 'cyan' | 'violet' | 'amber' | 'blue' | 'mint' | 'pink';
};

export const PATTERN_MEMORY_SCENES = [
  {
    id: 'pattern-two-pointers',
    ordinal: 1,
    title: 'Two Pointers',
    sceneName: 'Meet in the Middle',
    room: 'Array Motion',
    anchor: 'H and Ness on opposing pointer tracks',
    mechanism: 'H and Ness sweep inward from opposite ends until the target pair meets.',
    recall: 'Read the result, then move only the side that can correct it.',
    recognition: 'Pairs, palindromes, partitions, and ordered scans.',
    invariant: 'Every discarded outer pair is impossible; any solution remains between the hands.',
    moves: ['Place one hand at each end.', 'Move left for too small.', 'Move right for too large.'],
    pitfall: 'Pointer direction is not justified when the input lacks order.',
    complexity: 'O(n) time · O(1) space',
    accent: 'amber',
  },
  {
    id: 'pattern-sliding-window',
    ordinal: 2,
    title: 'Sliding Window',
    sceneName: 'One Out, One In',
    room: 'Array Motion',
    anchor: 'Tya inside a moving window frame',
    mechanism: 'Tya shifts one glowing frame as an old value exits and a new value enters.',
    recall: 'Extend to learn; shrink to repair the invariant.',
    recognition: 'Contiguous ranges, substrings, and bounded running state.',
    invariant: 'After shrinking, the current window satisfies the required constraint.',
    moves: ['Extend the right edge.', 'Update the window state.', 'Shrink left until valid.'],
    pitfall: 'Shrinking only once can leave a variable window invalid.',
    complexity: 'O(n) time · O(k) space',
    accent: 'cyan',
  },
  {
    id: 'pattern-prefix-sum',
    ordinal: 3,
    title: 'Prefix Sum',
    sceneName: 'Pour Once, Answer Forever',
    room: 'Array Motion',
    anchor: 'Ben beside a tower of cumulative totals',
    mechanism: 'Each glowing level remembers everything poured into the levels before it.',
    recall: 'A range total is the later memory minus the memory before the range.',
    recognition: 'Repeated range totals and cumulative-difference queries.',
    invariant: 'prefix[i] equals the aggregate of exactly the first i values.',
    moves: [
      'Start with an empty zero jar.',
      'Accumulate each next value.',
      'Subtract the two boundary jars.',
    ],
    pitfall: 'Without a leading zero, range boundaries invite off-by-one errors.',
    complexity: 'O(n) prep · O(1) query',
    accent: 'amber',
  },
  {
    id: 'pattern-hash-map',
    ordinal: 4,
    title: 'Hash Map',
    sceneName: 'One Hop, Zero Searching',
    room: 'Array Motion',
    anchor: 'Dex linking a key directly to one vault',
    mechanism: 'Dex sends a key straight to its matching compartment without scanning the room.',
    recall: 'Trade memory for a direct lookup of what has already appeared.',
    recognition: 'Counts, complements, membership, and grouping.',
    invariant: 'The map exactly summarizes the processed prefix by key.',
    moves: [
      'Name the lookup key.',
      'Read the matching compartment.',
      'Insert or update its record.',
    ],
    pitfall: 'Updating before a complement check can match an item with itself.',
    complexity: 'O(1) average lookup · O(n) space',
    accent: 'pink',
  },
  {
    id: 'pattern-sorting',
    ordinal: 5,
    title: 'Sort, Then Solve',
    sceneName: 'The Vault Opens for Order',
    room: 'Ordering Forge',
    anchor: 'Ben ordering donuts on a conveyor',
    mechanism: 'A chaotic conveyor unlocks only after Ben places every donut in useful order.',
    recall: 'Pay O(n log n) once to unlock a simpler scan.',
    recognition: 'Order reveals duplicates, intervals, pairs, and adjacency.',
    invariant: 'The processed prefix remains resolved in sorted order.',
    moves: ['Choose the useful sort key.', 'Arrange every candidate.', 'Solve with a linear scan.'],
    pitfall: 'Sorting can erase original positions unless they are carried along.',
    complexity: 'O(n log n) time',
    accent: 'violet',
  },
  {
    id: 'pattern-binary-search',
    ordinal: 6,
    title: 'Binary Search',
    sceneName: 'Halve It Every Time',
    room: 'Ordering Forge',
    anchor: 'H bisecting a numbered search range',
    mechanism: 'H spotlights the middle value while one impossible half goes dark.',
    recall: 'Search for a monotonic boundary, not only an exact value.',
    recognition: 'Sorted collections and monotonic answer spaces.',
    invariant: 'If an answer exists, it remains inside the active search interval.',
    moves: ['Define bounds and predicate.', 'Inspect the middle.', 'Discard one impossible half.'],
    pitfall: 'Mixing closed and half-open bounds causes stalls and missed answers.',
    complexity: 'O(log n) time · O(1) space',
    accent: 'blue',
  },
  {
    id: 'pattern-monotonic-stack',
    ordinal: 7,
    title: 'Monotonic Stack',
    sceneName: 'Eat the Bigger, Keep Climbing',
    room: 'Ordering Forge',
    anchor: 'Gigabyte enforcing a rising stack',
    mechanism: 'Gigabyte removes every blocker until the remaining stack climbs in order.',
    recall: 'Each item enters and leaves the stack at most once.',
    recognition: 'Next greater or smaller values, spans, and histogram bounds.',
    invariant: 'Stack entries stay monotonic and unresolved by everything scanned so far.',
    moves: ['Scan the next item.', 'Pop while order breaks.', 'Push the unresolved item.'],
    pitfall: 'Store indices when distance or boundary position matters.',
    complexity: 'O(n) amortized time · O(n) space',
    accent: 'mint',
  },
  {
    id: 'pattern-intervals',
    ordinal: 8,
    title: 'Merge Intervals',
    sceneName: 'Overlaps Fuse, Gaps Stay',
    room: 'Ordering Forge',
    anchor: 'Link fusing overlapping interval tracks',
    mechanism: 'Link welds overlapping tracks into one span while every true gap stays open.',
    recall: 'Sort by start, then compare with the last merged end.',
    recognition: 'Schedules, ranges, reservations, and coverage.',
    invariant: 'The output is disjoint and exactly covers every processed interval.',
    moves: ['Sort ribbons by start.', 'Extend the last overlap.', 'Start a new strip on a gap.'],
    pitfall: 'Decide explicitly whether touching endpoints count as overlap.',
    complexity: 'O(n log n) time · O(n) space',
    accent: 'pink',
  },
  {
    id: 'pattern-heap-top-k',
    ordinal: 9,
    title: 'Top K',
    sceneName: 'Guard the Weakest Throne',
    room: 'Structure Conservatory',
    anchor: 'Bruno guarding a top-K heap podium',
    mechanism:
      'Bruno keeps only K winners and evicts the weakest throne whenever a stronger one arrives.',
    recall: 'Keep a min-heap of the winners seen so far.',
    recognition: 'Largest, smallest, or most frequent K items.',
    invariant: 'The heap holds the best min(k, seen) candidates processed so far.',
    moves: ['Add the next contender.', 'Evict the weakest excess.', 'Read the final K winners.'],
    pitfall: 'Use the heap whose root exposes the candidate to evict.',
    complexity: 'O(n log k) time · O(k) space',
    accent: 'amber',
  },
  {
    id: 'pattern-cycle-detection',
    ordinal: 10,
    title: 'Fast & Slow Pointers',
    sceneName: 'The Loop Trap',
    room: 'Structure Conservatory',
    anchor: 'Dash and Buffer racing around a cycle',
    mechanism: 'Dash laps Buffer on the glowing loop, making the hidden cycle undeniable.',
    recall: 'Different speeds expose a cycle or reveal the middle.',
    recognition: 'Linked-list cycles, midpoints, and repeated transforms.',
    invariant: 'Both pointers follow one successor chain at a fixed speed ratio.',
    moves: ['Advance slow by one.', 'Advance fast by two.', 'Stop at null or a meeting.'],
    pitfall: 'Check fast and fast.next before taking the double step.',
    complexity: 'O(n) time · O(1) space',
    accent: 'amber',
  },
  {
    id: 'pattern-linked-list-reversal',
    ordinal: 11,
    title: 'Reverse a Linked List',
    sceneName: 'Save Next, Then Flip',
    room: 'Structure Conservatory',
    anchor: 'Link reversing a glowing node chain',
    mechanism: 'Link saves the next node, then turns each arrow toward the node behind it.',
    recall: 'Save next before redirecting current.next.',
    recognition: 'In-place linked-list transformations and segment reversal.',
    invariant: 'prev heads a reversed prefix while current heads the untouched suffix.',
    moves: ['Save the next bead.', 'Reverse the current clasp.', 'Advance prev and current.'],
    pitfall: 'Flipping the link before saving next loses the untouched suffix.',
    complexity: 'O(n) time · O(1) space',
    accent: 'pink',
  },
  {
    id: 'pattern-trie',
    ordinal: 12,
    title: 'Trie',
    sceneName: 'One Address per Leaf',
    room: 'Structure Conservatory',
    anchor: 'Professor Quest following root-to-leaf paths',
    mechanism:
      'Professor Quest follows shared branches from the root until one exact word path ends.',
    recall: 'Prefixes share a trunk; complete words receive an ending marker.',
    recognition: 'Prefix lookup, dictionaries, and autocomplete.',
    invariant: 'The path from the root spells exactly the prefix consumed so far.',
    moves: ['Begin at the root.', 'Follow or grow each letter.', 'Mark the terminal branch.'],
    pitfall: 'A valid prefix is not a complete word without an end marker.',
    complexity: 'O(L) per operation · O(total characters) space',
    accent: 'mint',
  },
  {
    id: 'pattern-bit-manipulation',
    ordinal: 13,
    title: 'Bit Manipulation',
    sceneName: 'The XOR Cancel',
    room: 'State & Traversal',
    anchor: 'Bitty canceling paired binary switches',
    mechanism: 'Bitty XORs matching bits away until the one unpaired state remains.',
    recall: 'Name what one bit means before choosing the operator.',
    recognition: 'Masks, parity, compact state, and powers of two.',
    invariant: 'The mask changes only the intended bit positions.',
    moves: ['Assign meaning to each bit.', 'Build the mask.', 'Test, set, clear, or toggle.'],
    pitfall: 'Parenthesize bit expressions and account for signed shifts.',
    complexity: 'O(1) per machine word',
    accent: 'blue',
  },
  {
    id: 'pattern-bfs',
    ordinal: 14,
    title: 'Breadth-First Search',
    sceneName: 'The Ripple Wins',
    room: 'State & Traversal',
    anchor: 'Gigabyte expanding traversal rings',
    mechanism:
      'Gigabyte opens every node in the nearest ring before the ripple reaches the next layer.',
    recall: 'Queue the frontier; first arrival is shortest in an unweighted graph.',
    recognition: 'Levels, nearest targets, and unweighted shortest paths.',
    invariant: 'The queue holds vertices in nondecreasing discovery distance.',
    moves: [
      'Enqueue and mark the source.',
      'Open the oldest doorway.',
      'Enqueue each unseen neighbor.',
    ],
    pitfall: 'Mark on enqueue, not dequeue, to prevent duplicate work.',
    complexity: 'O(V + E) time · O(V) space',
    accent: 'cyan',
  },
  {
    id: 'pattern-dfs',
    ordinal: 15,
    title: 'Depth-First Search',
    sceneName: 'Dead Ends Are the Map',
    room: 'State & Traversal',
    anchor: 'Professor Quest tracing one path to its dead end',
    mechanism:
      'Professor Quest follows one luminous route to its end, then rewinds to the last branch.',
    recall: 'Go deep, mark visited, and backtrack.',
    recognition: 'Components, reachability, trees, and exhaustive paths.',
    invariant: 'The stack traces the active path and visited nodes are never re-entered.',
    moves: [
      'Mark the current room.',
      'Descend into one unseen door.',
      'Backtrack when no door remains.',
    ],
    pitfall: 'Deep recursion can overflow; use an explicit stack when needed.',
    complexity: 'O(V + E) time · O(V) space',
    accent: 'violet',
  },
  {
    id: 'pattern-2-coloring',
    ordinal: 16,
    title: 'Graph Coloring',
    sceneName: 'Neighbors Never Match',
    room: 'State & Traversal',
    anchor: 'Tya painting neighboring panels differently',
    mechanism: 'Tya alternates colors across every edge and exposes any same-color conflict.',
    recall: 'Alternate colors; one conflict proves the graph is not bipartite.',
    recognition: 'Bipartite checks and two-group constraints.',
    invariant: 'Every explored edge connects vertices with opposite colors.',
    moves: [
      'Seed an uncolored component.',
      'Paint each neighbor opposite.',
      'Reject any same-color edge.',
    ],
    pitfall: 'Restart from every uncolored vertex in a disconnected graph.',
    complexity: 'O(V + E) time · O(V) space',
    accent: 'pink',
  },
  {
    id: 'pattern-topological-sort',
    ordinal: 17,
    title: 'Topological Sort',
    sceneName: 'Unlock in Order',
    room: 'Network Foundry',
    anchor: 'Leo unlocking dependencies in order',
    mechanism: 'Leo advances each tile only after every prerequisite behind it has cleared.',
    recall: 'Process zero-indegree nodes or reverse DFS finish order.',
    recognition: 'Dependencies, course schedules, and build systems.',
    invariant: 'Every emitted node has all prerequisites emitted before it.',
    moves: ['Count every prerequisite.', 'Queue all zero counts.', 'Emit, decrement, and unlock.'],
    pitfall: 'Fewer than V emitted nodes means a dependency cycle exists.',
    complexity: 'O(V + E) time · O(V) space',
    accent: 'amber',
  },
  {
    id: 'pattern-union-find',
    ordinal: 18,
    title: 'Union–Find',
    sceneName: 'Crown Under Crown',
    room: 'Network Foundry',
    anchor: 'Bruno joining components beneath one root',
    mechanism:
      'Bruno links separate groups under one crowned representative and compresses the path upward.',
    recall: 'Compress paths; attach the smaller tree to the larger.',
    recognition: 'Dynamic connectivity, grouping, and cycle detection.',
    invariant: 'Two items are connected exactly when their representatives match.',
    moves: ['Give each socket a parent.', 'Find and compress each root.', 'Union roots by size.'],
    pitfall: 'Union representatives, not the raw input nodes.',
    complexity: 'O(α(n)) amortized · O(n) space',
    accent: 'mint',
  },
  {
    id: 'pattern-mst',
    ordinal: 19,
    title: 'Minimum Spanning Tree',
    sceneName: 'Cut the Loop',
    room: 'Network Foundry',
    anchor: 'Link cutting the cycle from a minimum tree',
    mechanism:
      'Link connects every node with the cheapest safe chains and cuts every redundant loop.',
    recall: 'Choose the cheapest safe edge or grow the cheapest frontier.',
    recognition: 'Minimum-cost connectivity in a weighted undirected graph.',
    invariant: 'Chosen edges form an acyclic forest extendable to a minimum tree.',
    moves: ['Order edges by cost.', 'Take the cheapest safe edge.', 'Stop after V − 1 joins.'],
    pitfall: 'An MST minimizes total network cost, not source-to-node distance.',
    complexity: 'O(E log V) time · O(V) space',
    accent: 'mint',
  },
  {
    id: 'pattern-dijkstra',
    ordinal: 20,
    title: 'Dijkstra',
    sceneName: 'Cheapest Total Wins',
    room: 'Network Foundry',
    anchor: 'Dash following the cheapest cumulative route',
    mechanism: 'Dash locks the cheapest unsettled route, then improves every road leaving it.',
    recall: 'A min-heap is correct only when every edge weight is non-negative.',
    recognition: 'Weighted shortest paths without negative edges.',
    invariant: 'A freshly popped minimum distance is final under non-negative weights.',
    moves: ['Set source to zero.', 'Pop the freshest minimum.', 'Relax and requeue improvements.'],
    pitfall: 'Negative weights break finalization; stale heap entries need skipping.',
    complexity: 'O((V + E) log V) time · O(V) space',
    accent: 'blue',
  },
  {
    id: 'pattern-greedy',
    ordinal: 21,
    title: 'Greedy Choice',
    sceneName: 'The Biggest Donut First',
    room: 'Strategy Sanctum',
    anchor: 'Ben choosing the biggest available donut',
    mechanism: 'Ben grabs the best available donut now and the one-way gate commits the choice.',
    recall: 'Prove the local choice can be exchanged into an optimal answer.',
    recognition: 'Intervals, canonical choices, and exchange arguments.',
    invariant: 'The chosen prefix can still extend to a globally optimal solution.',
    moves: [
      'Define the local priority.',
      'Consider choices in that order.',
      'Commit only when safe.',
    ],
    pitfall: 'A plausible local rule is not greedy proof.',
    complexity: 'Usually O(n log n) time',
    accent: 'amber',
  },
  {
    id: 'pattern-backtracking',
    ordinal: 22,
    title: 'Backtracking',
    sceneName: 'Erase and Retry',
    room: 'Strategy Sanctum',
    anchor: 'Ness rewinding a failed branch',
    mechanism: 'Ness restores every changed clue after a dead end, then tries the next door.',
    recall: 'Choose, recurse, unchoose—and prune impossible branches early.',
    recognition: 'Permutations, combinations, boards, and constraint search.',
    invariant: 'The partial state is valid and restored before exploring each sibling.',
    moves: ['Choose one candidate.', 'Recurse if still feasible.', 'Undo the choice exactly.'],
    pitfall: 'Leaked mutable state silently corrupts neighboring branches.',
    complexity: 'Problem-dependent exponential time',
    accent: 'violet',
  },
  {
    id: 'pattern-dp',
    ordinal: 23,
    title: 'Dynamic Programming',
    sceneName: 'Solve Once, Reuse Forever',
    room: 'Strategy Sanctum',
    anchor: 'Leo reusing solved subproblems',
    mechanism: 'Leo stores each solved module once, then reuses it to assemble the final answer.',
    recall: 'Name the state, recurrence, base case, and evaluation order.',
    recognition: 'Overlapping subproblems with optimal substructure.',
    invariant: 'Each stored state has one precise meaning and all dependencies are ready.',
    moves: [
      'Define state and base cases.',
      'Write the transition.',
      'Evaluate in dependency order.',
    ],
    pitfall: 'A vague state definition creates missing dimensions and wrong transitions.',
    complexity: 'States × transition work time · O(states) space',
    accent: 'pink',
  },
  {
    id: 'pattern-divide-and-conquer',
    ordinal: 24,
    title: 'Divide & Conquer',
    sceneName: 'Split, Solve, Merge',
    room: 'Strategy Sanctum',
    anchor: 'Dex splitting and recombining a crystal problem',
    mechanism:
      'Dex divides one crystal problem, solves the smaller pieces, then merges them into one answer.',
    recall: 'Independent subproblems split, recurse, and combine.',
    recognition: 'Merge sort, partitioning, geometry, and recursive decomposition.',
    invariant: 'Subproblems cover the original input and combine into its full solution.',
    moves: ['Stop at the base case.', 'Split and solve each piece.', 'Combine the solved pieces.'],
    pitfall: 'Heavy overlap signals memoization; expensive slicing can erase the gain.',
    complexity: 'Often O(n log n) time · O(log n) stack',
    accent: 'amber',
  },
] as const satisfies readonly PatternMemoryScene[];

/**
 * Canvas-only scenes stay outside the canonical course array so its 24-scene
 * ordering and course-bijection contract remain stable.
 */
export const CANVAS_ONLY_PATTERN_MEMORY_SCENES = [
  {
    id: DIRECTED_CYCLE_PATTERN_MEMORY_SCENE_ID,
    ordinal: 15,
    title: 'Directed Graph Cycle Detection',
    sceneName: 'The Back-Edge Alarm',
    room: 'State & Traversal',
    anchor: 'Three state lanterns and a returning thread',
    mechanism:
      'The violet thread follows the active path; a loop back to its glowing lantern triggers the alarm.',
    recall: 'An edge into gray reaches the active DFS path and proves a directed cycle.',
    recognition: 'Dependency graphs, build plans, lock graphs, and directed prerequisites.',
    invariant:
      'Gray vertices are exactly the active recursion stack; black vertices are completely explored.',
    moves: [
      'Paint the entered vertex gray.',
      'Explore each outgoing edge and alarm on gray.',
      'Paint the vertex black after every edge clears.',
    ],
    pitfall: 'A visited-only set cannot distinguish a harmless cross edge from a back edge.',
    complexity: 'O(V + E) time · O(V) space',
    accent: 'pink',
  },
] as const satisfies readonly PatternMemoryScene[];

export const PATTERN_MEMORY_SCENE_BY_ID = Object.freeze(
  Object.fromEntries(
    [...PATTERN_MEMORY_SCENES, ...CANVAS_ONLY_PATTERN_MEMORY_SCENES].map((scene) => [
      scene.id,
      scene,
    ]),
  ),
) as Readonly<Record<PatternMemorySceneId, PatternMemoryScene>>;

function normalizePatternMemorySceneId(id: string): string {
  return id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function resolvePatternMemorySceneId(id: string): PatternMemorySceneId | undefined {
  const normalized = normalizePatternMemorySceneId(id);
  if (Object.prototype.hasOwnProperty.call(PATTERN_MEMORY_SCENE_BY_ID, normalized)) {
    return normalized as PatternMemorySceneId;
  }
  return CANVAS_PATTERN_MEMORY_SCENE_ID_BY_LESSON_ID[normalized as CanvasPatternLessonId];
}

export function getPatternMemoryScene(id: string): PatternMemoryScene | undefined {
  const sceneId = resolvePatternMemorySceneId(id);
  return sceneId ? PATTERN_MEMORY_SCENE_BY_ID[sceneId] : undefined;
}

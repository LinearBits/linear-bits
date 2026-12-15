/**
 * Authored question bank for the placement diagnostic.
 *
 * Nine questions, one per track, deliberately small: this exists to pick a
 * *starting point* for a cold-start learner, not to grade them. One question per
 * track cannot support a claim about mastery, and the surface says so — see
 * `@/surfaces/learning/learn/diagnostic`.
 *
 * `track` ids are browse-taxonomy category ids (src/content/taxonomy.data.ts), so
 * a result can be resolved straight to a course group and its first problem.
 */

type DiagnosticTier = 'core' | 'advanced';

export interface DiagnosticQuestion {
  id: string;
  /** Browse-taxonomy category id this question probes. */
  track: string;
  /** Human label for the track, so a result reads without a catalog lookup. */
  trackLabel: string;
  tier: DiagnosticTier;
  prompt: string;
  /**
   * Stored order. The panel shuffles these per attempt, and the stored answer
   * positions are spread so an unshuffled reader cannot learn "it's always B".
   * Persisted answers are indices into this order: reordering a question's
   * choices needs a migration in the diagnostic store.
   */
  choices: readonly string[];
  /** Index into `choices`. */
  answer: number;
  /** Shown after answering — a diagnostic the learner learns nothing from is a test, not a tool. */
  why: string;
}

/** Curriculum order; the recommendation walks this list to find the earliest gap. */
export const DIAGNOSTIC_TRACK_ORDER: readonly string[] = [
  'arrays',
  'hash-maps',
  'sliding-window',
  'binary-search',
  'stacks-queues',
  'trees',
  'heaps',
  'graphs',
  'dynamic-programming',
];

export const DIAGNOSTIC_QUESTIONS: readonly DiagnosticQuestion[] = [
  {
    id: 'diag-arrays-dedupe',
    track: 'arrays',
    trackLabel: 'Arrays',
    tier: 'core',
    prompt:
      'You must remove duplicates from an unsorted array of n integers and keep the original order. Which approach is fastest?',
    choices: [
      'Sort the array first, then walk it once',
      'For each element, scan everything before it',
      'Walk once, keeping a hash set of the values already seen',
      'Reverse the array, then compare neighbors',
    ],
    answer: 2,
    why: 'One pass plus a hash set is O(n) time and preserves order. Sorting costs O(n log n) and destroys the original order; the pairwise scan is O(n²).',
  },
  {
    id: 'diag-hash-maps-o1',
    track: 'hash-maps',
    trackLabel: 'Hash maps',
    tier: 'core',
    prompt: 'A hash-map lookup is described as O(1). What does that actually promise?',
    choices: [
      'Every lookup takes the same number of CPU cycles',
      'Lookups never allocate memory',
      'The map stays sorted by key',
      'Average-case constant time — a poor hash or adversarial keys can degrade it',
    ],
    answer: 3,
    why: 'O(1) here is an average-case bound. Collisions are the whole story: with a bad hash function or crafted keys, one bucket can degrade into a linear scan.',
  },
  {
    id: 'diag-sliding-window-cost',
    track: 'sliding-window',
    trackLabel: 'Sliding window',
    tier: 'core',
    prompt:
      'Longest substring without repeating characters, solved with a left and a right pointer over a string of length n. What does it cost?',
    choices: [
      'O(n) — each pointer only moves forward, so together they move at most 2n times',
      'O(n²) — the left pointer restarts inside the outer loop',
      'O(n log n) — the window has to be re-sorted as it moves',
      'O(n · k) where k is the alphabet size',
    ],
    answer: 0,
    why: 'Left and right each advance at most n times across the whole run and never rewind, so the total work is linear even though the code reads as nested loops.',
  },
  {
    id: 'diag-binary-search-midpoint',
    track: 'binary-search',
    trackLabel: 'Binary search',
    tier: 'core',
    prompt:
      'Binary search is often written with `mid = lo + (hi - lo) / 2` instead of `mid = (lo + hi) / 2`. Which bug does that prevent?',
    choices: [
      'An infinite loop when lo equals hi',
      'Integer overflow when lo and hi are both large',
      'Skipping the first element of the range',
      'A wrong answer when the array holds duplicates',
    ],
    answer: 1,
    why: '`lo + hi` can overflow a fixed-width integer before the division ever happens. `lo + (hi - lo) / 2` reaches the same midpoint without forming the large sum.',
  },
  {
    id: 'diag-stacks-monotonic',
    track: 'stacks-queues',
    trackLabel: 'Stacks & queues',
    tier: 'core',
    prompt: 'Which problem is the natural fit for a monotonic stack?',
    choices: [
      'Finding the next greater element for every position in an array',
      'Finding the k largest elements of a stream',
      'Checking whether two strings are anagrams',
      'Finding the shortest path in an unweighted graph',
    ],
    answer: 0,
    why: 'A monotonic stack answers "next greater element" for all n positions in O(n) total, because each index is pushed and popped at most once. The others want a heap, character counting, and BFS respectively.',
  },
  {
    id: 'diag-trees-inorder',
    track: 'trees',
    trackLabel: 'Trees',
    tier: 'core',
    prompt:
      'You need the values of a binary search tree in ascending order. Which traversal gives them directly?',
    choices: ['Pre-order', 'In-order', 'Post-order', 'Level-order'],
    answer: 1,
    why: 'In-order visits left subtree, then node, then right subtree — which is exactly ascending order for a BST. The others are valid traversals but produce a different order.',
  },
  {
    id: 'diag-heaps-top-k',
    track: 'heaps',
    trackLabel: 'Heaps',
    tier: 'advanced',
    prompt: 'You must keep the k largest values seen in a stream of n numbers. What is cheapest?',
    choices: [
      'A sorted array, re-sorted after every insert',
      'A max-heap holding all n elements',
      'A hash set of every value seen',
      'A min-heap capped at size k',
    ],
    answer: 3,
    why: 'A min-heap capped at k lets you compare each new value against the smallest kept element and discard in O(log k) — O(n log k) overall, O(k) memory. The all-elements max-heap works but pays O(n) memory.',
  },
  {
    id: 'diag-graphs-bfs-shortest',
    track: 'graphs',
    trackLabel: 'Graphs',
    tier: 'advanced',
    prompt: 'Breadth-first search from one source finds shortest paths in which graphs?',
    choices: [
      'Only unweighted graphs, or graphs where every edge has the same weight',
      'Any graph, weighted or not',
      'Only directed acyclic graphs',
      'Only trees',
    ],
    answer: 0,
    why: 'BFS expands by edge count, so it is a shortest-path algorithm only when every edge costs the same. Weighted graphs need Dijkstra (non-negative weights) or Bellman-Ford.',
  },
  {
    id: 'diag-dp-overlapping',
    track: 'dynamic-programming',
    trackLabel: 'Dynamic programming',
    tier: 'advanced',
    prompt: 'What makes a problem one that memoisation actually speeds up?',
    choices: [
      'It is written recursively',
      'Its input is large',
      'Its recursion tree solves the same sub-problem more than once',
      'It can also be written as a loop',
    ],
    answer: 2,
    why: 'Memoisation only pays off with overlapping sub-problems. Merge sort is recursive over a large input but every sub-problem is distinct, so caching them buys nothing.',
  },
];

export function diagnosticQuestionById(id: string): DiagnosticQuestion | undefined {
  return DIAGNOSTIC_QUESTIONS.find((question) => question.id === id);
}

interface DiagnosticRemediationTip {
  track: string;
  focusRule: string;
  commonTrap: string;
}

const DIAGNOSTIC_REMEDIATION_TIPS: Readonly<Record<string, DiagnosticRemediationTip>> = {
  arrays: {
    track: 'arrays',
    focusRule:
      'Use a hash set for O(n) order-preserving deduplication, or two converging pointers when the array is already sorted.',
    commonTrap: 'Sorting an array when original indices or relative order must be preserved.',
  },
  'hash-maps': {
    track: 'hash-maps',
    focusRule:
      'Treat hash-map lookup as O(1) expected time and design keys so equivalent states hash to the same canonical value.',
    commonTrap:
      'Using mutable arrays/objects by reference as map keys or assuming iteration order is sorted.',
  },
  'sliding-window': {
    track: 'sliding-window',
    focusRule:
      'Prove that both left and right pointers only advance forward so the inner while loop amortizes to O(n) total work.',
    commonTrap:
      'Resetting the left pointer back to left + 1 and re-scanning the window from scratch.',
  },
  'binary-search': {
    track: 'binary-search',
    focusRule:
      'Compute midpoints as lo + Math.floor((hi - lo) / 2) and ensure every branch strictly shrinks [lo, hi].',
    commonTrap:
      'Using (lo + hi) / 2 on large bounds or setting lo = mid without upper-midpoint bias.',
  },
  'stacks-queues': {
    track: 'stacks-queues',
    focusRule:
      'Maintain a monotonic stack of indices whenever you need the next greater or smaller element to the left or right in one O(n) pass.',
    commonTrap: 'Storing raw values instead of indices on the stack when span widths are required.',
  },
  trees: {
    track: 'trees',
    focusRule:
      'Match the traversal to the dependency: in-order for sorted BST keys, post-order for bottom-up subtree aggregation, and BFS for level depth.',
    commonTrap:
      'Checking only immediate children instead of threading (min, max) ancestor bounds in BST validation.',
  },
  heaps: {
    track: 'heaps',
    focusRule:
      'Use a min-heap capped at size k to track the k largest elements in O(n log k) time and O(k) memory.',
    commonTrap:
      'Pushing all n elements into a max-heap when k << n, or using the wrong heap polarity for top-k.',
  },
  graphs: {
    track: 'graphs',
    focusRule:
      'Use BFS for unweighted shortest hops (marking visited on enqueue) and Dijkstra with a min-heap for non-negative edge weights.',
    commonTrap:
      'Running BFS on weighted graphs or marking nodes visited on dequeue instead of enqueue.',
  },
  'dynamic-programming': {
    track: 'dynamic-programming',
    focusRule:
      'Verify both optimal substructure and overlapping subproblems before caching states by their minimal parameter tuple.',
    commonTrap:
      'Memoizing a divide-and-conquer tree whose subproblems never overlap, wasting O(n) cache memory.',
  },
};

export function diagnosticRemediationForTrack(track: string): DiagnosticRemediationTip | undefined {
  return DIAGNOSTIC_REMEDIATION_TIPS[track];
}

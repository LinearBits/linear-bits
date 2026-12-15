import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical heap memory records.
 *
 * The `heaps` course carries exactly one problem item (`heap-operations`), and
 * the data-structure memory hub generates its card from the problem brief — a
 * template, not a record worth memorizing. So heaps get authored records here,
 * the same way graphs do in `sceneGraphProblems.ts`: the Scene Book shape is the
 * canonical source, and any future `memorize-heap` palace should import from
 * here rather than restate these invariants.
 *
 * The two non-course records are problems the catalog files under other hubs
 * because of their surface (a linked list, a design contract). The median stream
 * is all heap; merge k sorted lists stays here, but its record teaches the primary
 * solution — pairwise rounds of two-pointer zips — and the heap of heads is only
 * its alternative approach. They are duplicated in neither hub's authored
 * text — those hubs only generate cards — so covering them here creates no
 * second copy of an invariant. `heap-sort` is deliberately absent: it already
 * has an authored record in the array palace (`memorizeArrayData.ts`,
 * `sorting-observatory`), and the book should adapt that one via
 * `requireMemoryProblem('heap-sort')` instead of restating it.
 *
 * Ids are catalog item ids; every id here has `pluginId === id`, so no record
 * needs `studioItemId`.
 */
const HEAP_SCENE_PROBLEMS = [
  {
    id: 'heap-operations',
    family: 'priority-dock',
    title: 'Heap operations · insert and extract-min',
    invariant:
      'Only edges touching the value in motion can be out of order — its parent edge while it sifts up, its child edges while it sifts down — so each repair walks a single root-to-leaf path.',
    steps: [
      'insert: append at the end, then while the new value is smaller than its parent at (i − 1) / 2, swap and follow it up.',
      'extract-min: remember index 0, move the last slot into the root, shrink the length, then swap that value with the smaller of children 2i + 1 and 2i + 2 while that child is smaller.',
      'Return the remembered minimum; the array is not kept sorted — only its root is guaranteed to be the smallest value.',
    ],
    mnemonic: 'Repair one edge: up to the parent, down to the smaller child.',
    pitfall:
      'Sifting down into the first child that is smaller instead of the smaller of the two: after inserting 1, 4, 2, 3 and extracting 1, the root 4 trades with 3, leaving 3 above 2, so the next extract returns 3 instead of 2.',
    edgeCases: [
      'Extracting the only element just empties the heap: skip the move-and-sift, because index 0 no longer exists once the array has shrunk.',
      'Forgetting to shrink the array leaves the old last slot in place, so the value just copied to the root appears twice.',
      'When n is even, the last parent has only a left child — check 2i + 2 < n before reading the right child.',
      'Equal values are legal: heap order is ≤, not <, so inserting 3 twice returns 3 and then 3.',
    ],
    timeComplexity:
      'O(log n) per insert and per extract-min — each walks one path of a complete tree whose height is ⌊log₂ n⌋',
    spaceComplexity: 'O(n) for the backing array, O(1) extra per operation',
  },
  {
    id: 'prep-linked-lists-merge-k-sorted-lists',
    family: 'dummy-head-zip',
    title: 'Merge K Sorted Lists',
    invariant:
      'Between rounds, every list in the pool is sorted and together they hold all N nodes exactly once; a round zips lists i and i + 1 into a new array, so m lists become ⌈m/2⌉ and k lists need ⌈log₂ k⌉ rounds.',
    steps: [
      'Return null for an empty array; otherwise, while more than one list is left, start the round with an empty merged array.',
      'For i = 0, 2, 4, …, append mergeTwo(lists[i], lists[i + 1]) — a dummy-head zip that takes a only when a.Val < b.Val — and give an odd last list nil as its partner, so it comes back whole.',
      'Swap merged in as the new lists and repeat; when one list is left, return lists[0].',
    ],
    mnemonic: 'Pair up, zip, halve the pile — the odd list rides along.',
    pitfall:
      'Folding the lists one at a time into a single running result: each merge can re-walk every node already placed, so one-node lists 1, 2, …, 10,000 cost 49,995,000 comparisons instead of 71,712 — O(N·k), not O(N log k).',
    edgeCases: [
      'No lists, or only empty ones such as [], [], give null; a single list skips the loop and comes back as the very same head.',
      'Empty lists are nil heads that zip as nothing: [], [-2,0,0], [], [-3,5] leaves [-2,0,0] and [-3,5] after round 1, then -3 -2 0 0 5.',
      'An odd count carries the last list: [2,6] meets nil in round 1 and comes back whole, so [1,4,5], [1,3,4], [2,6] ends 1 1 2 3 4 4 5 6 — pairing only while i + 1 < len(lists) drops the 2 and the 6.',
      'Ties go to b, because a is taken only when a.Val < b.Val: zipping [1,4,5] with [1,3,4] puts the second list’s 1 first, and the values still read 1 1 3 4 4 5.',
      'k = 5 takes three rounds, 5 → 3 → 2 → 1: [5], [4], [3], [2], [1] becomes [4,5], [2,3], [1], then [2,3,4,5], [1], then 1 2 3 4 5.',
    ],
    timeComplexity:
      'O(N log k) for N total nodes — ⌈log₂ k⌉ rounds, each relinking every node at most once',
    spaceComplexity:
      'O(k) for the merged array each round builds (⌈m/2⌉ heads); nodes are relinked, not copied',
  },
  {
    id: 'prep-design-find-median-from-data-stream',
    family: 'balance-scale',
    title: 'Find Median from Data Stream',
    invariant:
      'low is a max-heap of the smaller half and high a min-heap of the larger half, with every value in low ≤ every value in high and size(low) either equal to size(high) or exactly one larger.',
    steps: [
      'addNum: push onto low, then immediately move low’s top across to high — that pass is what guarantees the two halves stay ordered.',
      'If high has grown larger than low, move high’s top back to low to restore the size rule.',
      'findMedian: return low’s top when the sizes differ, otherwise the average of the two tops.',
    ],
    mnemonic: 'In the low door, out the high door, then even the sizes.',
    pitfall:
      'Evening the sizes without the cross-over pass: pushing each value into low and moving a top only when low is two ahead leaves 3 on low’s top after 1, 2, 3, so findMedian returns 3 instead of 2.',
    edgeCases: [
      'The first value leaves sizes 1 and 0, so the median is low’s top and never an average.',
      'An even count averages two ints: divide as a float, or the .5 disappears.',
      'Duplicates and all-equal streams are fine — the split is allowed to cut through a run of equal values.',
      'findMedian before any addNum has no answer: guard it rather than peeking an empty heap.',
    ],
    timeComplexity: 'O(log n) per addNum · O(1) per findMedian',
    spaceComplexity: 'O(n)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  HEAP_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireHeapProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book heap problem is missing: ${id}`);
  return problem;
}

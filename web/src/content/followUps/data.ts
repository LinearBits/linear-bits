import type { RunnerJsonValue } from '@/core/types';
import type { FollowUpCase, FollowUpCatalog } from './types';

type Comparator = FollowUpCase['comparator'];

const exact = (expected: RunnerJsonValue): Comparator => ({ kind: 'exact', expected });
const unordered = (expected: RunnerJsonValue[]): Comparator => ({ kind: 'unordered', expected });
/** Outer and inner order both free: subsets, value pairs, quadruplets. */
const unorderedSets = (expected: RunnerJsonValue[]): Comparator => ({
  kind: 'unordered',
  expected,
  normalize: 'sort-inner',
});
const oneOf = (...options: RunnerJsonValue[]): Comparator => ({ kind: 'one-of', options });
/** Nothing found: Go prints an empty (nil) slice as `null`, every other runner as `[]`. */
const noneFound = (): Comparator => oneOf([], null);

/** The runner prints a linked list as nested `{Val, Next}` nodes, `null` when empty. */
const list = (...values: number[]): RunnerJsonValue =>
  values.reduceRight<RunnerJsonValue>((next, value) => ({ Val: value, Next: next }), null);

const put = (key: number, val: number) => ({ kind: 'put', key, val });
const get = (key: number) => ({ kind: 'get', key });
const insert = (value: number) => ({ kind: 'insert', value });
const extract = { kind: 'extract' };
const insertWord = (word: string) => ({ kind: 'insert', word });
const search = (word: string) => ({ kind: 'search', word });
const startsWith = (word: string) => ({ kind: 'startsWith', word });

const SCHEDULE = {
  classic: [
    [1, 4],
    [3, 5],
    [0, 6],
    [5, 7],
    [3, 8],
    [8, 9],
  ],
  dense: [
    [0, 3],
    [1, 2],
    [2, 5],
    [4, 6],
    [3, 9],
  ],
  touching: [
    [1, 2],
    [2, 3],
    [3, 4],
  ],
  nested: [
    [1, 10],
    [2, 3],
    [4, 5],
  ],
  identical: [
    [1, 5],
    [1, 5],
    [1, 5],
  ],
} satisfies Record<string, number[][]>;

const SORTED_MATRIX = [
  [1, 4, 7, 11],
  [8, 9, 16, 22],
  [10, 13, 29, 30],
  [21, 27, 33, 34],
];

const ISLANDS = {
  twoLs: [
    ['1', '1', '0', '0'],
    ['1', '0', '0', '1'],
    ['0', '0', '1', '1'],
    ['0', '0', '0', '0'],
  ],
  tee: [
    ['1', '1', '1'],
    ['0', '1', '0'],
    ['1', '0', '1'],
  ],
  cup: [
    ['1', '0', '1'],
    ['1', '0', '1'],
    ['1', '1', '1'],
  ],
  water: [
    ['0', '0'],
    ['0', '0'],
  ],
  checker: [
    ['1', '0', '1'],
    ['0', '1', '0'],
    ['1', '0', '1'],
  ],
  twins: [
    ['1', '1', '0', '1', '1'],
    ['1', '0', '0', '1', '0'],
    ['0', '0', '0', '0', '0'],
    ['0', '1', '1', '0', '1'],
  ],
} satisfies Record<string, string[][]>;

export const FOLLOW_UPS: FollowUpCatalog = {
  'prep-arrays-two-sum': [
    {
      id: 'sorted-input',
      question: 'What if the array is already sorted?',
      nudge:
        'Sorted order tells you which way to move after every sum that misses. Do you still need the hash map?',
      answer: {
        idea: 'Put one pointer at each end and walk them inward: a sum that is too small can only grow by moving left forward, and one that is too big can only shrink by moving right back.',
        steps: [
          'Set left = 0 and right = n - 1.',
          'Return [left, right] when the two values sum to target.',
          'Advance left when the sum is too small; retreat right when it is too large.',
          'If the pointers meet, no pair exists.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'all-value-pairs',
      question: 'What if you must return every distinct pair of values that sums to target?',
      nudge:
        'Keep the one-pass scan but do not stop at the first hit. How do you report 3 + 3 once, and only when two 3s exist?',
      answer: {
        idea: 'Scan once with a set of values already seen; whenever target - v was seen, record the pair as [min, max] in a result set so repeats collapse.',
        steps: [
          'Walk the array keeping a set of earlier values.',
          'If target - v is in the set, add [min(v, target - v), max(v, target - v)] to a result set.',
          'Add v to the seen set after the check, so a value never pairs with itself.',
          'Return the result set as a list.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return every distinct value pair [a, b] with a + b = target, each pair once, taken from two different positions.',
        cases: [
          {
            id: 'mixed',
            label: '[1,5,3,3,7,2,4] → 6',
            input: { nums: [1, 5, 3, 3, 7, 2, 4], target: 6 },
            comparator: unorderedSets([
              [1, 5],
              [3, 3],
              [2, 4],
            ]),
          },
          {
            id: 'triple-three',
            label: '[3,3,3] → 6 (one pair)',
            input: { nums: [3, 3, 3], target: 6 },
            comparator: unorderedSets([[3, 3]]),
          },
          {
            id: 'lone-three',
            label: '[3,1,4] → 6 (3 cannot pair with itself)',
            input: { nums: [3, 1, 4], target: 6 },
            comparator: noneFound(),
          },
          {
            id: 'negatives',
            label: '[-1,0,1,2,-2] → 0',
            input: { nums: [-1, 0, 1, 2, -2], target: 0 },
            comparator: unorderedSets([
              [-1, 1],
              [-2, 2],
            ]),
          },
        ],
      },
    },
    {
      id: 'count-pairs',
      question: 'What if you only need how many index pairs sum to target?',
      nudge:
        'Each new value pairs with every earlier copy of its complement. What should the map store instead of an index?',
      answer: {
        idea: 'Store how many times each value has been seen; each new value adds the count of its complement to the running total.',
        steps: [
          'Start with an empty value → count map and total = 0.',
          'For each v, add count[target - v] to total.',
          'Then increment count[v].',
          'Return total.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
      check: {
        contract: 'Return the number of index pairs i < j with nums[i] + nums[j] = target.',
        cases: [
          {
            id: 'mixed',
            label: '[1,5,3,3,7,2,4] → 6',
            input: { nums: [1, 5, 3, 3, 7, 2, 4], target: 6 },
            comparator: exact(3),
          },
          {
            id: 'all-ones',
            label: '[1,1,1,1] → 2',
            input: { nums: [1, 1, 1, 1], target: 2 },
            comparator: exact(6),
          },
          {
            id: 'zero-pairs',
            label: '[2,-2,0,0,4,-4] → 0',
            input: { nums: [2, -2, 0, 0, 4, -4], target: 0 },
            comparator: exact(3),
          },
          {
            id: 'none',
            label: '[1,2,3] → 10',
            input: { nums: [1, 2, 3], target: 10 },
            comparator: exact(0),
          },
        ],
      },
    },
  ],

  'two-sum-sorted': [
    {
      id: 'unsorted-input',
      question: 'What if the array is not sorted?',
      nudge:
        'The pointer rule depends on order, and sorting would scramble the positions you must return. What can remember positions for you?',
      answer: {
        idea: 'Use a hash map from value to position: for each value, look up target - value among the values already seen.',
        steps: [
          'Scan left to right.',
          'If target - v is in the map, return [map[target - v] + 1, i + 1].',
          'Otherwise store v → i and continue.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
    },
    {
      id: 'count-below',
      question: 'How many pairs have a sum strictly less than target?',
      nudge:
        'When the sum at (left, right) is already small enough, what does that tell you about left paired with everything between them?',
      answer: {
        idea: 'If values[left] + values[right] < target, then left pairs below target with every position in (left, right], so add right - left at once and advance left; otherwise retreat right.',
        steps: [
          'Set left = 0, right = n - 1, count = 0.',
          'If the sum is below target, add right - left and advance left.',
          'Otherwise retreat right.',
          'Return count once the pointers meet.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract: 'Return the number of position pairs i < j with values[i] + values[j] < target.',
        cases: [
          {
            id: 'run',
            label: '[1,2,3,4,5] · t=6',
            input: { values: [1, 2, 3, 4, 5], target: 6 },
            comparator: exact(4),
          },
          {
            id: 'negatives',
            label: '[-3,-1,0,2] · t=0',
            input: { values: [-3, -1, 0, 2], target: 0 },
            comparator: exact(4),
          },
          {
            id: 'exact-hit',
            label: '[2,7,11,15] · t=9 (equal is not below)',
            input: { values: [2, 7, 11, 15], target: 9 },
            comparator: exact(0),
          },
          {
            id: 'ones',
            label: '[1,1,1] · t=3',
            input: { values: [1, 1, 1], target: 3 },
            comparator: exact(3),
          },
        ],
      },
    },
    {
      id: 'closest-sum',
      question:
        'What if target may not be reachable — can you return the pair whose sum is closest?',
      nudge:
        'Run the same inward walk, but a miss is no longer a dead end. What should you remember after every sum?',
      answer: {
        idea: 'The two-pointer walk only discards pairs that cannot beat the current frontier, so tracking the smallest |sum - target| seen along the way finds the closest pair.',
        steps: [
          'Set left = 0, right = n - 1, and no best pair yet.',
          'Keep the pair whenever |values[left] + values[right] - target| beats the best gap.',
          'Return at once on an exact hit; otherwise advance left if the sum is low, retreat right if high.',
          'Return the best pair as 1-based positions.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Return the 1-based positions [i, j] (i < j) of a pair whose sum is closest to target.',
        cases: [
          {
            id: 'below',
            label: '[1,3,4,7,10] · t=15',
            input: { values: [1, 3, 4, 7, 10], target: 15 },
            comparator: exact([3, 5]),
          },
          {
            id: 'exact',
            label: '[2,7,11,15] · t=9',
            input: { values: [2, 7, 11, 15], target: 9 },
            comparator: exact([1, 2]),
          },
          {
            id: 'negatives',
            label: '[-5,-1,4,8] · t=0',
            input: { values: [-5, -1, 4, 8], target: 0 },
            comparator: exact([1, 3]),
          },
          {
            id: 'tie',
            label: '[1,4,6] · t=6 (5 and 7 tie)',
            input: { values: [1, 4, 6], target: 6 },
            comparator: oneOf([1, 2], [1, 3]),
          },
          {
            id: 'far',
            label: '[1,2] · t=100',
            input: { values: [1, 2], target: 100 },
            comparator: exact([1, 2]),
          },
        ],
      },
    },
  ],

  'imp-26-subsets': [
    {
      id: 'with-duplicates',
      question: 'What if nums can contain duplicates and each subset may appear only once?',
      nudge:
        'Sort first so equal values sit together. At one level of the recursion, when is picking the second copy a repeat of picking the first?',
      answer: {
        idea: 'Sort, then backtrack as before but skip nums[i] when i > start and nums[i] equals nums[i - 1]: that branch would rebuild a subset already made at this level.',
        steps: [
          'Sort nums.',
          'Record a copy of the current path on every call.',
          'Loop i from start; skip i when i > start and nums[i] == nums[i - 1].',
          'Choose nums[i], recurse with i + 1, then undo the choice.',
        ],
        time: 'O(n · 2^n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return every distinct subset exactly once; subsets and their elements may be in any order.',
        cases: [
          {
            id: 'one-pair',
            label: 'nums=[1,2,2]',
            input: { nums: [1, 2, 2] },
            comparator: unorderedSets([[], [1], [1, 2], [1, 2, 2], [2], [2, 2]]),
          },
          {
            id: 'all-equal',
            label: 'nums=[2,2,2]',
            input: { nums: [2, 2, 2] },
            comparator: unorderedSets([[], [2], [2, 2], [2, 2, 2]]),
          },
          {
            id: 'unsorted',
            label: 'nums=[4,1,4] (copies apart)',
            input: { nums: [4, 1, 4] },
            comparator: unorderedSets([[], [1], [1, 4], [1, 4, 4], [4], [4, 4]]),
          },
          {
            id: 'distinct',
            label: 'nums=[1,2,3] (no duplicates)',
            input: { nums: [1, 2, 3] },
            comparator: unorderedSets([[], [1], [1, 2], [1, 2, 3], [1, 3], [2], [2, 3], [3]]),
          },
        ],
      },
    },
    {
      id: 'bitmask',
      question: 'Can you generate the subsets without recursion?',
      nudge:
        'There are exactly 2^n subsets. Is there a range of integers where each one already says, bit by bit, which elements to take?',
      answer: {
        idea: 'Count mask from 0 to 2^n - 1; bit i of mask decides whether nums[i] belongs to that subset.',
        steps: [
          'Loop mask from 0 to (1 << n) - 1.',
          'For each set bit i in mask, append nums[i].',
          'Add the built subset to the result.',
        ],
        time: 'O(n · 2^n)',
        space: 'O(n)',
      },
    },
    {
      id: 'size-k',
      question: 'What if you only want the subsets of exactly size k?',
      nudge:
        'Your recursion already knows the path length. When is a path finished, and when can a branch never reach k?',
      answer: {
        idea: 'Backtrack the same way but record a path only when it holds k elements, and prune any branch with too few elements left to reach k.',
        steps: [
          'Recurse with (start, path).',
          'When path has k elements, record a copy and return.',
          'Loop i while n - i >= k - path.length; choose nums[i], recurse with i + 1, undo.',
        ],
        time: 'O(k · C(n, k))',
        space: 'O(k)',
      },
    },
  ],

  'binary-search': [
    {
      id: 'first-occurrence',
      question: 'What if the array has duplicates and you must return the first index of target?',
      nudge:
        'A hit at mid is no longer the end: an equal value might sit further left. Where should the search continue after a match?',
      answer: {
        idea: 'On a match, save mid as the answer and keep searching the left half; the last index saved is the leftmost occurrence.',
        steps: [
          'Set lo = 0, hi = n - 1, answer = -1.',
          'If values[mid] == target, set answer = mid and hi = mid - 1.',
          'If values[mid] < target, set lo = mid + 1; otherwise hi = mid - 1.',
          'Return answer once lo > hi.',
        ],
        time: 'O(log n)',
        space: 'O(1)',
      },
      check: {
        contract: 'Return the smallest index holding target, or -1 if target is absent.',
        cases: [
          {
            id: 'run',
            label: '[1,2,2,2,3] · find 2',
            input: { values: [1, 2, 2, 2, 3], target: 2 },
            comparator: exact(1),
          },
          {
            id: 'pair',
            label: '[5,7,7,8,8,10] · find 8',
            input: { values: [5, 7, 7, 8, 8, 10], target: 8 },
            comparator: exact(3),
          },
          {
            id: 'all-equal',
            label: '[4,4,4,4] · find 4',
            input: { values: [4, 4, 4, 4], target: 4 },
            comparator: exact(0),
          },
          {
            id: 'absent',
            label: '[5,7,7,8,8,10] · find 6',
            input: { values: [5, 7, 7, 8, 8, 10], target: 6 },
            comparator: exact(-1),
          },
          {
            id: 'empty',
            label: '[] · find 1',
            input: { values: [], target: 1 },
            comparator: exact(-1),
          },
        ],
      },
    },
    {
      id: 'insert-position',
      question: 'If target is missing, can you return the index where it should be inserted?',
      nudge:
        'When the loop ends without a hit, lo and hi have crossed. Which of them points at the first value larger than target?',
      answer: {
        idea: 'Run the same loop; when it exits, lo is the first index whose value is at least target, which is both the hit position and the insertion point.',
        steps: [
          'Search with lo = 0, hi = n - 1.',
          'Return mid on a hit.',
          'Otherwise narrow the window as usual.',
          'After the loop, return lo.',
        ],
        time: 'O(log n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Return the index of target, or the index where inserting it keeps values sorted.',
        cases: [
          {
            id: 'present',
            label: '[1,3,5,6] · find 5',
            input: { values: [1, 3, 5, 6], target: 5 },
            comparator: exact(2),
          },
          {
            id: 'between',
            label: '[1,3,5,6] · find 2',
            input: { values: [1, 3, 5, 6], target: 2 },
            comparator: exact(1),
          },
          {
            id: 'after-all',
            label: '[1,3,5,6] · find 7',
            input: { values: [1, 3, 5, 6], target: 7 },
            comparator: exact(4),
          },
          {
            id: 'before-all',
            label: '[1,3,5,6] · find 0',
            input: { values: [1, 3, 5, 6], target: 0 },
            comparator: exact(0),
          },
          {
            id: 'empty',
            label: '[] · find 3',
            input: { values: [], target: 3 },
            comparator: exact(0),
          },
        ],
      },
    },
    {
      id: 'rotated',
      question: 'What if the sorted array was rotated at an unknown pivot?',
      nudge:
        'Cut any window at mid and at least one half is still in sorted order. How can that half tell you whether target lives there?',
      answer: {
        idea: 'At every step one half of [lo, hi] is sorted; if target falls inside that half’s range search there, otherwise search the other half.',
        steps: [
          'Compute mid and return it on a hit.',
          'If values[lo] <= values[mid], the left half is sorted: go left when values[lo] <= target < values[mid], else go right.',
          'Otherwise the right half is sorted: go right when values[mid] < target <= values[hi], else go left.',
          'Return -1 when the window empties.',
        ],
        time: 'O(log n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'values is a sorted array of distinct numbers rotated at some pivot; return the index of target or -1.',
        cases: [
          {
            id: 'right-half',
            label: '[4,5,6,7,0,1,2] · find 0',
            input: { values: [4, 5, 6, 7, 0, 1, 2], target: 0 },
            comparator: exact(4),
          },
          {
            id: 'absent',
            label: '[4,5,6,7,0,1,2] · find 3',
            input: { values: [4, 5, 6, 7, 0, 1, 2], target: 3 },
            comparator: exact(-1),
          },
          {
            id: 'first',
            label: '[6,7,1,2,3,4,5] · find 6',
            input: { values: [6, 7, 1, 2, 3, 4, 5], target: 6 },
            comparator: exact(0),
          },
          {
            id: 'two',
            label: '[3,1] · find 1',
            input: { values: [3, 1], target: 1 },
            comparator: exact(1),
          },
          {
            id: 'single-miss',
            label: '[1] · find 0',
            input: { values: [1], target: 0 },
            comparator: exact(-1),
          },
        ],
      },
    },
  ],

  'prep-design-lru-cache': [
    {
      id: 'lfu',
      question: 'What if the cache must evict the least frequently used key instead?',
      nudge:
        'Track a use count per key. Among keys tied on the lowest count, which should go, and how do you find it without scanning?',
      answer: {
        idea: 'Keep key → (value, count), one recency-ordered list per count, and the current minimum count; evict the oldest key in the minimum-count list.',
        steps: [
          'get: return -1 if missing; otherwise move the key from list count to list count + 1 and update the minimum.',
          'put on an existing key: update the value and bump its count the same way.',
          'put on a new key when full: evict the oldest key in the minimum-count list.',
          'Insert the new key with count 1 and set the minimum to 1.',
        ],
        time: 'O(1)',
        space: 'O(capacity)',
      },
      check: {
        contract:
          'Same get/put calls, but when full evict the least frequently used key (the least recently used among ties).',
        cases: [
          {
            id: 'classic',
            label: 'cap 2 · get 1 · put 3 evicts 2 · put 4 evicts 1',
            input: {
              cap: 2,
              ops: [
                put(1, 1),
                put(2, 2),
                get(1),
                put(3, 3),
                get(2),
                get(3),
                put(4, 4),
                get(1),
                get(3),
                get(4),
              ],
            },
            comparator: exact([1, -1, 3, -1, 3, 4]),
          },
          {
            id: 'frequent-survives',
            label: 'cap 2 · key 1 read twice outlives newer key 2',
            input: {
              cap: 2,
              ops: [put(1, 1), get(1), get(1), put(2, 2), put(3, 3), get(1), get(2), get(3)],
            },
            comparator: exact([1, 1, 1, -1, 3]),
          },
          {
            id: 'update-counts',
            label: 'cap 2 · put on an existing key counts as a use',
            input: {
              cap: 2,
              ops: [put(1, 1), put(2, 2), put(1, 10), put(3, 3), get(1), get(2), get(3)],
            },
            comparator: exact([10, -1, 3]),
          },
          {
            id: 'capacity-one',
            label: 'cap 1 · every new key evicts the old one',
            input: { cap: 1, ops: [put(1, 1), get(1), put(2, 2), get(1), get(2)] },
            comparator: exact([1, -1, 2]),
          },
        ],
      },
    },
    {
      id: 'own-list',
      question: 'Can you build it without LinkedHashMap or OrderedDict?',
      nudge:
        'You need O(1) lookup and O(1) move-to-front. Which two structures each give you one of those, and how do they point at each other?',
      answer: {
        idea: 'Pair a hash map from key to node with a doubly linked list kept in recency order; sentinel head and tail nodes remove the edge cases.',
        steps: [
          'get: find the node in the map, unlink it, relink it after the head sentinel, return its value.',
          'put on an existing key: update the value and move the node to the front.',
          'put on a new key: add a node at the front; if over capacity, unlink the node before the tail sentinel and drop its key from the map.',
        ],
        time: 'O(1)',
        space: 'O(capacity)',
      },
    },
    {
      id: 'thread-safe',
      question: 'How would you make the cache safe to use from many threads?',
      nudge:
        'Even get changes the recency order, so a read is also a write. What must one lock protect, and how could you cut contention?',
      answer: {
        idea: 'Guard every get and put with the same lock, because both mutate the recency list; to scale, shard keys across several independently locked caches.',
        steps: [
          'Wrap the bodies of get and put in one mutex.',
          'Keep the critical section short: no I/O while holding the lock.',
          'Under heavy load, hash keys into N shards, each its own LRU with its own lock.',
        ],
        time: 'O(1)',
        space: 'O(capacity)',
      },
    },
  ],

  'imp-58-climbing-stairs': [
    {
      id: 'three-steps',
      question: 'What if you can climb 1, 2, or 3 steps at a time?',
      nudge:
        'Ask where your last move started from. How many earlier answers does each new step now depend on?',
      answer: {
        idea: 'The last move started at step n - 1, n - 2, or n - 3, so ways(n) = ways(n - 1) + ways(n - 2) + ways(n - 3) with ways(0) = 1.',
        steps: [
          'Set ways(0) = 1 and treat negative steps as 0 ways.',
          'Build up from 1 to n by adding the previous three values.',
          'Keep only three rolling variables.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract: 'Return the number of ways to reach step n using moves of 1, 2, or 3 steps.',
        cases: [
          { id: 'one', label: 'n = 1', input: { n: 1 }, comparator: exact(1) },
          { id: 'three', label: 'n = 3', input: { n: 3 }, comparator: exact(4) },
          { id: 'four', label: 'n = 4', input: { n: 4 }, comparator: exact(7) },
          { id: 'six', label: 'n = 6', input: { n: 6 }, comparator: exact(24) },
          { id: 'ten', label: 'n = 10', input: { n: 10 }, comparator: exact(274) },
        ],
      },
    },
    {
      id: 'list-ways',
      question: 'Can you list every way to climb, not just count them?',
      nudge:
        'Counting folded branches into numbers. To list them, carry the moves taken so far. When is a path finished, and when is it dead?',
      answer: {
        idea: 'Backtrack: from the current height try a 1-step and a 2-step, record the move sequence when it lands exactly on n, and never overshoot.',
        steps: [
          'Recurse with (height, path).',
          'If height == n, record a copy of path.',
          'Try 1 and then 2 when they do not pass n, undoing each after the call.',
          'There are fib(n + 1) sequences, so the output itself is exponential.',
        ],
        time: 'O(n · φ^n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return every sequence of 1- and 2-step moves that sums to n; the sequences may be in any order.',
        cases: [
          { id: 'one', label: 'n = 1', input: { n: 1 }, comparator: unordered([[1]]) },
          {
            id: 'two',
            label: 'n = 2',
            input: { n: 2 },
            comparator: unordered([[1, 1], [2]]),
          },
          {
            id: 'three',
            label: 'n = 3 (order of moves matters)',
            input: { n: 3 },
            comparator: unordered([
              [1, 1, 1],
              [1, 2],
              [2, 1],
            ]),
          },
          {
            id: 'four',
            label: 'n = 4',
            input: { n: 4 },
            comparator: unordered([
              [1, 1, 1, 1],
              [1, 1, 2],
              [1, 2, 1],
              [2, 1, 1],
              [2, 2],
            ]),
          },
        ],
      },
    },
    {
      id: 'huge-n',
      question: 'What if n can be as large as 10^18 and you return the count modulo 1e9+7?',
      nudge:
        'The recurrence is linear, so one step is a fixed 2×2 matrix times a vector. How do you apply a matrix n times quickly?',
      answer: {
        idea: '[ways(n), ways(n - 1)] equals the matrix [[1,1],[1,0]] raised to a power times a start vector, so exponentiation by squaring needs only O(log n) matrix multiplications.',
        steps: [
          'Write one step of the recurrence as a 2×2 matrix M.',
          'Compute M^n by repeated squaring, reducing every entry mod 1e9+7.',
          'Read ways(n) from the resulting matrix.',
        ],
        time: 'O(log n)',
        space: 'O(1)',
      },
    },
  ],

  'imp-24-number-of-islands': [
    {
      id: 'max-area',
      question: 'Can you return the area of the largest island instead of the count?',
      nudge:
        'Your flood fill already visits every cell of one island. What could it hand back to the loop that started it?',
      answer: {
        idea: 'Make the flood fill return how many cells it sank, and keep the maximum over all fills.',
        steps: [
          'Scan every cell.',
          'On unvisited land, flood fill and count each cell as you sink it.',
          'Track the largest count.',
          'Return it, or 0 when there is no land.',
        ],
        time: 'O(m · n)',
        space: 'O(m · n)',
      },
      check: {
        contract: 'Return the number of cells in the largest island, or 0 if there is no land.',
        cases: [
          {
            id: 'g1',
            label: '4×4 · two islands of 3',
            input: { grid: ISLANDS.twoLs },
            comparator: exact(3),
          },
          { id: 'g2', label: '3×3 · a T of 4', input: { grid: ISLANDS.tee }, comparator: exact(4) },
          {
            id: 'cup',
            label: '3×3 cup · 7 cells',
            input: { grid: ISLANDS.cup },
            comparator: exact(7),
          },
          {
            id: 'water',
            label: '2×2 · no land',
            input: { grid: ISLANDS.water },
            comparator: exact(0),
          },
          { id: 'single', label: '1×1 land', input: { grid: [['1']] }, comparator: exact(1) },
        ],
      },
    },
    {
      id: 'distinct-shapes',
      question:
        'How many distinct island shapes are there, if two islands match when one can be slid onto the other?',
      nudge:
        'Matching ignores where an island sits. What could you subtract from every cell so equal shapes produce the same signature?',
      answer: {
        idea: 'Record each island’s cells relative to the first cell found in scan order, turn that offset list into a key, and count distinct keys in a set.',
        steps: [
          'Scan cells; on new land at (r0, c0), flood fill with a fixed neighbour order.',
          'Record every visited cell as (r - r0, c - c0) in visit order.',
          'Serialize the offsets and add the key to a set.',
          'Return the size of the set.',
        ],
        time: 'O(m · n)',
        space: 'O(m · n)',
      },
      check: {
        contract:
          'Return how many different island shapes appear; shapes match by translation only, not rotation or reflection.',
        cases: [
          {
            id: 'twin-ls',
            label: '4×5 · two equal Ls, a domino, a single',
            input: { grid: ISLANDS.twins },
            comparator: exact(3),
          },
          {
            id: 'rotated-l',
            label: '4×4 · an L and a rotated L',
            input: { grid: ISLANDS.twoLs },
            comparator: exact(2),
          },
          {
            id: 'tee',
            label: '3×3 · a T and two singles',
            input: { grid: ISLANDS.tee },
            comparator: exact(2),
          },
          {
            id: 'checker',
            label: '3×3 checkerboard · five singles',
            input: { grid: ISLANDS.checker },
            comparator: exact(1),
          },
          {
            id: 'water',
            label: '2×2 · no land',
            input: { grid: ISLANDS.water },
            comparator: exact(0),
          },
        ],
      },
    },
    {
      id: 'islands-ii',
      question:
        'What if land is added one cell at a time and you must report the island count after each addition?',
      nudge:
        'A fresh flood fill per addition costs O(m · n) each time. Which structure merges groups and tells you whether two cells already share one?',
      answer: {
        idea: 'Use union-find over cells: each new land cell starts as its own island, and every union with a land neighbour from a different set merges two islands into one.',
        steps: [
          'Make the added cell its own set and increase the count.',
          'For each land neighbour, union the two sets; if they were different, decrease the count.',
          'Use path compression and union by rank.',
          'Append the count after each addition.',
        ],
        time: 'O(k · α(m · n))',
        space: 'O(m · n)',
      },
    },
  ],

  'interval-scheduling': [
    {
      id: 'min-removals',
      question: 'What is the minimum number of intervals to remove so the rest do not overlap?',
      nudge:
        'How does "remove the fewest" relate to the set of intervals your greedy already keeps?',
      answer: {
        idea: 'Removing the fewest intervals is the same as keeping the most, so the answer is n minus the size of the earliest-end greedy selection.',
        steps: [
          'Sort intervals by end time.',
          'Keep each interval whose start is at least the last kept end.',
          'Return n - kept.',
        ],
        time: 'O(n log n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Return the fewest intervals to delete so no two remaining intervals overlap; touching endpoints do not overlap.',
        cases: [
          {
            id: 'classic',
            label: 'classic · 6 intervals',
            input: { intervals: SCHEDULE.classic },
            comparator: exact(3),
          },
          {
            id: 'dense',
            label: 'dense overlaps · 5',
            input: { intervals: SCHEDULE.dense },
            comparator: exact(3),
          },
          {
            id: 'touching',
            label: '[1,2] [2,3] [3,4]',
            input: { intervals: SCHEDULE.touching },
            comparator: exact(0),
          },
          {
            id: 'nested',
            label: '[1,10] around [2,3] [4,5]',
            input: { intervals: SCHEDULE.nested },
            comparator: exact(1),
          },
          {
            id: 'identical',
            label: '[1,5] three times',
            input: { intervals: SCHEDULE.identical },
            comparator: exact(2),
          },
        ],
      },
    },
    {
      id: 'meeting-rooms',
      question:
        'If every interval must be scheduled, what is the minimum number of rooms you need?',
      nudge:
        'The answer is the largest number of intervals live at one instant. Can you sweep start and end times in order and count what is open?',
      answer: {
        idea: 'Sort starts and ends separately and sweep: each start opens a room, every end at or before that start frees one first, and the peak number open is the answer.',
        steps: [
          'Sort the start times and the end times.',
          'Walk the starts; while the earliest unused end is ≤ the current start, free a room.',
          'Open a room for the start and track the maximum open.',
          'Return the maximum.',
        ],
        time: 'O(n log n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return the minimum number of rooms that fit every interval; a room freed at time t can host an interval starting at t.',
        cases: [
          {
            id: 'classic',
            label: 'classic · 6 intervals',
            input: { intervals: SCHEDULE.classic },
            comparator: exact(4),
          },
          {
            id: 'dense',
            label: 'dense overlaps · 5',
            input: { intervals: SCHEDULE.dense },
            comparator: exact(3),
          },
          {
            id: 'touching',
            label: '[1,2] [2,3] [3,4]',
            input: { intervals: SCHEDULE.touching },
            comparator: exact(1),
          },
          {
            id: 'nested',
            label: '[1,10] around [2,3] [4,5]',
            input: { intervals: SCHEDULE.nested },
            comparator: exact(2),
          },
          {
            id: 'identical',
            label: '[1,5] three times',
            input: { intervals: SCHEDULE.identical },
            comparator: exact(3),
          },
        ],
      },
    },
    {
      id: 'weighted',
      question: 'What if each interval has a weight and you must maximize the total weight kept?',
      nudge:
        'Earliest-end greedy can drop one heavy interval for two light ones. Sorted by end, what is the best total using only the first i intervals?',
      answer: {
        idea: 'Weighted interval scheduling is a DP over intervals sorted by end: either skip interval i, or take it plus the best total among intervals that end by its start.',
        steps: [
          'Sort intervals by end time.',
          'For each i, binary search the last interval j whose end ≤ start of i.',
          'best[i] = max(best[i - 1], weight[i] + best[j]).',
          'Return best[n].',
        ],
        time: 'O(n log n)',
        space: 'O(n)',
      },
    },
  ],

  'prep-hash-maps-get-all-element-counts': [
    {
      id: 'most-frequent',
      question: 'Can you return just the most frequent value, breaking ties by the smaller value?',
      nudge:
        'Build the same counts first. What single pass over the map picks the winner, and where does the tie rule enter the comparison?',
      answer: {
        idea: 'Count everything, then scan the map keeping the entry with the highest count and preferring the smaller value when counts tie.',
        steps: [
          'Build value → count.',
          'Scan the entries, tracking bestValue and bestCount.',
          'Replace the best when a count is higher, or equal with a smaller value.',
          'Return bestValue.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return the value with the highest count; on a tie, return the smallest such value.',
        cases: [
          {
            id: 'gec1',
            label: '[1,2,2,3,3,3]',
            input: { a: [1, 2, 2, 3, 3, 3] },
            comparator: exact(3),
          },
          {
            id: 'gec2',
            label: '[5,5,1,5,2,1]',
            input: { a: [5, 5, 1, 5, 2, 1] },
            comparator: exact(5),
          },
          {
            id: 'gec3',
            label: '[-2,0,-2,7,0,-2]',
            input: { a: [-2, 0, -2, 7, 0, -2] },
            comparator: exact(-2),
          },
          {
            id: 'tie',
            label: '[4,1,4,1] (tie → smaller)',
            input: { a: [4, 1, 4, 1] },
            comparator: exact(1),
          },
          { id: 'single', label: '[9]', input: { a: [9] }, comparator: exact(9) },
        ],
      },
    },
    {
      id: 'majority-constant-space',
      question: 'If one value appears more than n/2 times, can you find it in O(1) extra space?',
      nudge:
        'Pair off two different values and discard both. Why can the majority never be wiped out that way?',
      answer: {
        idea: 'Boyer–Moore voting keeps one candidate and a counter: an equal value adds a vote, a different one cancels a vote, and the majority survives every cancellation.',
        steps: [
          'Set candidate = none and votes = 0.',
          'For each x: if votes == 0, make x the candidate; then add 1 if x equals the candidate, else subtract 1.',
          'Return the candidate, verifying with a second pass if a majority is not guaranteed.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'stream',
      question: 'What if the values arrive as a stream too large to keep every count in memory?',
      nudge:
        'Exact counts need memory for every distinct value. What could you trade away to keep memory fixed?',
      answer: {
        idea: 'Keep a fixed-size summary instead of exact counts: a Count-Min Sketch of w × d counters gives bounded over-estimates for any value, and heavy-hitter algorithms like Misra–Gries track only the frequent ones.',
        steps: [
          'Pick an error bound and size the sketch as d hash rows of w counters.',
          'On each value, increment one counter in every row.',
          'Estimate a count as the minimum of its d counters.',
          'If exact counts are required, shard values by hash across machines and count each shard separately.',
        ],
        time: 'O(n · d)',
        space: 'O(w · d)',
      },
    },
  ],

  'heap-operations': [
    {
      id: 'max-heap',
      question: 'How would you turn this into a max-heap without writing a second class?',
      nudge:
        'Every sift-up and sift-down decision is one comparison between two values. What if that comparison were a parameter?',
      answer: {
        idea: 'Route every parent/child comparison through one comparator; reversing it keeps the largest value at the root, so extract returns maxima.',
        steps: [
          'Replace each < or <= between heap values with a call to compare(a, b).',
          'Pass a reversed comparator to get a max-heap.',
          'Leave sift-up and sift-down otherwise unchanged.',
        ],
        time: 'O(log n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Same insert and extract calls, but extract must remove and return the largest value.',
        cases: [
          {
            id: 'script1',
            label: 'insert 5,3,8,1,4 · extract×2',
            input: {
              ops: [insert(5), insert(3), insert(8), insert(1), insert(4), extract, extract],
            },
            comparator: exact([8, 5]),
          },
          {
            id: 'script2',
            label: 'insert 9,6,2,7 · extract · insert 1 · extract',
            input: {
              ops: [insert(9), insert(6), insert(2), insert(7), extract, insert(1), extract],
            },
            comparator: exact([9, 7]),
          },
          {
            id: 'script4',
            label: 'insert 7 · extract · insert 3,3 · extract×2',
            input: { ops: [insert(7), extract, insert(3), insert(3), extract, extract] },
            comparator: exact([7, 3, 3]),
          },
          {
            id: 'new-max',
            label: 'insert 2,10 · extract · insert 5,12 · extract×2',
            input: {
              ops: [insert(2), insert(10), extract, insert(5), insert(12), extract, extract],
            },
            comparator: exact([10, 12, 5]),
          },
        ],
      },
    },
    {
      id: 'heapify',
      question: 'Given all the values up front, can you build the heap faster than n inserts?',
      nudge:
        'Leaves are already valid heaps. If you repair nodes from the bottom up, how far does most of the work have to sink?',
      answer: {
        idea: 'Bottom-up heapify sifts down each internal node from the last parent to the root; most nodes sit near the bottom and move only a few levels, so the total is linear.',
        steps: [
          'Copy the values into the array.',
          'For i from n/2 - 1 down to 0, sift down index i.',
          'The array is now a valid heap.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'kth-largest-stream',
      question: 'How would you use a heap to track the k-th largest value in a stream?',
      nudge:
        'Values below the current top k never matter again. Which kind of heap, and of what size, keeps exactly the ones that do?',
      answer: {
        idea: 'Keep a min-heap of the k largest values seen; its root is the k-th largest, and a new value larger than the root replaces it.',
        steps: [
          'Insert values until the heap holds k.',
          'For each new value larger than the root, extract the root and insert the value.',
          'Report the root as the k-th largest.',
        ],
        time: 'O(log k)',
        space: 'O(k)',
      },
    },
  ],

  'prep-intervals-merge-intervals': [
    {
      id: 'insert-interval',
      question:
        'Given non-overlapping intervals sorted by start, how do you insert a new interval?',
      nudge:
        'The list is already sorted, so do not sort again. Split it into three runs relative to the new interval.',
      answer: {
        idea: 'Copy every interval that ends before the new one starts, absorb every interval that overlaps it into one merged interval, then copy the rest.',
        steps: [
          'Append intervals whose end < new start.',
          'While an interval’s start ≤ new end, widen the new interval to cover it.',
          'Append the merged interval, then the remaining intervals.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
    },
    {
      id: 'free-gaps',
      question:
        'Can you return the gaps that no interval covers, between the first start and the last end?',
      nudge:
        'Merge first. Once the blocks are merged and sorted, where does each gap begin and end?',
      answer: {
        idea: 'After merging, every gap runs from one merged block’s end to the next block’s start.',
        steps: [
          'Sort by start and merge overlapping or touching intervals.',
          'For each consecutive pair of merged blocks, emit [previous end, next start].',
          'Return the gaps in order; the list is empty when everything merges into one block.',
        ],
        time: 'O(n log n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return the uncovered gaps [end, nextStart] between the merged intervals, sorted by start.',
        cases: [
          {
            id: 'mi1',
            label: '[1,3] [2,6] [8,10] [15,18]',
            input: {
              intervals: [
                [1, 3],
                [2, 6],
                [8, 10],
                [15, 18],
              ],
            },
            comparator: exact([
              [6, 8],
              [10, 15],
            ]),
          },
          {
            id: 'touching',
            label: '[1,4] [4,5] (touching leaves no gap)',
            input: {
              intervals: [
                [1, 4],
                [4, 5],
              ],
            },
            comparator: noneFound(),
          },
          {
            id: 'unsorted',
            label: '[5,6] [1,2] (unsorted)',
            input: {
              intervals: [
                [5, 6],
                [1, 2],
              ],
            },
            comparator: exact([[2, 5]]),
          },
          {
            id: 'mixed',
            label: '[7,9] [1,3] [2,4] [10,12]',
            input: {
              intervals: [
                [7, 9],
                [1, 3],
                [2, 4],
                [10, 12],
              ],
            },
            comparator: exact([
              [4, 7],
              [9, 10],
            ]),
          },
          {
            id: 'single',
            label: '[1,2] alone',
            input: { intervals: [[1, 2]] },
            comparator: noneFound(),
          },
        ],
      },
    },
    {
      id: 'stream',
      question:
        'What if intervals arrive one at a time and you must keep the merged set current after each?',
      nudge:
        'Re-sorting on every arrival costs O(n log n) each time. Which ordered structure finds a new interval’s neighbours quickly?',
      answer: {
        idea: 'Keep the merged intervals in a balanced ordered map keyed by start; each arrival finds its overlapping neighbours with floor and ceiling lookups, merges them, and removes the absorbed entries.',
        steps: [
          'Look up the floor entry by start and merge with it if it overlaps.',
          'Walk the ceiling entries that start at or before the new end, merging and removing each.',
          'Insert the merged interval.',
        ],
        time: 'O(log n)',
        space: 'O(n)',
      },
    },
  ],

  'reverse-linked-list': [
    {
      id: 'recursive',
      question: 'Can you reverse the list recursively?',
      nudge:
        'Trust the call to reverse everything after head. When it returns, where is head.next now, and what should it point to?',
      answer: {
        idea: 'Reverse the rest first; the old next node is now the tail of the reversed rest, so point it back at head and clear head’s own link.',
        steps: [
          'Return head when it is null or has no next node.',
          'newHead = reverse(head.next).',
          'Set head.next.next = head and head.next = null.',
          'Return newHead.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
    },
    {
      id: 'reverse-between',
      question: 'What if you must reverse only the nodes from position left to position right?',
      nudge:
        'Walk to the node just before left first. Then reuse the same pointer flip, but only right - left times.',
      answer: {
        idea: 'With a dummy head, stop at the node before position left, then repeatedly move the node after the sublist’s current head to the front of the sublist.',
        steps: [
          'Point a dummy at head and walk prev to position left - 1.',
          'Let curr = prev.next.',
          'Repeat right - left times: move curr.next to directly after prev.',
          'Return dummy.next.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'swap-pairs',
      question: 'Can you reverse the list in groups of two, swapping each adjacent pair?',
      nudge:
        'Handle one pair at a time with a pointer to the node before it. Which three links change for each pair?',
      answer: {
        idea: 'With a dummy before head, take the two nodes after prev, swap them by relinking three pointers, and move prev two nodes on; an odd last node stays put.',
        steps: [
          'Set dummy.next = head and prev = dummy.',
          'While prev.next and prev.next.next exist, let a = prev.next and b = a.next.',
          'Set a.next = b.next, b.next = a, prev.next = b.',
          'Move prev to a; return dummy.next.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Return the head after swapping every two adjacent nodes; an odd last node stays in place.',
        cases: [
          {
            id: 'five',
            label: '1 2 3 4 5 (odd tail)',
            input: { values: [1, 2, 3, 4, 5] },
            comparator: exact(list(2, 1, 4, 3, 5)),
          },
          {
            id: 'four',
            label: '7 1 9 4',
            input: { values: [7, 1, 9, 4] },
            comparator: exact(list(1, 7, 4, 9)),
          },
          { id: 'two', label: '1 2', input: { values: [1, 2] }, comparator: exact(list(2, 1)) },
          {
            id: 'one',
            label: '8 (single node)',
            input: { values: [8] },
            comparator: exact(list(8)),
          },
          { id: 'empty', label: 'empty list', input: { values: [] }, comparator: exact(list()) },
        ],
      },
    },
  ],

  'prep-matrices-search-in-sorted-matrix': [
    {
      id: 'fully-sorted',
      question:
        'What if each row starts after the previous row ends, so the whole matrix is sorted?',
      nudge:
        'Read the rows end to end and you get one sorted array. Can you binary search it without building it?',
      answer: {
        idea: 'Treat the matrix as a virtual sorted array of m · n values and binary search it, mapping index k to row k / n and column k % n.',
        steps: [
          'Set lo = 0 and hi = m · n - 1.',
          'Read mid as mat[mid / n][mid % n].',
          'Narrow as in binary search; return [mid / n, mid % n] on a hit, else [-1, -1].',
        ],
        time: 'O(log(m · n))',
        space: 'O(1)',
      },
    },
    {
      id: 'count-at-most',
      question: 'Can you count how many values are less than or equal to key?',
      nudge:
        'Walk a staircase from a corner. When the current value is small enough, what do you learn about the rest of its column?',
      answer: {
        idea: 'Start at the bottom-left: if mat[i][j] <= key, every value above it in column j is too, so add i + 1 and move right; otherwise move up.',
        steps: [
          'Set i = m - 1, j = 0, count = 0.',
          'If mat[i][j] <= key, add i + 1 and move right.',
          'Otherwise move up.',
          'Return count once you leave the matrix.',
        ],
        time: 'O(m + n)',
        space: 'O(1)',
      },
      check: {
        contract: 'Return how many matrix values are less than or equal to key.',
        cases: [
          {
            id: 'mid',
            label: '4×4 · key 29',
            input: { mat: SORTED_MATRIX, key: 29 },
            comparator: exact(13),
          },
          {
            id: 'low',
            label: '4×4 · key 5',
            input: { mat: SORTED_MATRIX, key: 5 },
            comparator: exact(2),
          },
          {
            id: 'below-all',
            label: '4×4 · key 0',
            input: { mat: SORTED_MATRIX, key: 0 },
            comparator: exact(0),
          },
          {
            id: 'above-all',
            label: '4×4 · key 40',
            input: { mat: SORTED_MATRIX, key: 40 },
            comparator: exact(16),
          },
          {
            id: 'duplicates',
            label: '[[1,2],[2,3]] · key 2',
            input: {
              mat: [
                [1, 2],
                [2, 3],
              ],
              key: 2,
            },
            comparator: exact(3),
          },
        ],
      },
    },
    {
      id: 'kth-smallest',
      question: 'How would you find the k-th smallest value in the matrix?',
      nudge:
        'Suppose you can count values ≤ x in linear time. Is there a range of x you could binary search over?',
      answer: {
        idea: 'Binary search on values between mat[0][0] and mat[m-1][n-1]: the smallest x with at least k values ≤ x is the k-th smallest.',
        steps: [
          'Set lo to the smallest value and hi to the largest.',
          'For mid, count values ≤ mid with the staircase walk.',
          'If the count is below k, set lo = mid + 1; otherwise hi = mid.',
          'Return lo.',
        ],
        time: 'O((m + n) log(max - min))',
        space: 'O(1)',
      },
    },
  ],

  'prep-prefix-sum-subarray-sum-equals-k': [
    {
      id: 'positive-only',
      question: 'What if every number is positive?',
      nudge:
        'With only positive numbers, growing a window raises its sum and shrinking lowers it. Do you still need the map?',
      answer: {
        idea: 'Use a sliding window: extend right, shrink from the left while the sum exceeds k, and count a hit whenever the sum equals k.',
        steps: [
          'Set left = 0 and sum = 0.',
          'Add nums[right]; while sum > k, subtract nums[left] and advance left.',
          'Count the window when sum == k.',
          'Return the count.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'longest',
      question: 'Can you return the length of the longest subarray that sums to k?',
      nudge:
        'The same prefix-sum lookup still finds the subarrays. To make them long, which index of each prefix sum should you keep?',
      answer: {
        idea: 'Store the first index where each prefix sum appears; at index i, if sum - k first appeared at j, the subarray (j, i] sums to k and has length i - j.',
        steps: [
          'Map prefix sum 0 to index -1.',
          'For each i, update sum and look up sum - k; keep the longest i - j.',
          'Store sum → i only if sum is not in the map yet.',
          'Return the best length, or 0 if none.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
      check: {
        contract:
          'Return the length of the longest contiguous subarray whose sum equals k, or 0 if none.',
        cases: [
          {
            id: 'ssk1',
            label: '[1,1,1], k=2',
            input: { nums: [1, 1, 1], k: 2 },
            comparator: exact(2),
          },
          {
            id: 'ssk2',
            label: '[3,4,7,2,-3,1,4,2], k=7',
            input: { nums: [3, 4, 7, 2, -3, 1, 4, 2], k: 7 },
            comparator: exact(4),
          },
          {
            id: 'cancel',
            label: '[1,-1,5,-2,3], k=3',
            input: { nums: [1, -1, 5, -2, 3], k: 3 },
            comparator: exact(4),
          },
          {
            id: 'negatives',
            label: '[-2,-1,2,1], k=1',
            input: { nums: [-2, -1, 2, 1], k: 1 },
            comparator: exact(2),
          },
          {
            id: 'none',
            label: '[1,2,3], k=7',
            input: { nums: [1, 2, 3], k: 7 },
            comparator: exact(0),
          },
        ],
      },
    },
    {
      id: 'divisible',
      question: 'What if you must count the subarrays whose sum is divisible by k instead?',
      nudge:
        'Two prefix sums bound a divisible subarray exactly when they share something. Careful: what does % do to negative sums?',
      answer: {
        idea: 'Count prefix sums by their remainder mod k; each new prefix pairs with every earlier prefix that has the same remainder.',
        steps: [
          'Start with count[0] = 1 and sum = 0.',
          'For each x, add it to sum and compute r = ((sum % k) + k) % k.',
          'Add count[r] to the answer, then increment count[r].',
          'Return the answer.',
        ],
        time: 'O(n)',
        space: 'O(k)',
      },
      check: {
        contract:
          'Return the number of contiguous subarrays whose sum is divisible by k (k is never 0).',
        cases: [
          {
            id: 'classic',
            label: '[4,5,0,-2,-3,1], k=5',
            input: { nums: [4, 5, 0, -2, -3, 1], k: 5 },
            comparator: exact(7),
          },
          { id: 'none', label: '[5], k=9', input: { nums: [5], k: 9 }, comparator: exact(0) },
          {
            id: 'negatives',
            label: '[1,-1,1,-1], k=2',
            input: { nums: [1, -1, 1, -1], k: 2 },
            comparator: exact(4),
          },
          {
            id: 'all',
            label: '[-3,3,6], k=3 (every subarray)',
            input: { nums: [-3, 3, 6], k: 3 },
            comparator: exact(6),
          },
          {
            id: 'ssk2',
            label: '[3,4,7,2,-3,1,4,2], k=7',
            input: { nums: [3, 4, 7, 2, -3, 1, 4, 2], k: 7 },
            comparator: exact(7),
          },
        ],
      },
    },
  ],

  'prep-sliding-window-minimum-window-substring': [
    {
      id: 'in-order',
      question: 'What if t’s characters must appear in the window in order, as a subsequence?',
      nudge:
        'Counts no longer capture order. Once a forward scan has matched all of t, can a backward walk from that end tighten the start?',
      answer: {
        idea: 'Scan forward matching t as a subsequence; at each full match, walk backward from the end matching t in reverse to find the latest start, keep the shorter window, and resume just after that start.',
        steps: [
          'Advance i through s, moving j through t on each matching character.',
          'When j reaches the end of t, set end = i and walk back matching t from its last character to find start.',
          'Keep the shortest window, the leftmost on ties.',
          'Resume the forward scan at start + 1 with j = 0.',
        ],
        time: 'O(|s| · |t|)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Return the shortest substring of s that contains t as a subsequence (leftmost on ties), or "" if none.',
        cases: [
          {
            id: 'classic',
            label: 's="abcdebdde", t="bde"',
            input: { s: 'abcdebdde', t: 'bde' },
            comparator: exact('bcde'),
          },
          {
            id: 'mw1',
            label: 's="ADBECBANC", t="ABC"',
            input: { s: 'ADBECBANC', t: 'ABC' },
            comparator: exact('ADBEC'),
          },
          {
            id: 'mw2',
            label: 's="aa", t="aa"',
            input: { s: 'aa', t: 'aa' },
            comparator: exact('aa'),
          },
          {
            id: 'wrong-order',
            label: 's="aab", t="ba"',
            input: { s: 'aab', t: 'ba' },
            comparator: exact(''),
          },
          {
            id: 'repeat',
            label: 's="cnhczmccqouqadqtmjjzl", t="mm"',
            input: { s: 'cnhczmccqouqadqtmjjzl', t: 'mm' },
            comparator: exact('mccqouqadqtm'),
          },
        ],
      },
    },
    {
      id: 'any-alphabet',
      question: 'What if s and t can contain any Unicode characters, not just ASCII?',
      nudge:
        'A fixed 128-slot array assumes the alphabet. What gives the same O(1) count updates for any character?',
      answer: {
        idea: 'Swap the array for a hash map from code point to needed count, and step through code points rather than bytes or UTF-16 units so surrogate pairs stay whole.',
        steps: [
          'Count t’s code points in a map.',
          'Run the same expand-and-shrink window, updating counts only for characters in the map.',
          'Track the best window in code-point indices and slice by them.',
        ],
        time: 'O(|s| + |t|)',
        space: 'O(|t|)',
      },
    },
    {
      id: 'sparse-filtered-positions',
      question:
        'What if s is very long and almost none of its characters appear in t—can you avoid scanning every index twice with the left pointer?',
      nudge:
        'Only indices whose character belongs to t can ever start or end a minimal window. What if the window stepped through a filtered list of (index, char) pairs?',
      answer: {
        idea: 'Pre-filter s into a compact list of (originalIndex, char) pairs for characters present in t, then slide left and right over that filtered list while measuring window length using originalIndex.',
        steps: [
          'Collect filtered = [(i, s[i]) for i where s[i] is in need].',
          'Advance right and left over filtered instead of raw indices of s.',
          'Compute candidate window span as filtered[right].index - filtered[left].index + 1.',
        ],
        time: 'O(|s| + |t|)',
        space: 'O(|s|)',
      },
    },
  ],

  'prep-sorting-3sum': [
    {
      id: 'four-sum',
      question: 'Can you extend it to return every unique quadruplet that sums to 0?',
      nudge:
        '3Sum fixed one value and ran two pointers. What changes if you fix two values instead, keeping the same duplicate skips?',
      answer: {
        idea: 'Sort, fix the first two positions with nested loops that skip repeated values at each level, and finish with a two-pointer scan for the remaining pair.',
        steps: [
          'Sort nums.',
          'Loop i, then j > i, skipping a value equal to the previous one at each level.',
          'Two-pointer scan l = j + 1, r = n - 1 for -(nums[i] + nums[j]).',
          'On a hit, record it and skip duplicates on both pointers.',
        ],
        time: 'O(n³)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Return every unique quadruplet [a, b, c, d] from four different positions with a + b + c + d = 0, in any order.',
        cases: [
          {
            id: 'classic',
            label: '[1,0,-1,0,-2,2]',
            input: { nums: [1, 0, -1, 0, -2, 2] },
            comparator: unorderedSets([
              [-2, -1, 1, 2],
              [-2, 0, 0, 2],
              [-1, 0, 0, 1],
            ]),
          },
          {
            id: 'zeros',
            label: '[0,0,0,0,0]',
            input: { nums: [0, 0, 0, 0, 0] },
            comparator: unorderedSets([[0, 0, 0, 0]]),
          },
          {
            id: 'too-short',
            label: '[1,2,3]',
            input: { nums: [1, 2, 3] },
            comparator: noneFound(),
          },
          {
            id: 'twins',
            label: '[2,2,-2,-2,0]',
            input: { nums: [2, 2, -2, -2, 0] },
            comparator: unorderedSets([[-2, -2, 2, 2]]),
          },
          {
            id: 'one',
            label: '[-3,-1,0,2,4,5]',
            input: { nums: [-3, -1, 0, 2, 4, 5] },
            comparator: unorderedSets([[-3, -1, 0, 4]]),
          },
        ],
      },
    },
    {
      id: 'closest',
      question: 'What if you need the triplet sum closest to a given target instead of exactly 0?',
      nudge:
        'The two-pointer walk still moves toward the target. What do you remember at every step instead of collecting hits?',
      answer: {
        idea: 'Sort, fix each i, and run two pointers on the rest while tracking the sum with the smallest |sum - target|; move l right when the sum is low and r left when it is high.',
        steps: [
          'Sort nums and start best at nums[0] + nums[1] + nums[2].',
          'For each i, set l = i + 1 and r = n - 1.',
          'Update best when |sum - target| shrinks; return at once on an exact hit.',
          'Move l or r toward the target.',
        ],
        time: 'O(n²)',
        space: 'O(1)',
      },
    },
    {
      id: 'no-sort',
      question: 'Can you solve it without sorting the input?',
      nudge:
        'With the first value fixed, the rest is a two-sum. What does two-sum use on unsorted input, and how do you then drop repeated triplets?',
      answer: {
        idea: 'For each i, run hash-set two-sum on the values after it for -nums[i], and deduplicate triplets by storing each one in sorted form in a set.',
        steps: [
          'For each i, start an empty seen set.',
          'For each j > i, if -(nums[i] + nums[j]) is in seen, add the sorted triplet to a result set.',
          'Add nums[j] to seen.',
          'Return the result set.',
        ],
        time: 'O(n²)',
        space: 'O(n)',
      },
    },
  ],

  'prep-stacks-queues-validate-parentheses': [
    {
      id: 'single-type-constant-space',
      question: 'If the string only has ( and ), can you validate it in O(1) extra space?',
      nudge:
        'With one bracket type the stack only ever holds copies of (. What single number tells you everything the stack would?',
      answer: {
        idea: 'Replace the stack with a counter of open brackets: increment on (, decrement on ), fail if it ever goes negative, and require zero at the end.',
        steps: [
          'Set open = 0.',
          'On ( increment open; on ) decrement it and return false if it drops below 0.',
          'Return open == 0.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'min-additions',
      question: 'If the string only has ( and ), how few brackets must you add to make it valid?',
      nudge:
        'Scan left to right with an open count. What does a ) with nothing to close cost you, and what is still open at the end?',
      answer: {
        idea: 'Every ) with no open bracket needs one added (, and every ( still open at the end needs one added ), so the answer is the sum of both.',
        steps: [
          'Set open = 0 and added = 0.',
          'On ( increment open.',
          'On ) decrement open if it is positive; otherwise increment added.',
          'Return added + open.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'str has only ( and ); return the minimum number of brackets to insert so it becomes valid.',
        cases: [
          { id: 'extra-close', label: '"())"', input: { str: '())' }, comparator: exact(1) },
          { id: 'all-open', label: '"((("', input: { str: '(((' }, comparator: exact(3) },
          { id: 'valid', label: '"()"', input: { str: '()' }, comparator: exact(0) },
          { id: 'backwards', label: '")("', input: { str: ')(' }, comparator: exact(2) },
          { id: 'mixed', label: '"()))(("', input: { str: '()))((' }, comparator: exact(4) },
        ],
      },
    },
    {
      id: 'longest-valid',
      question:
        'If the string only has ( and ), what is the length of its longest valid substring?',
      nudge:
        'Push indices instead of characters. After a match, the index left on top of the stack marks where the current valid run begins.',
      answer: {
        idea: 'Keep a stack of indices seeded with -1; on ) pop, and if the stack empties push the current index as a new barrier, otherwise the valid run ends here with length i minus the new top.',
        steps: [
          'Push -1.',
          'On ( push i.',
          'On ) pop; if the stack is empty push i, else best = max(best, i - top).',
          'Return best.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
      check: {
        contract: 'str has only ( and ); return the length of its longest well-formed substring.',
        cases: [
          { id: 'open-first', label: '"(()"', input: { str: '(()' }, comparator: exact(2) },
          { id: 'middle', label: '")()())"', input: { str: ')()())' }, comparator: exact(4) },
          { id: 'broken', label: '"()(()"', input: { str: '()(()' }, comparator: exact(2) },
          { id: 'whole', label: '"(()())"', input: { str: '(()())' }, comparator: exact(6) },
          { id: 'empty', label: '""', input: { str: '' }, comparator: exact(0) },
        ],
      },
    },
  ],

  'prep-strings-is-palindrome': [
    {
      id: 'one-deletion',
      question: 'Can it become a palindrome if you may delete at most one character?',
      nudge:
        'Run the two pointers until the first mismatch. At that point only two deletions are worth trying.',
      answer: {
        idea: 'Walk inward as before; at the first mismatch the string works only if skipping the left character or skipping the right one leaves a palindrome.',
        steps: [
          'Move l and r inward, skipping non-alphanumerics and comparing case-insensitively.',
          'On the first mismatch, check the ranges [l + 1, r] and [l, r - 1] with the same rule.',
          'Return true if either range is a palindrome, or if no mismatch occurs.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Ignore non-alphanumerics and case as before; return true if deleting at most one kept character makes s a palindrome.',
        cases: [
          { id: 'delete-inner', label: '"abca"', input: { s: 'abca' }, comparator: exact(true) },
          { id: 'noisy', label: '"Ab_ca!"', input: { s: 'Ab_ca!' }, comparator: exact(true) },
          { id: 'race', label: '"race"', input: { s: 'race' }, comparator: exact(false) },
          { id: 'edge-delete', label: '"deeee"', input: { s: 'deeee' }, comparator: exact(true) },
          { id: 'two-needed', label: '"abc"', input: { s: 'abc' }, comparator: exact(false) },
        ],
      },
    },
    {
      id: 'permutation',
      question: 'Could any rearrangement of its letters and digits form a palindrome?',
      nudge:
        'A palindrome mirrors around its centre. How many characters may appear an odd number of times?',
      answer: {
        idea: 'A rearrangement can be a palindrome exactly when at most one cleaned character has an odd count.',
        steps: [
          'Lower-case letters and skip non-alphanumerics.',
          'Toggle each character in a set: add it if absent, remove it if present.',
          'Return true if at most one character is left in the set.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
      check: {
        contract:
          'Ignore non-alphanumerics and case; return true if the remaining characters can be rearranged into a palindrome.',
        cases: [
          { id: 'phrase', label: '"Tact Coa"', input: { s: 'Tact Coa' }, comparator: exact(true) },
          { id: 'race', label: '"race"', input: { s: 'race' }, comparator: exact(false) },
          { id: 'one-odd', label: '"aab"', input: { s: 'aab' }, comparator: exact(true) },
          { id: 'two-odd', label: '"ab"', input: { s: 'ab' }, comparator: exact(false) },
          {
            id: 'nothing',
            label: '".,," (no letters or digits)',
            input: { s: '.,,' },
            comparator: exact(true),
          },
        ],
      },
    },
    {
      id: 'linked-list',
      question:
        'What if the characters come as a singly linked list and you may use only O(1) extra space?',
      nudge:
        'You cannot walk backward from the tail. Could you make the second half walk toward the middle instead?',
      answer: {
        idea: 'Find the middle with slow and fast pointers, reverse the second half in place, compare the halves node by node, then restore the list.',
        steps: [
          'Advance slow by one and fast by two to find the middle.',
          'Reverse the list from the middle onward.',
          'Compare the first half with the reversed second half.',
          'Reverse the second half back before returning.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
  ],

  'tree-traversals': [
    {
      id: 'iterative-inorder',
      question: 'Can you do the in-order traversal without recursion?',
      nudge:
        'Recursion keeps the path back up on its call stack. What would you push while walking left, and when do you pop?',
      answer: {
        idea: 'Simulate the call stack: push nodes while walking left, pop one to visit it, then continue from its right child.',
        steps: [
          'Set curr = root with an empty stack.',
          'While curr is not null, push it and go left.',
          'Pop a node, visit it, and set curr to its right child.',
          'Repeat while curr or the stack is non-empty.',
        ],
        time: 'O(n)',
        space: 'O(h)',
      },
    },
    {
      id: 'morris',
      question: 'Can you traverse in-order using O(1) extra space?',
      nudge:
        'Every left subtree has a rightmost node whose right pointer is empty. What if it temporarily pointed back up to you?',
      answer: {
        idea: 'Morris traversal threads each node’s in-order predecessor back to it, so the walk can climb out of a left subtree without a stack, and removes each thread on the second visit.',
        steps: [
          'If curr has no left child, visit it and go right.',
          'Otherwise find pred, the rightmost node of curr’s left subtree.',
          'If pred.right is null, set it to curr and go left.',
          'Otherwise reset pred.right to null, visit curr, and go right.',
        ],
        time: 'O(n)',
        space: 'O(1)',
      },
    },
    {
      id: 'rebuild',
      question:
        'Given the pre-order and in-order lists of a tree with distinct values, can you rebuild the tree?',
      nudge:
        'Pre-order names the root first. Where does that root sit in the in-order list, and what does that position split apart?',
      answer: {
        idea: 'The next pre-order value is the root; its position in the in-order list splits the remaining values into the left and right subtrees, which are rebuilt recursively.',
        steps: [
          'Map each value to its in-order index.',
          'Take the next pre-order value as the root.',
          'Build the left subtree from the in-order range left of it, then the right subtree from the range right of it.',
          'Return the root.',
        ],
        time: 'O(n)',
        space: 'O(n)',
      },
    },
  ],

  'prep-tries-implement-trie-methods': [
    {
      id: 'wildcard',
      question: 'What if search must accept . as a wildcard that matches any one letter?',
      nudge:
        'A letter still follows exactly one edge. A . could follow any of them, so how many paths might one search have to explore?',
      answer: {
        idea: 'Make search recursive: a letter follows its one child edge, while . tries every existing child and succeeds if any branch matches the rest of the word.',
        steps: [
          'dfs(node, i): if i == word.length, return node.isEnd.',
          'For a letter, follow that child or return false if it is missing.',
          'For ., return true if dfs(child, i + 1) succeeds for any non-null child.',
          'Leave insert and startsWith unchanged.',
        ],
        time: 'O(26^L)',
        space: 'O(L)',
      },
      check: {
        contract:
          'Same insert, search and startsWith calls, but search treats . as any single letter.',
        cases: [
          {
            id: 'ad-words',
            label: 'bad, dad, mad · search pad, bad, .ad, b..',
            input: {
              ops: [
                insertWord('bad'),
                insertWord('dad'),
                insertWord('mad'),
                search('pad'),
                search('bad'),
                search('.ad'),
                search('b..'),
              ],
            },
            comparator: exact([false, true, true, true]),
          },
          {
            id: 'single-letter',
            label: 'a · search ., a. · startsWith a',
            input: { ops: [insertWord('a'), search('.'), search('a.'), startsWith('a')] },
            comparator: exact([true, false, true]),
          },
          {
            id: 'lengths',
            label: 'app, apple · dots must match length',
            input: {
              ops: [
                insertWord('app'),
                insertWord('apple'),
                search('ap.'),
                search('a..l.'),
                search('....'),
                search('.....'),
              ],
            },
            comparator: exact([true, true, false, true]),
          },
          {
            id: 'empty-trie',
            label: 'search . before and after insert b',
            input: { ops: [search('.'), insertWord('b'), search('.')] },
            comparator: exact([false, true]),
          },
        ],
      },
    },
    {
      id: 'count-prefix',
      question: 'How would you count how many inserted words start with a given prefix?',
      nudge:
        'Walking to the prefix node already costs O(prefix). What could each node store so you never explore below it?',
      answer: {
        idea: 'Keep a pass-through counter on every node, incremented along the path on each insert; the answer for a prefix is the counter on its last node.',
        steps: [
          'On insert, increment count at every node on the path.',
          'To query, walk the prefix and return 0 if an edge is missing.',
          'Otherwise return the last node’s count.',
        ],
        time: 'O(L)',
        space: 'O(N)',
      },
    },
    {
      id: 'delete',
      question: 'How would you delete a word without breaking other words that share its prefix?',
      nudge:
        'Clearing the end mark is easy. Which nodes on the path can you actually free, and how do you know, working bottom-up?',
      answer: {
        idea: 'Clear isEnd at the word’s last node, then on the way back up remove each node that has no children and does not end another word.',
        steps: [
          'Recurse to the word’s last node; return false if the word is absent.',
          'Clear its isEnd flag.',
          'On the way back up, drop the child pointer when that child has no children and no isEnd.',
          'Stop pruning at the first node that is still needed.',
        ],
        time: 'O(L)',
        space: 'O(L)',
      },
    },
  ],
};

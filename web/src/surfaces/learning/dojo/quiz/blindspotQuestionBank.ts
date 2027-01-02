import {
  problemRoom,
  problemRoomLine,
  requireMemoryTopic,
  topicGuideLine,
} from '@/lib/memory/memoryLanguage';

export type ExtendedBlindspotQuestionDef = {
  readonly id: string;
  readonly category: string;
  readonly topicId: string;
  readonly problemRoomId?: string;
  readonly question: string;
  readonly options: { readonly label: string; readonly text: string; readonly correct: boolean }[];
  readonly explanation: string;
};

export type ExtendedBlindspotQuestion = ExtendedBlindspotQuestionDef & {
  readonly roomName: string;
  readonly spatialCue: string;
};

function enrichCue(
  def: ExtendedBlindspotQuestionDef,
): Pick<ExtendedBlindspotQuestion, 'roomName' | 'spatialCue'> {
  const topic = requireMemoryTopic(def.topicId);
  const room = def.problemRoomId ? problemRoom(def.problemRoomId) : null;
  return {
    roomName: topic.hall ?? topic.label,
    spatialCue: room
      ? `${room.title} room — ${problemRoomLine(room)}. ${room.cue}`
      : `${topicGuideLine(topic)}. ${topic.cue}`,
  };
}

/** 20 additional high-signal interview trap questions beyond the 5 core analytics items (= 25 total). */
const EXTENDED_DEFS: readonly ExtendedBlindspotQuestionDef[] = [
  {
    id: 'binary-search-rotated-min',
    category: 'Binary Search',
    topicId: 'binary-search',
    question:
      'In Find Minimum in Rotated Sorted Array, if nums[mid] > nums[high], where must the minimum lie?',
    options: [
      { label: 'A', text: 'Strictly to the right of mid (low = mid + 1)', correct: true },
      { label: 'B', text: 'At or to the left of mid (high = mid)', correct: false },
      { label: 'C', text: 'Always at index 0', correct: false },
      { label: 'D', text: 'Exactly at mid - 1', correct: false },
    ],
    explanation:
      'If nums[mid] > nums[high], the drop (rotation pivot) must occur strictly after mid, so mid itself cannot be the minimum.',
  },
  {
    id: 'binary-search-answer-space',
    category: 'Binary Search',
    topicId: 'binary-search',
    question:
      'When binary searching on the answer space [lo, hi] for the MINIMUM feasible value, what is the update when feasible(mid) is true?',
    options: [
      { label: 'A', text: 'lo = mid + 1', correct: false },
      { label: 'B', text: 'hi = mid (keep mid as a valid candidate)', correct: true },
      { label: 'C', text: 'hi = mid - 1 (discard mid)', correct: false },
      { label: 'D', text: 'Return mid immediately', correct: false },
    ],
    explanation:
      'Because mid works, no value > mid can be a smaller valid answer, but mid itself might be optimal, so set hi = mid.',
  },
  {
    id: 'toposort-kahn-queue',
    category: 'Topological Sort',
    topicId: 'topological-sort',
    problemRoomId: 'course-schedule',
    question:
      'In Course Schedule using Kahn’s BFS algorithm, how do you detect that a cycle prevents finishing all courses?',
    options: [
      { label: 'A', text: 'A node has outdegree > 1', correct: false },
      {
        label: 'B',
        text: 'The total number of popped nodes is strictly less than numCourses',
        correct: true,
      },
      { label: 'C', text: 'The initial queue size is greater than 1', correct: false },
      { label: 'D', text: 'Any node has indegree equal to 1', correct: false },
    ],
    explanation:
      'Nodes inside a cycle (or downstream of one) never drop to indegree 0, so fewer than numCourses nodes are processed.',
  },
  {
    id: 'union-find-complexity',
    category: 'Union-Find',
    topicId: 'union-find',
    question:
      'Combining path compression with union by rank gives what amortized time per find/union?',
    options: [
      { label: 'A', text: 'O(log n)', correct: false },
      { label: 'B', text: 'O(n)', correct: false },
      { label: 'C', text: 'O(α(n)) — effectively constant (≤ 4 in practice)', correct: true },
      { label: 'D', text: 'O(√n)', correct: false },
    ],
    explanation:
      'The inverse Ackermann function α(n) grows so slowly that α(n) ≤ 4 for every physically realizable input size.',
  },
  {
    id: 'dp-knapsack-direction',
    category: 'Dynamic Programming',
    topicId: 'dynamic-programming',
    question:
      'In 1D space-optimized 0/1 Knapsack, why must the capacity loop run backwards (from W down to weight)?',
    options: [
      {
        label: 'A',
        text: 'So dp[w - weight] still holds the previous row value and each item is used at most once',
        correct: true,
      },
      { label: 'B', text: 'Because forward loops overflow memory', correct: false },
      { label: 'C', text: 'To allow taking the same item unlimited times', correct: false },
      { label: 'D', text: 'Because weights must be sorted descending', correct: false },
    ],
    explanation:
      'Iterating forward reads values updated in the current iteration (unbounded knapsack); iterating backwards guarantees 0/1 usage.',
  },
  {
    id: 'dp-coin-combos-vs-perms',
    category: 'Dynamic Programming',
    topicId: 'dynamic-programming',
    question:
      'In Coin Change II (counting distinct combinations, order does NOT matter), which loop goes on the outside?',
    options: [
      { label: 'A', text: 'Outer loop over amounts 1..target, inner over coins', correct: false },
      {
        label: 'B',
        text: 'Outer loop over coins, inner loop over amounts coin..target',
        correct: true,
      },
      { label: 'C', text: 'Either order produces the exact same count', correct: false },
      { label: 'D', text: 'Sort coins descending and take greedily', correct: false },
    ],
    explanation:
      'Iterating coins on the outside enforces a fixed coin order so [1, 2] and [2, 1] are counted once as combinations rather than permutations.',
  },
  {
    id: 'hash-map-lru-evict',
    category: 'Hash Map + DLL',
    topicId: 'hash-maps',
    problemRoomId: 'lru-cache-core',
    question:
      'Why does an O(1) LRU Cache pair a Hash Map with a Doubly Linked List instead of a Singly Linked List?',
    options: [
      { label: 'A', text: 'A doubly linked list uses half as much memory', correct: false },
      {
        label: 'B',
        text: 'Detaching an arbitrary middle node on get/put requires O(1) access to node.prev',
        correct: true,
      },
      { label: 'C', text: 'Singly linked lists cannot store key-value pairs', correct: false },
      { label: 'D', text: 'Hash maps only work with doubly linked pointers', correct: false },
    ],
    explanation:
      'Without a prev pointer, removing a hit node from the middle of the list would require an O(n) traversal to find its predecessor.',
  },
  {
    id: 'bfs-visited-timing',
    category: 'BFS & Queues',
    topicId: 'stacks-queues',
    problemRoomId: 'prep-trees-level-order',
    question:
      'In Grid Shortest Path BFS, why does marking a cell visited on DEQUEUE instead of ENQUEUE risk TLE/MLE?',
    options: [
      {
        label: 'A',
        text: 'The same cell can be pushed into the queue exponentially many times before it is popped',
        correct: true,
      },
      { label: 'B', text: 'It changes shortest-path distances', correct: false },
      { label: 'C', text: 'Queues cannot store coordinate pairs', correct: false },
      { label: 'D', text: 'It skips diagonal neighbors', correct: false },
    ],
    explanation:
      'In a dense grid, multiple cells at layer d share the same neighbor at d+1; marking on enqueue ensures each cell enters the queue once.',
  },
  {
    id: 'heap-top-k-choice',
    category: 'Heaps & Streams',
    topicId: 'streams-io',
    question:
      'To find the K LARGEST elements in a stream of N items in O(N log K) time, which heap should you maintain?',
    options: [
      { label: 'A', text: 'A max-heap of size K', correct: false },
      {
        label: 'B',
        text: 'A min-heap of size K (popping the smallest whenever size exceeds K)',
        correct: true,
      },
      { label: 'C', text: 'A max-heap of size N', correct: false },
      { label: 'D', text: 'A FIFO queue of size K', correct: false },
    ],
    explanation:
      'A min-heap keeps the weakest of the top-K candidates at the root so any incoming larger element can evict it in O(log K).',
  },
  {
    id: 'intervals-merge-bug',
    category: 'Intervals',
    topicId: 'two-pointers',
    question:
      'When merging sorted intervals [1, 10] and [2, 5], what happens if you set mergedEnd = curr.end instead of max(mergedEnd, curr.end)?',
    options: [
      {
        label: 'A',
        text: 'You shrink the interval to [1, 5] and corrupt coverage for [5, 10]',
        correct: true,
      },
      { label: 'B', text: 'Nothing — sorted starts guarantee sorted ends', correct: false },
      { label: 'C', text: 'It runs in O(n²) time', correct: false },
      { label: 'D', text: 'It duplicates the interval', correct: false },
    ],
    explanation:
      'Sorting by start time does NOT guarantee end times are monotonic; nested intervals require taking max(prevEnd, currEnd).',
  },
  {
    id: 'sliding-window-negatives',
    category: 'Sliding Window',
    topicId: 'sliding-window',
    question:
      'Why does standard two-pointer Sliding Window fail for "Subarray Sum Equals K" when the array contains negative numbers?',
    options: [
      {
        label: 'A',
        text: 'Shrinking the window can INCREASE the sum, breaking monotonic pointer decisions',
        correct: true,
      },
      { label: 'B', text: 'Negative numbers cannot be stored in prefix sums', correct: false },
      { label: 'C', text: 'Window length becomes negative', correct: false },
      { label: 'D', text: 'Hash maps reject negative keys', correct: false },
    ],
    explanation:
      'Sliding window relies on monotonicity (expanding grows the metric, shrinking reduces it); negatives violate that invariant.',
  },
  {
    id: 'two-pointers-3sum-duplicates',
    category: 'Two Pointers',
    topicId: 'two-pointers',
    question:
      'In 3Sum on a sorted array, why skip duplicates with `nums[i] == nums[i - 1]` instead of `nums[i] == nums[i + 1]`?',
    options: [
      {
        label: 'A',
        text: 'Checking i + 1 skips valid triplets like [-1, -1, 2] that use two equal values',
        correct: true,
      },
      { label: 'B', text: 'Checking i - 1 is faster in CPU cache', correct: false },
      { label: 'C', text: 'Checking i + 1 causes index out of bounds at i = 0', correct: false },
      { label: 'D', text: 'Both behave identically', correct: false },
    ],
    explanation:
      'You want to evaluate the FIRST occurrence of each value (allowing it to pair with its twin at i+1), then skip later occurrences.',
  },
  {
    id: 'linked-list-tail-cycle',
    category: 'Linked List',
    topicId: 'linked-lists',
    question:
      'When reordering or reversing a linked list in-place, what bug happens if you forget to set the new tail’s `.next = null`?',
    options: [
      {
        label: 'A',
        text: 'The output list contains a cycle and loops infinitely during traversal',
        correct: true,
      },
      { label: 'B', text: 'The head node disappears', correct: false },
      { label: 'C', text: 'Garbage collection fails to allocate nodes', correct: false },
      { label: 'D', text: 'Nothing — the runtime trims trailing pointers', correct: false },
    ],
    explanation:
      'The old head still points to the second node; failing to break that link leaves a 2-node cycle at the end of the list.',
  },
  {
    id: 'bit-xor-cancel',
    category: 'Bit Manipulation',
    topicId: 'bit-manipulation',
    question:
      'Which algebraic property makes XOR able to find the single non-duplicate element in O(n) time and O(1) space?',
    options: [
      {
        label: 'A',
        text: 'a ^ a = 0, a ^ 0 = a, and XOR is commutative and associative',
        correct: true,
      },
      { label: 'B', text: 'a ^ b is always strictly larger than max(a, b)', correct: false },
      { label: 'C', text: 'XOR sorts integers in linear time', correct: false },
      { label: 'D', text: 'XOR only works on positive powers of two', correct: false },
    ],
    explanation: 'All paired values cancel to 0 regardless of order, leaving 0 ^ unique = unique.',
  },
  {
    id: 'bit-kernighan',
    category: 'Bit Manipulation',
    topicId: 'bit-manipulation',
    question:
      'What does `n = n & (n - 1)` do on each iteration of Brian Kernighan’s popcount loop?',
    options: [
      { label: 'A', text: 'Clears the lowest set (1) bit of n', correct: true },
      { label: 'B', text: 'Clears the highest set (1) bit of n', correct: false },
      { label: 'C', text: 'Divides n by 2', correct: false },
      { label: 'D', text: 'Flips all bits of n', correct: false },
    ],
    explanation:
      'Subtracting 1 flips the lowest 1-bit to 0 and all trailing 0s to 1; ANDing with n clears exactly that lowest 1-bit.',
  },
  {
    id: 'prefix-sum-seed-zero',
    category: 'Prefix Sum',
    topicId: 'prefix-sum',
    question:
      'In Subarray Sum Equals K, what bug occurs if you forget to initialize `freq.set(0, 1)`?',
    options: [
      { label: 'A', text: 'Every valid subarray starting at index 0 is missed', correct: true },
      { label: 'B', text: 'Negative numbers throw an exception', correct: false },
      { label: 'C', text: 'The map grows to O(n²)', correct: false },
      { label: 'D', text: 'Single-element arrays are double-counted', correct: false },
    ],
    explanation:
      'When prefix[j] == k, you look up prefix[j] - k = 0; seeding 0 with count 1 represents the empty prefix before index 0.',
  },
  {
    id: 'mono-stack-sentinel',
    category: 'Monotonic Stack',
    topicId: 'monotonic-stack',
    question:
      'In Largest Rectangle in Histogram, why append a sentinel bar of height `0` to the end?',
    options: [
      {
        label: 'A',
        text: 'Forces every remaining increasing bar on the stack to pop and compute its area cleanly',
        correct: true,
      },
      { label: 'B', text: 'Prevents empty input errors only', correct: false },
      { label: 'C', text: 'Reduces memory usage by half', correct: false },
      { label: 'D', text: 'Converts the stack into a queue', correct: false },
    ],
    explanation:
      'A trailing 0 is strictly shorter than any positive bar, flushing the remaining stack with the exact same loop logic.',
  },
  {
    id: 'dp-stairs-space',
    category: 'Dynamic Programming',
    topicId: 'dynamic-programming',
    problemRoomId: 'climbing-stairs',
    question:
      'When a 1D DP transition `dp[i]` only depends on `dp[i - 1]` and `dp[i - 2]`, what space complexity should you present as optimal?',
    options: [
      { label: 'A', text: 'O(n) array', correct: false },
      { label: 'B', text: 'O(1) using two rolling variables', correct: true },
      { label: 'C', text: 'O(log n) recursion', correct: false },
      { label: 'D', text: 'O(n²) table', correct: false },
    ],
    explanation:
      'Rolling the last two states eliminates the O(n) table while keeping time O(n) — a classic interviewer follow-up.',
  },
  {
    id: 'intervals-greedy-meetings',
    category: 'Intervals & Heaps',
    topicId: 'streams-io',
    question:
      'In Meeting Rooms II (minimum concurrent rooms), after sorting meetings by start time, what does the min-heap store?',
    options: [
      {
        label: 'A',
        text: 'End times of currently active meetings (pop earliest ending ≤ next start)',
        correct: true,
      },
      { label: 'B', text: 'Start times of future meetings', correct: false },
      { label: 'C', text: 'Meeting durations', correct: false },
      { label: 'D', text: 'Room IDs sorted alphabetically', correct: false },
    ],
    explanation:
      'The root of the min-heap gives the soonest room to free up; if earliestEnd ≤ currStart, reuse that room, else allocate a new one.',
  },
  {
    id: 'fast-slow-floyd-proof',
    category: 'Fast & Slow Pointers',
    topicId: 'fast-slow-pointers',
    question:
      'In Find the Duplicate Number (values 1..n in array of length n+1), why does Floyd’s Cycle Detection work without modifying the array?',
    options: [
      {
        label: 'A',
        text: 'Treating i -> nums[i] as a functional graph makes the duplicate value the unique cycle entrance',
        correct: true,
      },
      { label: 'B', text: 'The array is guaranteed to be sorted', correct: false },
      { label: 'C', text: 'Fast pointer hashes visited indices', correct: false },
      { label: 'D', text: 'Every number appears at least twice', correct: false },
    ],
    explanation:
      'Two indices pointing to the same duplicate value form an indegree-2 merge node, which is always the entry point of the cycle.',
  },
];

export const EXTENDED_BLINDSPOT_QUESTIONS: readonly ExtendedBlindspotQuestion[] = EXTENDED_DEFS.map(
  (def) => ({
    ...def,
    ...enrichCue(def),
  }),
);

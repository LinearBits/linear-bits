/**
 * Curated showcase for the /learn arcade. Static copy only: progress, access
 * and catalog items are resolved at render time, never assumed here.
 */

export type PuzzleBlockKind = 'input' | 'pattern' | 'invariant' | 'complexity';

export interface PuzzleBlock {
  kind: PuzzleBlockKind;
  /** Short block face, e.g. "One-pass hash map". */
  label: string;
  /** Explanation shown when a learner selects a step. */
  detail: string;
}

export interface ScratchPuzzle {
  /** Plugin id the live catalog item is resolved from. */
  pluginId: string;
  title: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  /** Pattern tag shown on the card face. */
  tag: string;
  prompt: string;
  exampleInput: string;
  exampleOutput: string;
  insight: string;
  blocks: readonly [PuzzleBlock, PuzzleBlock, PuzzleBlock, PuzzleBlock];
}

export const PUZZLE_BLOCK_LABELS: Record<PuzzleBlockKind, string> = {
  input: 'Input',
  pattern: 'Approach',
  invariant: 'Invariant',
  complexity: 'Cost',
};

export const SCRATCH_PUZZLES: readonly ScratchPuzzle[] = [
  {
    pluginId: 'two-sum',
    title: 'Two Sum',
    difficulty: 'Easy',
    tag: 'Hash map',
    prompt: 'Return the indices of two distinct elements that add up to the target.',
    exampleInput: 'nums = [2, 7, 11, 15], target = 9',
    exampleOutput: '[0, 1]',
    insight: 'When you reach 7, the map already holds its complement 9 − 7 = 2 at index 0.',
    blocks: [
      {
        kind: 'input',
        label: 'nums and target',
        detail: 'Start at index 0 with the value 2, a target of 9 and an empty map.',
      },
      {
        kind: 'pattern',
        label: 'Complement lookup',
        detail: 'Look up 9 − 2 = 7, then store 2 at index 0 when the lookup misses.',
      },
      {
        kind: 'invariant',
        label: 'Only earlier indices',
        detail:
          'Checking before inserting ensures the match for index 1 comes from a different index.',
      },
      {
        kind: 'complexity',
        label: 'O(n) time · O(n) space',
        detail: 'One scan with constant-time lookups on average stores at most n indices.',
      },
    ],
  },
  {
    pluginId: 'valid-parentheses',
    title: 'Valid Parentheses',
    difficulty: 'Easy',
    tag: 'Stack',
    prompt: 'Check whether the brackets form correctly nested pairs.',
    exampleInput: 's = "([)]"',
    exampleOutput: 'false',
    insight: 'The third bracket is ")", but the most recent opener "[" needs a "]" first.',
    blocks: [
      {
        kind: 'input',
        label: 'A bracket string',
        detail: 'Scan "([)]" from left to right with an empty stack.',
      },
      {
        kind: 'pattern',
        label: 'Stack of openers',
        detail: 'Push "(" and then "[", and pop only when the closing bracket matches the top.',
      },
      {
        kind: 'invariant',
        label: 'Top = latest opener',
        detail: 'Reject a missing or mismatched opener and accept only if the stack ends empty.',
      },
      {
        kind: 'complexity',
        label: 'O(n) time · O(n) space',
        detail: 'Each bracket takes constant work and the stack can hold all n openers.',
      },
    ],
  },
  {
    pluginId: 'binary-search',
    title: 'Binary Search',
    difficulty: 'Easy',
    tag: 'Divide & conquer',
    prompt: 'Find the target’s index in a sorted array, or return −1 if it is absent.',
    exampleInput: 'nums = [1, 3, 5, 7, 9], target = 7',
    exampleOutput: '3',
    insight:
      'Since the middle value 5 is too small, the sorted order rules out indices 0 through 2.',
    blocks: [
      {
        kind: 'input',
        label: 'Sorted nums and target',
        detail: 'Start with the inclusive range from index 0 to index 4.',
      },
      {
        kind: 'pattern',
        label: 'Halve the range',
        detail: 'Compare 7 with the value 5 at index 2 and move the lower bound to 3.',
      },
      {
        kind: 'invariant',
        label: 'All candidates in range',
        detail: 'Only indices 3 and 4 remain, and the lower midpoint 3 holds the target 7.',
      },
      {
        kind: 'complexity',
        label: 'O(log n) time · O(1) space',
        detail: 'Each miss halves the range and the loop stores just a few indices.',
      },
    ],
  },
  {
    pluginId: 'coin-change',
    title: 'Coin Change',
    difficulty: 'Medium',
    tag: 'Dynamic programming',
    prompt:
      'With unlimited coins of each value, return the fewest needed for the amount or −1 if impossible.',
    exampleInput: 'coins = [1, 3, 4], amount = 6',
    exampleOutput: '2',
    insight:
      'Trying every possible last coin finds 3 + 3, which beats the greedy choice 4 + 1 + 1.',
    blocks: [
      {
        kind: 'input',
        label: 'Coins and amount',
        detail: 'Set dp[0] to 0 and mark amounts 1 through 6 as unreachable with infinity.',
      },
      {
        kind: 'pattern',
        label: 'Bottom-up DP',
        detail: 'Fill amounts in order, computing dp[6] as 1 + min(dp[5], dp[3], dp[2]).',
      },
      {
        kind: 'invariant',
        label: 'dp[a] = fewest coins',
        detail: 'The smaller amounts already have optimal counts of 2, 1 and 2, so dp[6] is 2.',
      },
      {
        kind: 'complexity',
        label: 'O(nA) time · O(A) space',
        detail: 'For target amount A, check n coin values per amount and store A + 1 counts.',
      },
    ],
  },
  {
    pluginId: 'merge-intervals',
    title: 'Merge Intervals',
    difficulty: 'Medium',
    tag: 'Sort + sweep',
    prompt: 'Merge all overlapping intervals, including those that share an endpoint.',
    exampleInput: '[[8,10], [1,3], [2,6]]',
    exampleOutput: '[[1,6],[8,10]]',
    insight:
      'After sorting, 2 falls inside [1,3], so extend the end to 6 and start a new range at 8.',
    blocks: [
      {
        kind: 'input',
        label: 'Unsorted intervals',
        detail: 'The first interval [8,10] starts after both of the other intervals.',
      },
      {
        kind: 'pattern',
        label: 'Sort by start',
        detail: 'Scan starts 1, 2 and 8 in order, keeping the larger end whenever ranges overlap.',
      },
      {
        kind: 'invariant',
        label: 'Output stays disjoint',
        detail: 'Once a start exceeds 6, no later interval can reach back into [1,6].',
      },
      {
        kind: 'complexity',
        label: 'O(n log n) time · O(n) space',
        detail: 'Sorting dominates the linear scan and the output can hold all n intervals.',
      },
    ],
  },
  {
    pluginId: 'number-of-islands',
    title: 'Number of Islands',
    difficulty: 'Medium',
    tag: 'Flood fill',
    prompt:
      'Count islands of 1s connected horizontally or vertically in a grid where 0 means water.',
    exampleInput: 'grid = ["110", "010", "001"]',
    exampleOutput: '2',
    insight: 'The bottom-right 1 touches the center only diagonally, so it starts a second island.',
    blocks: [
      {
        kind: 'input',
        label: 'A land and water grid',
        detail: 'Scan row by row, counting a new island at the first unvisited 1.',
      },
      {
        kind: 'pattern',
        label: 'Flood fill (DFS)',
        detail: 'From the top-left 1, visit the land to its right and then the land below that.',
      },
      {
        kind: 'invariant',
        label: 'Count each island once',
        detail: 'Mark cells when discovered so none of those three 1s can start another count.',
      },
      {
        kind: 'complexity',
        label: 'O(mn) time · O(mn) space',
        detail: 'Each cell has at most four neighbors and the visited grid holds m × n marks.',
      },
    ],
  },
];

/** Mini-stage drawn inside a featured game card. */
export type ArcadeStage = 'bisect' | 'flood' | 'forge';

export interface FeaturedGame {
  /** Dojo registry id. */
  gameId: string;
  goal: string;
  stage: ArcadeStage;
}

export const FEATURED_GAMES: readonly FeaturedGame[] = [
  { gameId: 'binary-search', stage: 'bisect', goal: 'Narrow a sorted range to one index.' },
  { gameId: 'bfs-flood', stage: 'flood', goal: 'Visit neighboring cells one layer at a time.' },
  { gameId: 'dp-coins', stage: 'forge', goal: 'Build the minimum coin count for each amount.' },
];

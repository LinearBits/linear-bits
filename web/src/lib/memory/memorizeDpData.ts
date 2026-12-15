export const DP_MEMORY_FAMILIES = [
  {
    id: 'state-workshop',
    title: 'State Workshop',
    shortTitle: 'State',
    description:
      'One position, one meaningful answer. Build the smallest state that remembers enough.',
    mnemonic: 'Name the question before writing the formula.',
    accent: 'blue',
  },
  {
    id: 'choice-cabinet',
    title: 'Choice Cabinet',
    shortTitle: 'Choices',
    description: 'Take or skip, spend or save. The choice is the state transition.',
    mnemonic: 'Every choice leaves a smaller receipt.',
    accent: 'amber',
  },
  {
    id: 'grid-greenhouse',
    title: 'Grid Greenhouse',
    shortTitle: 'Grids',
    description: 'Grow answers cell by cell, reading only the neighbors already alive.',
    mnemonic: 'Enter from the north and west.',
    accent: 'mint',
  },
  {
    id: 'string-loom',
    title: 'String Loom',
    shortTitle: 'Strings',
    description: 'Two prefixes cross in a table. Match diagonally; otherwise choose a neighbor.',
    mnemonic: 'Two cursors weave one answer.',
    accent: 'violet',
  },
  {
    id: 'range-theater',
    title: 'Range Theater',
    shortTitle: 'Ranges',
    description: 'Let a substring or interval shrink until the answer has nowhere left to hide.',
    mnemonic: 'Ask which move happens last.',
    accent: 'pink',
  },
  {
    id: 'growth-garden',
    title: 'Growth Garden',
    shortTitle: 'Growth',
    description: 'Extend the best chain that can legally stand immediately before this one.',
    mnemonic: 'Only grow from a smaller neighbor.',
    accent: 'lime',
  },
  {
    id: 'state-machine',
    title: 'State Machine',
    shortTitle: 'Machine',
    description: 'When today changes what tomorrow is allowed to do, carry named modes forward.',
    mnemonic: 'The mode is the memory.',
    accent: 'rose',
  },
] as const;

export type DpMemoryFamily = (typeof DP_MEMORY_FAMILIES)[number];
export type DpMemoryFamilyId = DpMemoryFamily['id'];
export type DpVisualKind = 'steps' | 'capacity' | 'grid' | 'loom' | 'range' | 'growth' | 'machine';

export type DpMemoryProblem = {
  id: string;
  family: DpMemoryFamilyId;
  title: string;
  recognitionCue: string;
  state: string;
  baseCases: readonly string[];
  transition: string;
  fillOrder: string;
  memoryHook: string;
  pitfall: string;
  complexity: string;
  edgeChecks: readonly string[];
  visualKind: DpVisualKind;
};

export const DP_MEMORY_FAMILIES_BY_ID: Record<DpMemoryFamilyId, DpMemoryFamily> =
  Object.fromEntries(DP_MEMORY_FAMILIES.map((family) => [family.id, family])) as Record<
    DpMemoryFamilyId,
    DpMemoryFamily
  >;

export const DP_MEMORY_PROBLEMS: readonly DpMemoryProblem[] = [
  {
    id: 'climbing-stairs',
    family: 'state-workshop',
    title: 'Climbing Stairs',
    recognitionCue:
      'Given n stairs where each move climbs 1 or 2 steps, return how many distinct move sequences reach the top — every path ends in a 1-step or a 2-step, so the count is a two-term sum.',
    state: 'ways[i] = number of ways to land on step i.',
    baseCases: ['ways[0] = 1', 'ways[1] = 1'],
    transition: 'ways[i] = ways[i - 1] + ways[i - 2].',
    fillOrder:
      'Fill i = 2 … n upward; only ways[n] is returned, so two rolling values can replace the table.',
    memoryHook: 'Every step has two parents: one-step and two-step.',
    pitfall:
      'Seeding ways[0] = 0 drops the single 2-step path: ways[2] becomes 1 instead of 2 and every later count shrinks (n = 5 answers 5, not 8).',
    complexity: 'O(n) time · O(1) rolling space',
    edgeChecks: [
      'n = 1 → 1: one 1-step, before any sum is taken',
      'n = 2 → 2: 1 + 1 or a single 2-step',
      'n = 45 → 1,836,311,903, which still fits a signed 32-bit int',
    ],
    visualKind: 'steps',
  },
  {
    id: 'decode-ways',
    family: 'state-workshop',
    title: 'Decode Ways',
    recognitionCue:
      'Given a digit string, return how many ways it decodes into letters with 1 → A … 26 → Z (0 if none); the last letter of a parse is one digit or two, so count prefixes.',
    state: 'ways[i] = decodings of the first i digits, the prefix ending before index i.',
    baseCases: ['ways[0] = 1', "a leading '0' contributes no path"],
    transition:
      'Add ways[i - 1] for a valid one-digit code and ways[i - 2] for a valid two-digit code.',
    fillOrder:
      'Scan left to right; at each i check the one-digit window and the two-digit window that end there, rolling two values.',
    memoryHook: 'At each digit, a one-digit door and a two-digit door may open.',
    pitfall:
      "Checking only two ≤ 26 lets '06' count as a two-digit code, so '106' returns 2 instead of 1.",
    complexity: 'O(n) time · O(1) rolling space',
    edgeChecks: [
      "'0' → 0: no letter is 0, and a leading 0 blocks every parse",
      "'10' → 1: the 0 must pair with the digit before it",
      "'100' → 0: the last 0 has no partner, since '00' is no code",
    ],
    visualKind: 'steps',
  },
  {
    id: 'word-break',
    family: 'state-workshop',
    title: 'Word Break',
    recognitionCue:
      'Given a string and a word list, return whether the string can be cut into a sequence of dictionary words (each word reusable).',
    state: 'ok[i] = whether the prefix s[0..i) can be segmented.',
    baseCases: ['ok[0] = true (the empty prefix needs no word)', 'every other ok[i] starts false'],
    transition: 'ok[i] is true when some j < i has ok[j] and s[j..i) is in the dictionary.',
    fillOrder:
      'Advance the end index i from 1 to n; try every cut j < i and stop at the first that works.',
    memoryHook: 'A lit prefix gives the next word permission to begin.',
    pitfall: 'Greedily taking the longest word can strand the remaining suffix.',
    complexity: 'O(n³) time · O(n) space',
    edgeChecks: [
      'empty string → true (ok[0])',
      '"applepenapple" with {apple, pen} → true: words may repeat',
      '"cars" with {car, ca, rs} → true via ca + rs, though greedy car strands s',
      '"catsandog" with {cats, dog, sand, and, cat} → false',
    ],
    visualKind: 'steps',
  },
  {
    id: 'zero-one-knapsack',
    family: 'choice-cabinet',
    title: '0/1 Knapsack',
    recognitionCue:
      'Given item weights, item values and a capacity, return the largest total value of items whose weights fit, using each item at most once — take-or-skip under a budget signals a capacity table.',
    state: 'best[c] = maximum value achievable with capacity c after prior items.',
    baseCases: ['every best[c] starts at 0 — no items, no value'],
    transition: 'best[c] = max(best[c], value + best[c - weight]).',
    fillOrder: 'For each item, walk capacity downward so this item cannot be reused.',
    memoryHook: 'One item, one backward walk.',
    pitfall:
      'Walking capacity upward lets an item be reused: weights [1, 2, 3], values [6, 10, 12], capacity 5 answers 30 (five copies of item 1) instead of 22.',
    complexity: 'O(items × capacity) time · O(capacity) space',
    edgeChecks: [
      'every item heavier than the capacity → 0',
      'weights [1, 2, 3], values [6, 10, 12], capacity 5 → 22: items 2 and 3',
      'a weight-0 item fits even in a full bag: [1, 0], [5, 7], capacity 1 → 12',
    ],
    visualKind: 'capacity',
  },
  {
    id: 'coin-change',
    family: 'choice-cabinet',
    title: 'Coin Change',
    recognitionCue:
      'Given coin denominations (each usable any number of times) and an amount, return the fewest coins that sum to it, or −1 if no combination does — a minimum over reusable choices signals a 1-D amount table.',
    state: 'minCoins[a] = fewest coins needed to make amount a.',
    baseCases: ['minCoins[0] = 0', 'unreachable amounts start at ∞'],
    transition: 'minCoins[a] = min(1 + minCoins[a - coin]) for every usable coin.',
    fillOrder:
      'Grow amounts from 1 to the target; looping coins outside with amounts rising also works, since the order of choices never changes a minimum.',
    memoryHook: 'A coin asks: what was the best receipt just before me?',
    pitfall:
      'Storing an unreachable amount as 0 turns it into a free parent: coins [2], amount 3 reads dp[1] = 0 and answers 1 instead of −1.',
    complexity: 'O(amount × coins) time · O(amount) space',
    edgeChecks: [
      'amount 0 → 0: the seed cell is the answer, not −1',
      'coins [2], amount 3 → −1: dp[3] never leaves ∞',
      'coins [1, 3, 4], amount 6 → 2 (3 + 3), while greedy 4 + 1 + 1 spends 3',
    ],
    visualKind: 'capacity',
  },
  {
    id: 'house-robber',
    family: 'choice-cabinet',
    title: 'House Robber',
    recognitionCue: 'Maximize a sum while adjacent picks are forbidden.',
    state: 'best[i] = most money from the first i houses.',
    baseCases: ['best[0] = 0', 'best[1] = value of the first house'],
    transition: 'best[i] = max(best[i - 1], best[i - 2] + value[i - 1]).',
    fillOrder: 'Move left to right; keep skip and take history as two rolling totals.',
    memoryHook: 'At every door: skip this house or pair it with the safe house before it.',
    pitfall: 'Choosing every local maximum ignores a larger non-adjacent combination.',
    complexity: 'O(n) time · O(1) rolling space',
    edgeChecks: ['no houses', 'one house', 'two houses', 'alternating high values'],
    visualKind: 'capacity',
  },
  {
    id: 'partition-equal-subset-sum',
    family: 'choice-cabinet',
    title: 'Partition Equal Subset Sum',
    recognitionCue: 'Can the numbers make a subset totaling half the overall sum?',
    state: 'possible[s] = whether a subset of seen numbers makes sum s.',
    baseCases: ['possible[0] = true', 'odd total ends the problem immediately'],
    transition: 'possible[s] ||= possible[s - value].',
    fillOrder: 'For each value, walk target sums downward to use it once.',
    memoryHook: 'If the total is even, hunt one suitcase of exactly half the weight.',
    pitfall: 'Forgetting the odd-total exit or looping upward and reusing a value.',
    complexity: 'O(n × target) time · O(target) space',
    edgeChecks: ['odd sum', 'single value', 'many duplicate values'],
    visualKind: 'capacity',
  },
  {
    id: 'unique-paths',
    family: 'grid-greenhouse',
    title: 'Unique Paths',
    recognitionCue:
      'Given m rows and n columns, return how many routes lead from the top-left cell to the bottom-right cell moving only right or down, so every cell is entered from its north or west neighbour.',
    state: 'paths[r][c] = right/down routes from the start (0, 0) to cell (r, c).',
    baseCases: ['top row = 1', 'left column = 1'],
    transition: 'paths[r][c] = paths[r - 1][c] + paths[r][c - 1].',
    fillOrder: 'Sweep rows top to bottom and columns left to right.',
    memoryHook: 'Every garden cell is fed by its north and west roots.',
    pitfall:
      'Seeding the top row and left column with 0 instead of 1 zeroes every sum, so a 3 × 3 grid returns 0 instead of 6.',
    complexity: 'O(rows × cols) time · O(cols) space with one row',
    edgeChecks: [
      '1 × n → 1: a single row allows only the all-right route',
      'm × 1 → 1: a single column allows only the all-down route',
      '1 × 1 → 1: the start is the finish, so the empty route counts once',
    ],
    visualKind: 'grid',
  },
  {
    id: 'minimum-path-sum',
    family: 'grid-greenhouse',
    title: 'Minimum Path Sum',
    recognitionCue:
      'Given an m × n grid of non-negative costs, return the smallest sum along a path from the top-left to the bottom-right cell that moves only right or down.',
    state: 'cost[r][c] = cheapest total cost to arrive at (r, c).',
    baseCases: ['cost[0][0] = grid[0][0]', 'first row and column have one parent path'],
    transition: 'cost[r][c] = grid[r][c] + min(cost[r - 1][c], cost[r][c - 1]).',
    fillOrder: 'Sweep from top-left so north and west are already settled.',
    memoryHook: 'Each tile pays its toll after choosing the cheaper parent.',
    pitfall:
      'Walking greedily to the cheaper next cell loses globally: [[1,3,1],[1,5,1],[4,2,1]] answers 9 instead of 7.',
    complexity: 'O(rows × cols) time · O(1) extra space (in place)',
    edgeChecks: [
      'a single cell → its own cost: [[5]] → 5',
      'a single row or column → the plain sum: [[1,2,3]] → 6',
      '[[1,2,3],[4,5,6]] → 12 along 1 → 2 → 3 → 6',
    ],
    visualKind: 'grid',
  },
  {
    id: 'maximal-square',
    family: 'grid-greenhouse',
    title: 'Maximal Square',
    recognitionCue:
      'Given a binary matrix of “0”/“1” characters, return the area of the largest square holding only 1s — a corner’s square is capped by the squares at its three neighbours.',
    state: 'side[r][c] = side of the largest all-1 square whose bottom-right corner is (r, c).',
    baseCases: ['extra zero row and column', 'a 0 cell has side 0'],
    transition: 'For a 1 cell: side = 1 + min(up, left, diagonal).',
    fillOrder: 'Sweep top-left to bottom-right while tracking the maximum side.',
    memoryHook: 'A square can only grow when three smaller corners agree.',
    pitfall:
      'Returning the best side instead of side² answers 2, not 4, on the 4×5 example; taking max instead of min of the three corners invents squares through a zero.',
    complexity: 'O(rows × cols) time · O(rows × cols) space',
    edgeChecks: [
      'all zeros → 0',
      'a single “1” → 1',
      '[[“0”,“1”],[“1”,“1”]] → 1: the 0 on the diagonal blocks the 2 × 2',
      'a single row of ones → 1: a thin matrix never holds side 2',
    ],
    visualKind: 'grid',
  },
  {
    id: 'longest-common-subsequence',
    family: 'string-loom',
    title: 'Longest Common Subsequence',
    recognitionCue:
      'Given two strings, return the length of their longest common subsequence — letters kept in order, gaps allowed, 0 if none is shared; comparing two prefixes letter by letter signals a 2-D table.',
    state:
      'lcs[i][j] = longest common subsequence length of the first i characters of one string and the first j of the other.',
    baseCases: ['row 0 = 0', 'column 0 = 0'],
    transition: 'Match → diagonal + 1; mismatch → max(up, left).',
    fillOrder: 'Fill the prefix grid from top-left; backtrack if you need the actual sequence.',
    memoryHook: 'A match steps diagonally; a mismatch follows the stronger thread.',
    pitfall:
      'Resetting a mismatch cell to 0, the contiguous-substring rule, answers 1 for “abcde” vs “ace”, whose common subsequence “ace” has length 3.',
    complexity: 'O(m × n) time · O(m × n) space',
    edgeChecks: [
      '“abc” vs “def” → 0: no letter is shared',
      '“abc” vs “abc” → 3: identical strings match in full',
      '“aaa” vs “aa” → 2: each letter is matched at most once',
      '“abac” vs “bcac” → 3 (“bac”), while first-match greedy stops at 2',
    ],
    visualKind: 'loom',
  },
  {
    id: 'edit-distance',
    family: 'string-loom',
    title: 'Edit Distance',
    recognitionCue:
      'Given two strings word1 and word2, return the fewest single-character inserts, deletes, or replaces that turn word1 into word2 — aligning two strings prefix by prefix signals a 2-D table.',
    state: 'edit[i][j] = fewest edits from the first i characters of A to first j of B.',
    baseCases: ['edit[i][0] = i', 'edit[0][j] = j'],
    transition: 'Match → diagonal; else 1 + min(delete, insert, replace).',
    fillOrder: 'Fill the (m + 1) × (n + 1) prefix grid from top-left.',
    memoryHook: 'The empty margins are the price of deleting or inserting everything.',
    pitfall:
      'Leaving the margin cells at 0 makes deleting or inserting a whole prefix free: “horse” → “ros” answers 2 instead of 3.',
    complexity: 'O(m × n) time · O(m × n) space',
    edgeChecks: [
      '“” → “abc” is 3: insert every letter (the top margin)',
      'identical strings → 0: every cell on the path copies its diagonal',
      '“ab” → “ba” is 2: there is no swap move',
      '“cat” → “cut” is 1: a single replace',
    ],
    visualKind: 'loom',
  },
  {
    id: 'count-palindromic-substrings',
    family: 'range-theater',
    title: 'Count Palindromic Substrings',
    recognitionCue: 'Count every substring that reads the same in both directions.',
    state: 'pal[l][r] = whether the range s[l..r] is a palindrome.',
    baseCases: ['single letters are true', 'two equal letters are true'],
    transition: 'pal[l][r] = s[l] === s[r] && pal[l + 1][r - 1].',
    fillOrder: 'Grow ranges by length, or expand outward from every odd and even center.',
    memoryHook: 'A range is safe when matching guards protect a safe interior.',
    pitfall: 'Counting only odd centers misses pairs like “aa”.',
    complexity: 'O(n²) time · O(1) space with center expansion',
    edgeChecks: ['empty string', 'all same letters', 'even-length palindrome'],
    visualKind: 'range',
  },
  {
    id: 'burst-balloons',
    family: 'range-theater',
    title: 'Burst Balloons',
    recognitionCue: 'Choose the order that maximizes value while neighbors keep changing.',
    state: 'best[l][r] = maximum coins from bursting the open interval (l, r).',
    baseCases: ['empty interval = 0', 'pad both ends with 1'],
    transition: 'Choose k as last: best[l][k] + best[k][r] + nums[l] × nums[k] × nums[r].',
    fillOrder: 'Increase interval width so smaller open ranges are ready first.',
    memoryHook: 'Do not ask who bursts first—freeze the neighbors by asking who bursts last.',
    pitfall: 'Modeling the first burst makes its changing neighbors impossible to cache cleanly.',
    complexity: 'O(n³) time · O(n²) space',
    edgeChecks: ['one balloon', 'zeros in input', 'padding boundaries'],
    visualKind: 'range',
  },
  {
    id: 'longest-increasing-subsequence',
    family: 'growth-garden',
    title: 'Longest Increasing Subsequence',
    recognitionCue:
      'Given an integer array, return the length of its longest strictly increasing subsequence (order kept, gaps allowed) — each value extending the best shorter chain before it signals a 1-D DP.',
    state:
      'len[i] = longest strictly increasing subsequence ending at index i; the fast version keeps tails[k] = the smallest last value of any such run of length k + 1.',
    baseCases: ['every element starts a chain of length 1'],
    transition: 'len[i] = 1 + max(len[j]) for j < i with nums[j] < nums[i].',
    fillOrder:
      'Scanning every earlier j is O(n²); the primary instead binary-searches tails for the first value ≥ x and overwrites it, or appends x.',
    memoryHook: 'A value can grow only from a smaller plant planted before it.',
    pitfall:
      'Comparing with ≤ instead of < lets equal values extend a chain: [7, 7, 7, 7, 7, 7, 7] answers 7 instead of 1.',
    complexity: 'O(n log n) time · O(n) space',
    edgeChecks: [
      '[7, 7, 7, 7, 7, 7, 7] → 1: equal values never extend a chain',
      'strictly decreasing [5, 4, 3] → 1: every value starts its own chain',
      '[2, 2, 5, 3, 7, 1] → 3: take the largest len, not len[n − 1] = 1',
      'a single element → 1',
    ],
    visualKind: 'growth',
  },
  {
    id: 'stock-with-cooldown',
    family: 'state-machine',
    title: 'Stock with Cooldown',
    recognitionCue: 'Maximize trading profit when selling forces a one-day pause before buying.',
    state: 'hold, sold, rest = best profit in each end-of-day mode.',
    baseCases: ['hold = -price[0]', 'sold = -∞', 'rest = 0'],
    transition:
      'nextHold = max(hold, rest - price); nextSold = hold + price; nextRest = max(rest, sold).',
    fillOrder: 'Advance one day at a time, computing all next modes from the prior day.',
    memoryHook: 'Hold, sell, rest: a three-room hotel where a sale locks the buy door tomorrow.',
    pitfall: 'Updating one mode in place before the others read yesterday’s value.',
    complexity: 'O(n) time · O(1) space',
    edgeChecks: ['no prices', 'one day', 'repeated prices', 'sale followed by a cheap day'],
    visualKind: 'machine',
  },
] as const;

export const DP_MEMORY_PROBLEM_IDS = DP_MEMORY_PROBLEMS.map(({ id }) => id);
export type DpMemoryProblemId = (typeof DP_MEMORY_PROBLEMS)[number]['id'];

/** Explicit Memory Hub → canonical Studio mapping. Missing ids are not cataloged yet. */
export const DP_MEMORY_STUDIO_ITEM_IDS = {
  'climbing-stairs': 'climbing-stairs',
  'decode-ways': 'imp-78-decode-ways',
  'word-break': 'prep-strings-word-break',
  'zero-one-knapsack': 'imp-63-0-1-knapsack',
  'coin-change': 'imp-59-coin-change',
  'unique-paths': 'imp-77-unique-paths',
  'minimum-path-sum': 'imp-74-minimum-path-sum',
  'maximal-square': 'imp-71-maximal-square',
  'longest-common-subsequence': 'imp-65-longest-common-subsequence',
  'edit-distance': 'edit-distance',
  'longest-increasing-subsequence': 'imp-66-longest-increasing-subsequence',
} as const satisfies Partial<Record<DpMemoryProblemId, string>>;

export const DP_MEMORY_UNMAPPED_PROBLEM_IDS = DP_MEMORY_PROBLEM_IDS.filter(
  (id) => !(id in DP_MEMORY_STUDIO_ITEM_IDS),
);

/**
 * Reference tier: the DP problems the catalog ships beyond the palace deck.
 *
 * `DP_MEMORY_PROBLEMS` above is a curated 16-card memorization deck with its own
 * mind map, character stories and advertised card count. The rows below are the
 * reference tables a learner meets once those classics are automatic — the same
 * `DpMemoryProblem` shape and the same seven families, but read only through the
 * Problem Studio memory card, never dealt into the deck. The boundary is that
 * curated deck list itself, not anything derived from the catalog: every id below
 * is `curriculumRole: 'reference'`, and so are nine of the eleven deck cards that
 * `DP_MEMORY_STUDIO_ITEM_IDS` maps to a catalog item (only `climbing-stairs` and
 * `edit-distance` are `'practice'`), so that field cannot draw this line.
 */
export const DP_REFERENCE_MEMORY_PROBLEMS = [
  {
    id: 'imp-62-filling-bookcase-shelves',
    family: 'state-workshop',
    title: 'Filling Bookcase Shelves',
    recognitionCue:
      'Given books as [thickness, height] in a fixed order and a shelf width, return the least total height of shelves that hold them in that order, each shelf as tall as its tallest book — ordered cuts signal a 1-D prefix table.',
    state: 'best[i] = least total height for the first i books when book i ends its shelf.',
    baseCases: ['best[0] = 0', 'best[1] = height of the first book alone'],
    transition: 'best[i] = min(best[j - 1] + tallest(j..i)) over every j whose shelf still fits.',
    fillOrder: 'Move left to right, extending the last shelf backwards while the width allows.',
    memoryHook: 'The last shelf is a suffix; you pay for its tallest book.',
    pitfall:
      'Packing each shelf to the width limit splits the two height-3 books of the 7-book sample (width 4): 3 + 3 + 2 = 8 instead of 1 + 3 + 2 = 6.',
    complexity: 'O(n²) time · O(n) space',
    edgeChecks: [
      'one book → its own height',
      'a book as wide as the shelf sits alone and costs its own height',
      '[[1,3],[2,4],[3,2]], width 4 → 6: the third book cannot join the first two',
      'the order is fixed: sorting the books answers a different question',
    ],
    visualKind: 'steps',
  },
  {
    id: 'imp-75-minimum-deletions-to-make-string-balanced',
    family: 'state-workshop',
    title: 'Minimum Deletions to Make String Balanced',
    recognitionCue:
      'Given a string of a’s and b’s, return the fewest deletions that leave no b before an a — each a either goes or takes every earlier b with it, so one pass with two counters suffices.',
    state: 'best = fewest deletions balancing the prefix; bCount = b’s seen so far.',
    baseCases: ['best = 0', 'bCount = 0'],
    transition: 'On a b only bCount grows; on an a, best = min(best + 1, bCount).',
    fillOrder: 'One left-to-right sweep carrying the two numbers, with no table at all.',
    memoryHook: 'Every a either dies or kills every b in front of it.',
    pitfall:
      'Deleting every a that follows a b, without pricing the earlier b’s, answers 5 instead of 2 on “bbaaaaabb”.',
    complexity: 'O(n) time · O(1) space',
    edgeChecks: [
      '“aaabbb” → 0: already balanced',
      '“aaaa” or “bbbb” → 0',
      '“ba” → 1: delete either letter',
      '“bbaaabba” → 3: drop the two leading b’s and the last a',
    ],
    visualKind: 'steps',
  },
  {
    id: 'imp-69-longest-valid-parentheses',
    family: 'state-workshop',
    title: 'Longest Valid Parentheses',
    recognitionCue:
      'Given a string of “(” and “)”, return the length of its longest contiguous well-formed substring — a run measured back to the last unusable index signals an index stack seeded with −1.',
    state: 'The stack holds the last unusable index, then the indices of unmatched openers.',
    baseCases: ['push −1 as the boundary before scanning', 'best = 0'],
    transition: 'Push i on “(”; on “)” pop first, then measure i − top or push i as the boundary.',
    fillOrder:
      'Scan left to right, keeping the largest span measured back to the current boundary.',
    memoryHook: 'Seed −1; pop first, then measure to the new top.',
    pitfall: 'Counting matched pairs instead of measuring spans reports 4 for “()(()”.',
    complexity: 'O(n) time · O(n) space',
    edgeChecks: [
      '“)()())” → 4: the leading “)” becomes the boundary at index 0',
      '“(()” → 2: the unmatched “(” at index 0 bounds the run 1..2',
      '“(((” or “)))” → 0: no run is ever measured',
      'the empty string → 0',
    ],
    visualKind: 'steps',
  },
  {
    id: 'imp-83-sentence-screen-fitting',
    family: 'state-workshop',
    title: 'Sentence Screen Fitting',
    recognitionCue:
      'Given a sentence (a list of words) and a rows × cols screen, return how many complete copies fit when words stay in order, are never split, and are separated by one space.',
    state: 'start = characters of the endlessly repeated sentence already placed.',
    baseCases: [
      'start = 0',
      'the words are joined by spaces plus one trailing space; L is that length',
    ],
    transition: 'Add cols to start, then step past a space or walk back to the last word boundary.',
    fillOrder: 'One row at a time; answer start / L and never rebuild a drawn row.',
    memoryHook: 'One counter: mod for the word, divide for the count.',
    pitfall:
      'Joining the words without a trailing space glues the last word to the first, so ["hello","world"] on 2 × 8 answers 0 instead of 1.',
    complexity: 'O(rows × longest word) time · O(sentence length) space',
    edgeChecks: [
      '["abcdef"] on 3 × 4 → 0: the word never fits, so start stays 0',
      '["a","bcd","e"] on 3 × 6 → 2: the middle row holds only "e a"',
      'rows up to 20000: move the counter, never build row text',
    ],
    visualKind: 'steps',
  },
  {
    id: 'imp-60-coin-change-ii',
    family: 'choice-cabinet',
    title: 'Coin Change II',
    recognitionCue:
      'Given an amount and coin denominations (each usable any number of times), return how many distinct combinations make the amount, order ignored — counting multisets signals folding one coin at a time into an amount ledger.',
    state: 'ways[a] = combinations totaling a from the denominations folded in so far.',
    baseCases: ['ways[0] = 1', 'every other amount starts at 0'],
    transition: 'ways[a] += ways[a - coin] for the coin currently being folded in.',
    fillOrder: 'Loop coins on the outside and amounts upward inside, folding each coin in once.',
    memoryHook: 'Coins outside, amounts inside: repeats allowed, orders not.',
    pitfall:
      'Putting the amount loop outside counts 1 + 2 and 2 + 1 as two ways: coins [1, 2, 5], amount 5 answers 9 instead of 4.',
    complexity: 'O(amount × coins) time · O(amount) space',
    edgeChecks: [
      'amount 0 → 1: choosing no coins is one way',
      'coins [2], amount 3 → 0: no odd cell is ever reached',
      'a coin larger than the amount adds nothing: its inner loop never runs',
      'coins [1, 2, 5], amount 5 → 4: 5, 2+2+1, 2+1+1+1, 1+1+1+1+1',
    ],
    visualKind: 'capacity',
  },
  {
    id: 'imp-64-perfect-squares',
    family: 'choice-cabinet',
    title: 'Perfect Squares',
    recognitionCue:
      'Given an integer n, return the fewest perfect squares (1, 4, 9, …, each reusable) that add up to n — a minimum over reusable parts signals a 1-D table built like coin change.',
    state: 'terms[a] = fewest squares that sum to exactly a.',
    baseCases: [
      'terms[0] = 0',
      'every other terms[a] starts at a safe upper bound, a itself (a ones)',
    ],
    transition: 'terms[a] = min(1 + terms[a - j × j]) for every j with j × j ≤ a.',
    fillOrder: 'Grow amounts from 1 to n, peeling one square off the tail of each.',
    memoryHook: 'Peel one square off the tail; the rest of the sum is already solved.',
    pitfall:
      'Taking the largest square first spends four terms on 12, where 4 + 4 + 4 spends three.',
    complexity: 'O(n√n) time · O(n) space',
    edgeChecks: [
      'n = 16 → 1: the inner loop must allow j × j = n',
      'n = 12 → 3 (4 + 4 + 4), not the greedy 9 + 1 + 1 + 1',
      'n = 7 → 4 (4 + 1 + 1 + 1), the most any n ever needs',
      'n = 2 → 2 (1 + 1)',
    ],
    visualKind: 'capacity',
  },
  {
    id: 'imp-79-partition-array-into-two-arrays-to-minimize-sum-',
    family: 'choice-cabinet',
    title: 'Partition Array Into Two Arrays to Minimize Sum Difference',
    recognitionCue:
      'Given 2n integers (n ≤ 15), split them into two groups of exactly n and return the smallest |sum(A) − sum(B)|; 2^30 subsets are too many, so enumerate each half apart.',
    state: 'sums[k] = every subset sum of one half that spends exactly k of its numbers.',
    baseCases: ['sums[0] = {0}', 'the empty subset weighs nothing'],
    transition: 'Each number is taken or skipped, so a sum of size k extends into size k + 1.',
    fillOrder:
      'Enumerate the halves apart, sort the right half’s size buckets, then binary search bucket n − k near (total − 2L) / 2.',
    memoryHook: 'Halve it, bucket by count, binary search the partner.',
    pitfall:
      'Chasing the subset nearest total / 2 drops the equal-size rule and answers 2 on [1, 1, 1, 5].',
    complexity: 'O(n × 2ⁿ) time · O(2ⁿ) space',
    edgeChecks: [
      'An odd total makes every gap odd, so the answer is at least 1',
      '[2, −1, 0, 4, −2, −9] → 0: negative values need no special case',
      'n = 15 → 2^15 subsets per half instead of 2^30 overall',
    ],
    visualKind: 'capacity',
  },
  {
    id: 'imp-81-range-sum-query-2d-immutable',
    family: 'grid-greenhouse',
    title: 'Range Sum Query 2D - Immutable',
    recognitionCue:
      'Given a matrix that never changes and queries (row1, col1, row2, col2), return each inclusive rectangle sum; many queries on fixed data call for one prefix table built up front.',
    state: 'P[r][c] = sum of every cell strictly above row r and strictly left of column c.',
    baseCases: ['row 0 and column 0 of P are zero', 'P is padded by one extra row and column'],
    transition: 'P[r + 1][c + 1] = matrix[r][c] + P[r][c + 1] + P[r + 1][c] − P[r][c].',
    fillOrder: 'Build once from the top-left; every later query is four reads of that table.',
    memoryHook: 'Big corner, minus the strip above, minus the strip left, plus the corner back.',
    pitfall:
      'Dropping the final + P[r1][c1] subtracts the overlapping block twice: rows 1–2 × cols 1–2 of the sample give 8, not 11.',
    complexity: 'O(rows × cols + queries) time · O(rows × cols) space',
    edgeChecks: [
      '(1, 1)–(1, 1) → 6: a single cell is still four reads, 14 − 3 − 8 + 3',
      '(0, 0)–(1, 1) → 14: the row 0 and column 0 reads hit the zero padding',
      '(0, 0)–(2, 3) → 28: the whole matrix is the far corner P[3][4]',
    ],
    visualKind: 'grid',
  },
  {
    id: 'imp-70-maximal-rectangle',
    family: 'grid-greenhouse',
    title: 'Maximal Rectangle',
    recognitionCue:
      'Given a binary matrix of “0”/“1” characters, return the area of the largest rectangle holding only 1s — counting 1s upward turns every row into a histogram.',
    state: 'height[c] = consecutive 1s in column c ending at the current row.',
    baseCases: ['every height starts at 0', 'a “0” cell resets its column'],
    transition:
      'height[c] = cell is “1” ? height[c] + 1 : 0, then measure that row as a histogram.',
    fillOrder: 'Roll the heights down the matrix, draining one monotonic stack per row.',
    memoryHook: 'Each row is a histogram of the rows stacked above it.',
    pitfall:
      'Ending a row without a closing zero bar leaves every never-undercut bar unmeasured: the classic 4×5 example loses its 3 × 2 block and answers 4 instead of 6.',
    complexity: 'O(rows × cols) time · O(cols) space',
    edgeChecks: [
      'all zeros → 0',
      'a single “1” → 1',
      '[[“1”,“1”,“0”],[“1”,“1”,“1”]] → 4: the 2 × 2 block beats the 1 × 3 row',
      'cells are the characters “1” and “0”: comparing with the number 1 finds no ones and answers 0',
    ],
    visualKind: 'grid',
  },
  {
    id: 'imp-73-maximum-number-of-points-with-cost',
    family: 'grid-greenhouse',
    title: 'Maximum Number of Points with Cost',
    recognitionCue:
      'Given an m × n grid of points, pick one cell in every row and return the largest total, where each pair of consecutive picks costs their column distance — a max over |j − k| tolls signals left/right sweeps.',
    state: 'best[j] = best total for a path ending at column j of the row just finished.',
    baseCases: ['best = the first row itself', 'no move cost is paid before row 1'],
    transition: 'best[j] = points[r][j] + max(left[j], right[j]) once both lanes are swept.',
    fillOrder:
      'Per row sweep left[j] = max(left[j - 1] - 1, best[j]) and right[j] mirrored, then rewrite best.',
    memoryHook: 'Two lanterns, left and right, each dimming by one per column.',
    pitfall:
      'Adding the previous row’s maximum without the |j − k| toll makes every move free: [[1,2,3],[1,5,1]] answers 8 instead of 7.',
    complexity: 'O(rows × cols) time · O(cols) space',
    edgeChecks: [
      'a single row → its own maximum: [[1,2,3]] → 3',
      'a single column → the plain sum: [[1],[5]] → 6',
      'totals reach 10¹⁰ (10⁵ rows of 10⁵), so keep 64-bit sums',
    ],
    visualKind: 'grid',
  },
  {
    id: 'imp-76-distinct-subsequences',
    family: 'string-loom',
    title: 'Distinct Subsequences',
    recognitionCue:
      'Given strings s and t, return how many distinct subsequences of s equal t, where different index choices count separately — counting ways over two prefixes signals a skip-or-use table.',
    state: 'ways[i][j] = distinct ways the first i characters of s spell the first j of t.',
    baseCases: ['ways[i][0] = 1', 'ways[0][j] = 0 for every j ≥ 1'],
    transition: 'ways[i][j] = ways[i - 1][j], plus ways[i - 1][j - 1] when the characters match.',
    fillOrder: 'Fill the prefix grid from the top-left, or roll one row written from the right.',
    memoryHook: 'Skip always; a match adds the diagonal, it never replaces the skip.',
    pitfall: 'Replacing the skip route on a match answers 1 for “rabbbit” over “rabbit”.',
    complexity: 'O(m × n) time · O(m × n) space',
    edgeChecks: [
      'the empty-target column is all 1s: picking nothing is one way',
      'the empty-source row is 0 past column 0: nothing forms a letter',
      '“aaa” over “aa” → 3: the same letters at different indices count separately',
      '“abc” over “abcd” → 0: a longer target never fits',
    ],
    visualKind: 'loom',
  },
  {
    id: 'imp-82-regular-expression-matching',
    family: 'string-loom',
    title: 'Regular Expression Matching',
    recognitionCue:
      'Given a string s and a pattern p where “.” is any one character and “x*” is zero or more x, return whether p matches all of s; a star that may skip or repeat calls for a memo on (i, j).',
    state: 'match[i][j] = whether the suffix s[i:] matches the suffix p[j:] in full.',
    baseCases: [
      'the end of the pattern matches only the end of s',
      'first = s still has a character there and p[j] equals it or is “.”',
    ],
    transition:
      'A star gives match(i, j + 2) or first && match(i + 1, j); else first && match(i + 1, j + 1).',
    fillOrder: 'Memoize on the two suffix indices so each pair is computed once and read after.',
    memoryHook: 'The star owns the letter behind it: skip the pair, or eat one and stay.',
    pitfall: 'Reading “a*” as one-or-more drops the zero-copy branch, so “b” never matches “a*b”.',
    complexity: 'O(m × n) time · O(m × n) space',
    edgeChecks: [
      '“” against “a*b*” → true: both stars take zero copies',
      '“aa” against “a” → false: the pattern must cover the whole string',
      '“” against “.” → false: a dot needs exactly one character',
    ],
    visualKind: 'loom',
  },
  {
    id: 'imp-57-check-if-an-original-string-exists-given-two-enc',
    family: 'string-loom',
    title: 'Check if An Original String Exists Given Two Encoded Strings',
    recognitionCue:
      'Given two encoded strings whose digit runs stand for that many hidden letters (a run may split into several lengths), return whether one original string could produce both — two cursors plus a length debt signal memoized search.',
    state:
      'ok(i, j, diff) = whether s1[i:] and s2[j:] can still agree when s1 has committed diff more original characters than s2.',
    baseCases: ['diff starts at 0', 'accept only when both cursors end together with diff = 0'],
    transition:
      'A digit run adds each possible split sum to its side’s count; otherwise the side behind spends one letter, and at diff = 0 both letters must match.',
    fillOrder: 'Memoize on (i, j, diff) with diff bounded by ±1000, so no reconciliation repeats.',
    memoryHook: 'One signed slack dial: runs add slack, and only the side behind spends a letter.',
    pitfall:
      'Reading a digit run only as the number it spells rejects “l123e” vs “44”, which match only as 1 + 2 + 3 and 4 + 4 (8 characters each).',
    complexity: 'O(m × n × 2000) time · O(m × n × 2000) space',
    edgeChecks: [
      '“l2t” vs “leet” → true: the 2 covers e and e, then t meets t',
      '“ab” vs “a2” → false: a2 always decodes to 3 characters, ab to 2',
      '“a5b” vs “c5b” → false: the lengths agree, but a meets c at diff = 0',
      'both strings end with diff ≠ 0 → false',
    ],
    visualKind: 'loom',
  },
  {
    id: 'imp-67-longest-palindromic-subsequence',
    family: 'range-theater',
    title: 'Longest Palindromic Subsequence',
    recognitionCue:
      'Given a string s, return the length of its longest palindromic subsequence (letters kept in order, gaps allowed) — a span answered from its inner spans signals interval DP.',
    state:
      'best[l][r] = length of the longest palindromic subsequence inside the closed span s[l..r].',
    baseCases: ['best[i][i] = 1', 'an empty span is 0'],
    transition:
      'Matching ends give best[l + 1][r - 1] + 2; else max(best[l + 1][r], best[l][r - 1]).',
    fillOrder:
      'Fill by increasing span length so the inner span is sealed before the ends compare.',
    memoryHook: 'Short ropes first; matching ends pay two.',
    pitfall:
      'Filling row by row from l = 0 reads best[1][3] before row 1 is filled, so “bbbab” banks 0 + 2 at the corner and answers 2 instead of 4.',
    complexity: 'O(n²) time · O(n²) space',
    edgeChecks: [
      '“aaaa” → 4: every span matches at both ends, so the whole string is the answer',
      '“abcd” → 1: no two letters match, so a single letter is the best',
      '“cbbd” → 2: only the two b’s pair up; c and d never match anything',
      'a single letter → 1: the diagonal seed is already the answer',
    ],
    visualKind: 'range',
  },
  {
    id: 'imp-85-valid-palindrome-iii',
    family: 'range-theater',
    title: 'Valid Palindrome III',
    recognitionCue:
      'Given a string s and an integer k, return true if deleting at most k characters can turn s into a palindrome; the fewest deletions is n minus the longest palindromic subsequence.',
    state:
      'best[l][r] = longest palindromic subsequence of s[l..r]; the answer is n − best[0][n − 1] ≤ k.',
    baseCases: ['best[i][i] = 1', 'k ≥ n − 1 is always true'],
    transition: 'Matching ends add 2 to the inner span; otherwise drop the weaker end.',
    fillOrder: 'Walk l downward and r upward over one rolling row, stashing the diagonal first.',
    memoryHook: 'Deletions are n minus the longest palindromic subsequence.',
    pitfall:
      'Testing n − best < k rejects a string that needs exactly the whole budget: “abcdeca” with k = 2 comes back false.',
    complexity: 'O(n²) time · O(n) space',
    edgeChecks: [
      '“aba” with k = 1 → true: already a palindrome, 0 deletions',
      '“abcdef” with k = 2 → false: the LPS is 1, so 5 deletions are needed',
      '“abcdeca” with k = 1 → false: it needs 2, one more than the budget',
    ],
    visualKind: 'range',
  },
  {
    id: 'imp-68-longest-string-chain',
    family: 'growth-garden',
    title: 'Longest String Chain',
    recognitionCue:
      'Given a list of words, return the length of the longest chain in which each word is the previous one with exactly one letter inserted — a parent always one letter shorter signals sorting by length.',
    state: 'len[word] = length of the longest chain that ends at that word.',
    baseCases: ['every word starts a chain of length 1', 'a missing predecessor scores 0'],
    transition: 'len[word] = 1 + max(len[predecessor]) over its single-deletion strings.',
    fillOrder: 'Sort by length ascending so predecessors are final, then take the largest value.',
    memoryHook: 'Sort by length; delete one letter to find the parent.',
    pitfall:
      'Visiting the words in input order scores pcxbcf before pcxbc exists, so xbc, pcxbcf, xb, cxbc, pcxbc answers 3 instead of 5.',
    complexity: 'O(n log n + n × L²) time · O(n) space',
    edgeChecks: [
      'a single word → 1: one word is already a chain',
      '“a”, “bb”, “ccc” → 1: no word is another plus one letter',
      '“ab”, “ba” → 1: words of equal length never link',
      '“abc” precedes “aebc” but not “cbae”: the other letters must keep their order',
    ],
    visualKind: 'growth',
  },
  {
    id: 'imp-84-student-attendance-record-ii',
    family: 'state-machine',
    title: 'Student Attendance Record II',
    recognitionCue:
      'Given n, count the length-n strings over P, L, A with fewer than 2 A in total and never 3 L in a row, mod 1e9+7; the two rules only need (absences, trailing L run) as state.',
    state: 'count[a][l] = awardable prefixes with a absences and a late run of length l.',
    baseCases: [
      'length 0: count[0][0] = 1 for the empty record, every other booth 0',
      'the code starts at length 1, where P, L and A put 1 in A0L0, A0L1 and A1L0',
    ],
    transition:
      'P sends (a, l) to (a, 0); L sends (a, l) to (a, l + 1) only while l < 2; A sends (0, l) to (1, 0).',
    fillOrder: 'Roll one character forward at a time, taking the modulus as each booth is summed.',
    memoryHook: 'Late run across, absences down; P resets, L climbs, A crosses.',
    pitfall:
      'Reading the answer from the l = 0 booths drops every record ending in a late, so n = 2 answers 5 instead of 8.',
    complexity: 'O(n) time · O(1) space',
    edgeChecks: [
      'n = 1 → 3: P, L and A are all awardable',
      'n = 2 → 8: booth A1L2 is still 0 because ALL needs three characters',
      'n = 10101 → 183236316: take the mod as each booth is summed',
    ],
    visualKind: 'machine',
  },
  {
    id: 'imp-72-maximum-and-sum-of-array',
    family: 'state-machine',
    title: 'Maximum AND Sum of Array',
    recognitionCue:
      'Given nums and numSlots (slots 1…numSlots, each holding at most two numbers), place every number and return the largest possible sum of num AND its slot number — at most nine slots signals a seat-count state DP.',
    state:
      'best[state] = the most AND sum the unplaced numbers can still add, where state keeps each slot’s seat count (0–2) in two bits.',
    baseCases: [
      'every number placed → 0',
      'the counts sum to how many numbers are placed, so the state alone keys the memo',
    ],
    transition:
      'best[state] = max over slots j with a free seat of (nums[k] AND j) + best[state with slot j’s count + 1], k = the count sum.',
    fillOrder:
      'Recurse from the empty state, placing nums in array order and caching each state once; the answer is best[empty].',
    memoryHook: 'Digits count seats; the digit sum names the next number.',
    pitfall:
      'Testing count ≤ 2 instead of < 2 lets a slot take a third number: nums [2, 3, 2] with 2 slots answers 6 instead of 5.',
    complexity: 'O(3^slots × slots) time · O(3^slots) space',
    edgeChecks: [
      '[1, 2, 3, 4, 5, 6] with 3 slots → 9: {1, 4}, {2, 6}, {3, 5}',
      '[2, 3, 2] with 2 slots → 5: a seat stays empty, and giving 3 the richer slot 2 scores only 4',
      'a state whose counts sum to nums.length adds 0: no number is left',
      'slot 1 scores only the low bit, so an even number there adds 0',
    ],
    visualKind: 'machine',
  },
  {
    id: 'imp-80-race-car',
    family: 'state-machine',
    title: 'Race Car',
    recognitionCue:
      'Given a target, return the length of the shortest A/R string that stops a car (start 0, speed +1) exactly on it; A moves by the speed and doubles it, R turns the speed to ∓1, so search (position, speed) pairs.',
    state: 'The node is the pair (position, speed); its search level is the fewest instructions.',
    baseCases: [
      'level 0 holds only the start (0, 1)',
      '(0, 1) is stamped seen before the first expansion',
    ],
    transition: 'A moves to (pos + speed, speed × 2); R keeps the position and sets speed to ±1.',
    fillOrder:
      'Breadth-first over the pairs, stamping each as seen when pushed and keeping positions strictly between 0 and 2 × target.',
    memoryHook: 'Position and speed, nothing else; A doubles, R flips.',
    pitfall: 'Stamping positions rather than pairs discards every reverse and never reaches 6.',
    complexity: 'O(target log target) time · O(target log target) space',
    edgeChecks: [
      'target 3 → 2 (AA): no reverse at all',
      'target 6 → 5 (AAARA): overshoot to 7, reverse, come back one',
      'target 5 → 7 (AARARAA): stop short, back up, turn again; overshooting costs 8',
    ],
    visualKind: 'machine',
  },
] as const satisfies readonly DpMemoryProblem[];

export const DP_REFERENCE_MEMORY_PROBLEM_IDS = DP_REFERENCE_MEMORY_PROBLEMS.map(({ id }) => id);

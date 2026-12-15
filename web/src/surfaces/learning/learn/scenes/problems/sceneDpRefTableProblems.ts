import type { SceneProblem } from '../sceneBookTypes';

/**
 * Reference-table DP records, authored here rather than adapted.
 *
 * The DP memory palace in `memorizeArrayData` covers the teaching classics —
 * climbing stairs, coin change, LCS, edit distance — and the Scene Book adapts
 * those. The ten problems below are the *reference* tables: the counting
 * ledgers, the two-ended spans and the chain-of-predecessors sweeps that a
 * learner meets once the classics are automatic. They have no palace entry, and
 * the catalog only carries a one-line recipe ("dp[0]=1; for each coin,
 * unbounded add dp[i-coin]"), which is a summary rather than an invariant. Each
 * record here names what stays true across the fill, so the scene is a picture
 * of a fact and not of a slogan.
 *
 * Ids are catalog item ids; none of them needs a `studioItemId` override.
 */
const DP_REF_TABLE_SCENE_PROBLEMS = [
  {
    id: 'imp-60-coin-change-ii',
    family: 'counting-table',
    title: 'Coin Change II',
    invariant:
      'After the first k denominations have been folded in, dp[i] is the number of multisets drawn only from those k coins that total exactly i — two selections differing solely in order are the same cell entry, never two.',
    steps: [
      'Seed dp[0] = 1 — the empty selection is one way to make nothing — and leave every other cell at 0.',
      'Put the coin loop on the OUTSIDE and the amount loop inside, so each denomination is folded into the whole ledger once.',
      'Sweep amounts upward from coin to amount doing dp[i] += dp[i - coin]; reading a cell this same coin already updated is exactly what lets the coin repeat.',
    ],
    mnemonic: 'Coins outside, amounts inside, forwards — repeats allowed, orders not.',
    pitfall:
      'Swapping the loops so amount runs outside and coins inside — that counts 1+2 and 2+1 as different sequences, and coins [1,2,5] with amount 5 answers 9 compositions instead of 4 combinations.',
    edgeCases: [
      'Amount 0 answers 1, not 0: the empty selection is a way, and dp[0] is the cell every other addition eventually descends from.',
      'coins = [2], amount = 3 answers 0 — every odd cell stays at its initial zero because no multiple of 2 is odd.',
      'A denomination larger than the amount contributes nothing; its inner loop starts at coin and never executes.',
      'A repeated denomination in the input (say [1,1,2]) is folded in twice and inflates every way that spends it — three 1s split across the two copies four different ways — so deduplicate the coin list first.',
    ],
    timeComplexity: 'O(amount × len(coins))',
    spaceComplexity: 'O(amount) for the single rolling ledger',
  },
  {
    id: 'imp-64-perfect-squares',
    family: 'counting-table',
    title: 'Perfect Squares',
    invariant:
      'dp[i] is the fewest squares that sum to exactly i, and because 1 is itself a square no cell is ever unreachable — the starting value is only an upper bound for the real candidates to beat.',
    steps: [
      'Seed dp[0] = 0 and start every other cell at a safe upper bound — i itself, since i ones always suffice.',
      'For each i ascending, peel one square j·j off the end as the LAST term and read the already-sealed dp[i − j·j].',
      'Take the minimum over every j with j·j ≤ i and add one for the square just peeled.',
    ],
    mnemonic: 'Peel one square off the tail; the rest of the sum is already solved.',
    pitfall:
      'Taking the largest square first and recursing greedily — 12 becomes 9 + 1 + 1 + 1 and reports 4, while the table finds 4 + 4 + 4 and answers 3.',
    edgeCases: [
      'n = 0 answers 0: the seed cell is the answer, and no loop body ever runs.',
      'n = 16 answers 1, so the inner loop must allow j·j == i rather than stopping strictly below it.',
      'n = 2 answers 2 — the only square at or under 2 is 1, so the sum is 1 + 1.',
      'n = 7 answers 4, the worst any n can be by Lagrange’s four-square theorem, so any result above 4 means the recurrence is broken.',
    ],
    timeComplexity: 'O(n·√n) — every cell weighs the √n squares that fit under it',
    spaceComplexity: 'O(n) for the single dp rail',
  },
  {
    id: 'imp-76-distinct-subsequences',
    family: 'counting-table',
    title: 'Distinct Subsequences',
    invariant:
      'dp[i][j] counts the distinct sets of positions inside the first i characters of s that spell the first j characters of t, so growing the source prefix can only ever add ways — every earlier way survives by skipping the new character.',
    steps: [
      'Seed the empty-target column to 1 for every source prefix (deleting everything is one distinct subsequence) and the rest of the empty-source row to 0.',
      'Give every source character the skip door first: dp[i][j] starts as dp[i-1][j], whatever the letters are.',
      'When s[i-1] equals t[j-1] ADD the diagonal dp[i-1][j-1] on top — the ways that spend this character on this target letter.',
    ],
    mnemonic: 'Skip always; a match adds the diagonal, it never replaces the skip.',
    pitfall:
      'Writing dp[i][j] = dp[i-1][j-1] on a match instead of adding it to the skip route — "rabbbit" over "rabbit" then answers 1 instead of 3, because the two extra b’s lose the route that ignores them.',
    edgeCases: [
      'An empty target answers 1 for every source: seeding that column to 0 instead zeroes the entire table.',
      'An empty source with a non-empty target answers 0, so dp[0][j] must stay 0 for every j ≥ 1.',
      's = "aaa", t = "aa" answers 3 — the ways are distinguished by index, not by letter, so identical characters still count separately.',
      'A target longer than the source ("abc" over "abcd") leaves the final column at 0; the answer is 0, never a partial match.',
    ],
    timeComplexity: 'O(m·n) — one constant-work cell per (source prefix, target prefix) pair',
    spaceComplexity: 'O(m·n), or O(n) with one rolling row filled from the right',
  },
  {
    id: 'imp-67-longest-palindromic-subsequence',
    family: 'two-ended-table',
    title: 'Longest Palindromic Subsequence',
    invariant:
      'dp[i][j] answers the closed span s[i..j] on its own, and it is sealed only after every strictly shorter span nested inside it is already sealed — the state is a span, never a prefix.',
    steps: [
      'Stamp the diagonal first: a single character is a palindrome of length 1.',
      'Fill by increasing span length so dp[i+1][j-1] is guaranteed sealed by the time the two ends are compared.',
      'Matching ends add 2 to the inner span; mismatching ends drop one end and keep the better of dp[i+1][j] and dp[i][j-1].',
    ],
    mnemonic: 'Short ropes first; matching ends pay two.',
    pitfall:
      'Filling row-major with i ascending — the corner dp[0][4] reads dp[1][3] before row 1 is filled, so "bbbab" banks 0 + 2 and answers 2 instead of 4.',
    edgeCases: [
      '"aaaa" answers 4: every span matches at both ends, so the +2 chain runs from the empty middle through dp[1][2] = 2 to the corner.',
      '"abcd" answers 1 — no two ends ever agree, every cell copies a shorter span, and the seeded 1 survives to the corner.',
      '"cbbd" answers 2, not 3: a subsequence need not be contiguous, but "cbb" still does not read the same both ways.',
      'A single character answers 1: the diagonal seed is already the corner, and the span-length loop never runs.',
    ],
    timeComplexity: 'O(n²) — one cell per span',
    spaceComplexity: 'O(n²) for the full table; O(n) if i runs from n−1 down with two rolling rows',
  },
  {
    id: 'imp-85-valid-palindrome-iii',
    family: 'two-ended-table',
    title: 'Valid Palindrome III',
    invariant:
      'The characters that survive form a palindromic subsequence and the deleted ones are everything else, so the fewest deletions is exactly n − LPS(s) — which characters get cut never changes that number.',
    steps: [
      'Restate the question: answer true when n − LPS(s) ≤ k, so the whole problem is one longest-palindromic-subsequence run plus one comparison.',
      'Run that span DP as a rolling 1-D array: dp[j] is the row being written, and one saved variable carries the diagonal dp[i+1][j-1] from the row before.',
      'Walk i downward and j upward, stashing the old dp[j-1] into that saved variable before the write overwrites it.',
    ],
    mnemonic: 'Deletions are n minus the longest palindromic subsequence.',
    pitfall:
      'Testing n − LPS < k instead of ≤ k — "abcdeca" with k = 2 needs exactly 2 deletions and gets reported false, even though spending the whole budget is allowed.',
    edgeCases: [
      'k ≥ n − 1 is always true: one character is a palindrome, so at most n − 1 deletions are ever needed.',
      'A string that already reads the same both ways ("aba") is true for every k with 0 deletions — the DP returns n and the difference is zero.',
      '"abcdef" with k = 2 is false: the LPS is 1, so 5 deletions are required and the budget cannot cover them.',
      'With k = 1 this is Valid Palindrome II: two pointers that try skipping either end once settle it in O(n) without building the table at all.',
    ],
    timeComplexity: 'O(n²) for the span DP, then O(1) for the comparison',
    spaceComplexity: 'O(n) — one rolling row and one saved diagonal cell',
  },
  {
    id: 'imp-57-check-if-an-original-string-exists-given-two-enc',
    family: 'two-ended-table',
    title: 'Check if An Original String Exists Given Two Encoded Strings',
    invariant:
      'The state (i, j, diff) is complete: diff is how many original characters one side has already committed beyond the other, and because a single digit run encodes at most 1000 characters diff stays inside a bounded window, so the memo has a finite key space.',
    steps: [
      'At a digit, read the whole digit run and try every way it splits into numbers — "12" encodes a run of 12 and also 1 then 2, a run of 3.',
      'Carry one signed slack counter diff: a digit run adds its split lengths to its own side, and a letter is spent only by the side that is behind.',
      'When diff is 0 both sides must present a real letter and those letters must be equal; memoize on (i, j, diff) so no reconciliation is explored twice.',
    ],
    mnemonic: 'One signed slack dial: runs add slack, and only the side behind spends a letter.',
    pitfall:
      'Reading a digit run as the single number it spells — "l12t" then only ever means a 12-character gap, and every original whose gap is 1 + 2 = 3 characters long is wrongly rejected.',
    edgeCases: [
      '"l2t" against "leet" is true: the run 2 covers e and e, diff returns to 0, and then t meets t.',
      '"ab" against "a2" is false — a wildcard run is an exact length, not an upper bound, so "a2" is always 3 characters and "ab" is 2.',
      'Acceptance needs both cursors at the end AND diff = 0; a side that finishes still owing slack is a rejection, not a match.',
      'Two different encodings can still meet: "3" and "12" both reach a 3-character gap once the run 12 is split into 1 and 2.',
    ],
    timeComplexity: 'O(m·n·2000) — one memo entry per (i, j, diff) with diff bounded by ±1000',
    spaceComplexity: 'O(m·n·2000) for the memo, O(m + n) recursion depth',
  },
  {
    id: 'imp-68-longest-string-chain',
    family: 'chain-table',
    title: 'Longest String Chain',
    invariant:
      'A predecessor is always strictly shorter, so once the words are visited in length order every possible predecessor of the current word already holds its final score — dp[word] is correct the moment it is written and is never revisited.',
    steps: [
      'Sort the words by length ascending; that alone guarantees a predecessor is processed before its successor.',
      'For each word build its L single-deletion strings and look each up in the dp map, scoring a missing key as 0.',
      'Write dp[word] = best found + 1, and return the largest value in the map rather than the last one written.',
    ],
    mnemonic: 'Sort by length; delete one letter to find the parent.',
    pitfall:
      'Scanning the words in input order — ["xbc","pcxbcf","xb","cxbc","pcxbc"] then scores pcxbcf before pcxbc exists in the map and answers 3 instead of 5.',
    edgeCases: [
      'A single word answers 1: a chain of one is still a chain.',
      '["a","bb","ccc"] answers 1, not 3 — deleting a letter from bb gives b and never a, so no word here is any other word’s predecessor.',
      'The letters keep their order: "abc" is a predecessor of "aebc" but not of "cbae", although cbae holds the same letters plus e, so the check is a deletion, not an anagram test.',
      'Two words of the same length can never link, so ties in the length sort may break either way — ["ab","ba"] answers 1.',
    ],
    timeComplexity:
      'O(n log n + n·L²) — L deletions per word, each an O(L) string build and lookup',
    spaceComplexity:
      'O(n) — one dp map entry per word, keyed by the input words themselves; each deletion string is temporary',
  },
  {
    id: 'imp-62-filling-bookcase-shelves',
    family: 'chain-table',
    title: 'Filling Bookcase Shelves',
    invariant:
      'dp[i] is the least total height for the first i books when book i is the last book on its shelf; the books never reorder, so a solution is nothing but a choice of shelf breaks.',
    steps: [
      'Walk i from 1 to n and start dp[i] at dp[i-1] + height(i) — book i alone on a fresh shelf.',
      'Extend that last shelf leftward through j while the accumulated width stays within shelfWidth, tracking the running tallest book on it.',
      'Take dp[i] = min over those j of dp[j-1] + tallest(j..i); the shelf below is already sealed, so only the last shelf is being chosen.',
    ],
    mnemonic: 'The last shelf is a suffix; you pay for its tallest book.',
    pitfall:
      'Packing each shelf greedily to the width limit — books [[1,1],[2,3],[2,3],[1,1],[1,1],[1,1],[1,2]] at width 4 fills 3 + 3 + 2 and reports 8, while breaking early after the first book gives 1 + 3 + 2 = 6.',
    edgeCases: [
      'dp[0] = 0 is the seed the first shelf reads; the first book therefore always starts a shelf and dp[1] is its height alone.',
      'A book as wide as the whole shelf occupies one by itself — the inner loop stops the moment adding it would exceed shelfWidth.',
      'books [[1,3],[2,4],[3,2]] at width 4 answers 6: the third book cannot join the first two, so it pays its own height of 2.',
      'The given order is part of the problem; sorting the books by height can raise or lower the total, and either way answers a different question.',
    ],
    timeComplexity: 'O(n²) worst case — each i walks back while the shelf width allows',
    spaceComplexity: 'O(n) for the dp rail',
  },
  {
    id: 'imp-75-minimum-deletions-to-make-string-balanced',
    family: 'chain-table',
    title: 'Minimum Deletions to Make String Balanced',
    invariant:
      'After scanning a prefix, `best` is the fewest deletions that balance that prefix and `bCount` is how many b’s the prefix has seen — every b already counted is a standing offer to delete all of them instead of deleting one more a.',
    steps: [
      'Sweep left to right carrying exactly two numbers: bCount and best.',
      'On a b, delete nothing — a b appended to a balanced prefix keeps it balanced, so only bCount grows.',
      'On an a, choose the cheaper of deleting this a (best + 1) and deleting every b before it (bCount).',
    ],
    mnemonic: 'Every a either dies or kills every b in front of it.',
    pitfall:
      'Doing best += 1 at every a that follows a b and never considering the b-side option — "bbaaaaabb" then deletes all five a’s and answers 5, where deleting the two leading b’s costs 2.',
    edgeCases: [
      '"aaabbb" answers 0: it is already balanced, and best never leaves its starting zero.',
      'A string of one letter only ("aaaa" or "bbbb") answers 0: with no b before any a, the b-side option costs 0 at every a.',
      '"ba" answers 1, and either character may be the one removed; the count is what matters, not the choice.',
      '"bbaaaaabb" answers 2 because deleting the two leading b’s beats deleting five a’s — the bCount branch is what makes that visible.',
    ],
    timeComplexity: 'O(n) — one pass, constant work per character',
    spaceComplexity: 'O(1) — two running integers, no table',
  },
  {
    id: 'imp-73-maximum-number-of-points-with-cost',
    family: 'chain-table',
    title: 'Maximum Number of Points with Cost',
    invariant:
      'After a row is finished, dp[j] is the best total for any path ending in column j of that row with every |i − j| move cost already paid — so the next row needs dp alone and never looks further up.',
    steps: [
      'Carry one row: dp[j] is the best total ending in column j of the row just completed.',
      'Rewrite max over k of (dp[k] − |j − k|) as two linear passes: left[j] = max(left[j-1] − 1, dp[j]) and right[j] = max(right[j+1] − 1, dp[j]).',
      'Write the new dp[j] = points[i][j] + max(left[j], right[j]); the answer is the largest cell of the final row, not its last cell.',
    ],
    mnemonic: 'Two lanterns, left and right, each dimming by one per column.',
    pitfall:
      'Taking max(dp) with no travel cost — [[1,2,3],[1,5,1]] then adds 5 to the row-0 maximum 3 and reports 8, while the true answer pays |1 − 2| and is 7.',
    edgeCases: [
      'A single row pays no move cost at all, so [[1,2,3]] answers 3 — its own maximum.',
      'A single column makes every |j − k| zero, so [[1],[5]] answers 6 by simple addition.',
      'Staying in the same column is always legal at cost 0, so dp[j] is never worse than points[i][j] + previous dp[j].',
      'With 10⁵ rows the running total outgrows 32 bits; accumulate in 64-bit integers or the maximum wraps negative.',
    ],
    timeComplexity: 'O(m·n) — two linear sweeps per row instead of an n² pairing',
    spaceComplexity: 'O(n) — one rolling row plus the two sweep lanes',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  DP_REF_TABLE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireDpRefTableProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book dp reference-table problem is missing: ${id}`);
  return problem;
}

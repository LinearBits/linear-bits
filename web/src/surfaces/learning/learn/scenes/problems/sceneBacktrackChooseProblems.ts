import type { SceneProblem } from '../sceneBookTypes';

/**
 * Canonical backtracking records for the choosing corridor: the ten problems
 * whose whole difficulty is *which candidate a level is allowed to offer*.
 *
 * The catalog ships these as implementation drills, and the generated briefs
 * describe them all the same way ("recurse, then undo"), which is exactly the
 * sentence that makes them blur together. Each record below is authored by hand
 * so the ten invariants stay distinguishable: a start index is not a used[]
 * array, a used[] array is not a swap, a swap is not a balance counter, and the
 * difference between recording at every node and recording only at a leaf is
 * the difference between 2^n answers and one.
 *
 * Ids are the catalog item ids; `studioItemId` carries the plugin id that
 * "Open problem" resolves when it differs from the record id.
 */
const BACKTRACK_CHOOSE_SCENE_PROBLEMS = [
  {
    id: 'n-queens',
    family: 'placement',
    title: 'N-Queens',
    invariant:
      'Every prefix of the answer is already a legal board: after r levels the r queens occupy r distinct rows, r distinct columns, r distinct ↘ diagonals and r distinct ↗ diagonals, so a new square is only ever tested against the queens above it and never against the empty rows below.',
    steps: [
      'Fix the row and choose only the column: level r places exactly one queen, which makes a row conflict structurally impossible and shrinks the board to n choices per level.',
      'Reject column c when some row r′ above holds queens[r′] == c or |queens[r′] − c| == r − r′ — the same column, or a shared ↘ or ↗ diagonal.',
      'Set queens[r] = c and recurse on row r + 1; a true return passes straight up, a false return slides c right, and a row that runs out of columns returns false so the row above moves.',
    ],
    mnemonic: 'One queen per floor; column, ↘ and ↗ are the three locked doors.',
    pitfall:
      'Testing only one diagonal — queens[r′] − c == r′ − r with no absolute value checks the ↘ line r − c and never the ↗ line r + c. n = 4 still happens to answer [1, 3, 0, 2], but n = 6 returns [0, 3, 5, 4, 2, 1], whose rows 2 and 3 share the ↗ line r + c = 7.',
    edgeCases: [
      'n = 1 answers [0]: the single square conflicts with nothing, and row 1 == n ends the search at once.',
      'n = 2 and n = 3 have no legal board at all, so every root column dead-ends and the answer is no placement and false (nil, false) rather than a half-filled row array.',
      'Scan only the rows above: the rows below still hold −1, and testing them would refuse (0, 0) because |−1 − 0| = |1 − 0|, so the search would report no board even for n = 4.',
      'Because the walk stops at the first complete board, n = 4 answers [1, 3, 0, 2] and n = 6 answers [1, 3, 5, 0, 2, 4] — the column-0 start is explored first in both and is a dead end in both.',
    ],
    timeComplexity:
      'O(n!) search tree — level r has at most n − r free columns — and each candidate costs an O(r) scan of the queens above (the bitmask variant tests in O(1))',
    spaceComplexity: 'O(n) for the row array and O(n) recursion depth',
  },
  {
    id: 'subsets',
    family: 'enumeration',
    title: 'Subsets',
    invariant:
      'A call that owns nums[start:] holds a path that is already a finished answer, so the 2^n subsets are the 2^n nodes of the recursion tree — one per call — rather than only its leaves.',
    steps: [
      'Copy the path into the output the moment the call begins; the root records first, and that copy is the empty subset.',
      'Loop i from start to n − 1: append nums[i], recurse with start = i + 1, then pop it back off before the next i.',
      'Let the start index — not a used[] array — enforce order, so {1, 2} is only ever generated as 1 then 2 and never again as 2 then 1.',
    ],
    mnemonic: 'Record at every landing; the turnstile only turns forward.',
    pitfall:
      'Recording path itself instead of a copy — in Python and Java every row is then the same list, which the last pop leaves empty, so [1, 2, 3] answers eight []s; in Go the rows share backing arrays, and [4, −1, 0, 7, 2] comes back with [4, −1, 0, 2] twice and no [4, −1, 0, 7].',
    edgeCases: [
      'nums = [] answers exactly one subset, the empty one, because the root records before it loops.',
      'nums = [1, 2] answers 4 — {}, {1}, {1,2}, {2} — and the tree has only two leaves, which is why recording at leaves alone would answer 2.',
      'Duplicate inputs break the 2^n count: [1, 2, 2] has 8 nodes but only 6 distinct subsets, so that variant must sort and skip equal siblings.',
      'The output alone holds n · 2^(n − 1) numbers, so no rewrite can beat exponential time; pruning helps only when a predicate filters which subsets are wanted.',
    ],
    timeComplexity: 'O(n · 2^n) — 2^n nodes, each copying a path of length up to n',
    spaceComplexity: 'O(n · 2^n) for the output, O(n) for the path and the recursion stack',
    studioItemId: 'imp-26-subsets',
  },
  {
    id: 'imp-27-combinations',
    family: 'enumeration',
    title: 'Combinations',
    invariant:
      'The path is strictly increasing at every moment, so each set of k numbers has exactly one route through the tree — the one that visits its members in ascending order — and no dedupe pass is ever needed.',
    steps: [
      'Begin each level at the number after the last one chosen, so the path can only climb and a value is never revisited.',
      'Stop the level at i ≤ n − (k − len(path)) + 1: past that bound too few numbers remain above i to ever reach length k, so break rather than recurse into a branch that cannot finish.',
      'Record only when len(path) == k, then pop and let the loop advance; an interior node here is a prefix, not an answer.',
    ],
    mnemonic: 'Climb only upward; record only at length k.',
    pitfall:
      'Looping i from 1 to n at every level instead of from the previous choice + 1 — for n = 4, k = 2 that emits 16 ordered pairs including [1, 1] and [2, 1], where the answer is the 6 pairs above the diagonal.',
    edgeCases: [
      'k = 0 answers one combination, the empty one, since the root already has length 0.',
      'k = n answers exactly one, [1..n], because each level has a single legal continuation.',
      'k > n answers nothing: the prune bound is already empty at the root, so the loop body never runs.',
      'n = 4, k = 2 answers 6 and n = 5, k = 3 answers 10 — the count is C(n, k), so the output itself is the cost floor.',
    ],
    timeComplexity:
      'O(k · C(n, k)) — one length-k copy per combination, with dead branches cut by the bound',
    spaceComplexity: 'O(k · C(n, k)) for the output, O(k) for the path and the recursion stack',
  },
  {
    id: 'imp-41-permutations',
    family: 'enumeration',
    title: 'Permutations',
    invariant:
      'At depth d the first d slots hold a prefix this whole subtree has committed to, and nums[d:] is exactly the multiset of values not yet used — the array is its own used[] bookkeeping, so no flag array exists to fall out of sync.',
    steps: [
      'At depth d swap each candidate nums[i], for i from d to n − 1, into slot d — that names the value sitting there for the entire subtree below.',
      'Recurse on depth d + 1; the suffix it is handed holds exactly the values not yet placed, in whatever order the swaps left them.',
      'Swap back before the next i so the level returns the array exactly as it was handed; a call with d == n has every slot fixed and copies the array as one permutation.',
    ],
    mnemonic: 'Swap in, recurse, swap back; the tail is the unused pool.',
    pitfall:
      'Omitting the second swap — for [1, 2, 3] the array has drifted to [3, 2, 1] by the time the root reaches i = 2, so the run still prints six rows but only four distinct orderings, repeating [1, 2, 3] and [1, 3, 2] while [2, 1, 3] and [2, 3, 1] are never generated.',
    edgeCases: [
      'n = 1 answers one permutation: depth 0 has a single candidate (a swap with itself), and the call at depth 1 = n copies the row.',
      'nums = [1, 2] answers 2 and [1, 2, 3] answers 6 — n! rows, so the output dominates every other cost.',
      'Duplicate values break distinctness: [1, 1, 2] emits six rows but only three distinct orderings, so that variant keeps a per-level seen set and refuses a value already swapped into slot d; sorting does not survive the swaps, and comparing only against nums[d] still lets [1, 1, 2, 2] fix a leading 2 twice.',
      'Swap order is not lexicographic order — [1, 2, 3] comes out as 123, 132, 213, 231, 321, 312 — so any assertion against a sorted expectation must sort the result first.',
    ],
    timeComplexity: 'O(n · n!) — n! leaves, each copying a length-n row',
    spaceComplexity: 'O(n · n!) for the output, O(n) for the shared array and the recursion stack',
  },
  {
    id: 'imp-43-permutations',
    family: 'enumeration',
    title: 'Permutations (string)',
    invariant:
      'One byte slice is the whole board: b[0:low] is the prefix this branch has committed to and b[low:high+1] holds exactly the bytes still unplaced, so a leaf has nothing left to build and only has to freeze the board into a fresh string.',
    steps: [
      'Convert the string to []byte once and permute that single slice; never rebuild a string per branch, since strings are immutable and each rebuild is a full copy.',
      'Recurse on the range low..high, and when low == high the board is fully committed — copy it into a new string and return.',
      'For each i in low..high swap bytes low and i, recurse on low + 1, and swap back so the caller sees the slice it lent out.',
    ],
    mnemonic: 'Permute the bytes; freeze the string at low == high.',
    pitfall:
      'Writing the loop as `for i := low; i < high; i++` — high is the last index, not the length, so every level silently drops its final candidate and "abc" answers only abc and bac instead of six strings.',
    edgeCases: [
      '"" answers [] because high = −1 and the loop never runs, while a single character answers one string because low == high already holds at the first call.',
      '"ab" answers 2 and "abc" answers 6 — s! rows, so a 10-character input is already 3.6 million strings.',
      'Repeated letters collapse: "aab" prints six rows but only three distinct strings, so distinctness needs a per-level set of the letters already swapped into slot low; sorting first and skipping equal neighbours breaks once swaps reorder the tail ("aabbc" then emits 37 rows for 30 strings).',
      'Recording the []byte itself rather than string(b) stores an alias, and after the walk unwinds every entry reads "abc" — the copy at the leaf is what makes the answer real.',
    ],
    timeComplexity: 'O(s · s!) — s! leaves, each materializing a length-s string',
    spaceComplexity: 'O(s · s!) for the output, O(s) for the byte slice and the recursion stack',
  },
  {
    id: 'imp-42-cartesian-product-of-multiple-arrays',
    family: 'enumeration',
    title: 'Cartesian Product of Multiple Arrays',
    invariant:
      'Depth equals list index: a call at depth d has taken exactly one element from each of lists 0..d − 1, so the path length is always d and the branching factor is len(lists[d]) rather than a candidate pool that shrinks as elements are used.',
    steps: [
      'Advance by list, not by element: level d loops over every element of lists[d] and always recurses on d + 1.',
      'Record when d == len(lists); the path then holds one element per list, in list order, so no sorting or reordering is needed.',
      'Turn the path into a key that keeps element boundaries (length-prefix each element, or use a tuple) and keep the tuple only when the key set has not seen it, since equal elements inside one list would otherwise emit the same tuple twice.',
    ],
    mnemonic: 'One level per list; every level takes exactly one.',
    pitfall:
      'Reusing the subsets shape — advancing a start index over one flattened element pool instead of recursing on d + 1 — makes [[1,2],[3,4],[5]] emit rows like [3, 4, 5] that take two elements from list 1 and none from list 0, while the four real tuples [1,3,5], [1,4,5], [2,3,5] and [2,4,5] all begin with a 1 or a 2.',
    edgeCases: [
      'An empty list anywhere ([[1,2],[],[5]]) makes the whole product empty: level 1 has nothing to loop over, so zero tuples come back, not the [1, 5] and [2, 5] that skipping the empty list would give.',
      'Zero lists answers one tuple, the empty one, exactly as k = 0 does for combinations.',
      '[[1,2],[3,4],[5]] answers 4 and [[a,b],[x,y]] answers 4 — the count is the product of the lengths, so appending one two-element list doubles the run.',
      'Duplicates inside a list ([[1,1],[3]]) reach [1, 3] twice and the key set keeps it once; the key must keep element boundaries, because a plain join merges [1, 23] with [12, 3] and a comma join merges ["a,b", "c"] with ["a", "b,c"].',
    ],
    timeComplexity:
      'O(k · P) where k is the number of lists and P the product of their lengths — one length-k copy per tuple',
    spaceComplexity:
      'O(k · P) for the output and the key set, O(k) for the path and the recursion stack',
  },
  {
    id: 'imp-32-generate-binary-strings',
    family: 'enumeration',
    title: 'Generate Binary Strings',
    invariant:
      'Nothing is ever rejected: every node at depth d spells one distinct prefix of length d and both children of every node are legal, so the tree is a perfect binary tree and its 2^n leaves are the answer with no filtering step at all.',
    steps: [
      'Branch twice unconditionally at every level: recurse on path + "0", then on path + "1" — each child gets a new string, so returning is the undo and the second branch starts clean.',
      'Record only at depth n — unlike subsets, an interior node here is a prefix of an answer and not an answer.',
      'Start the walk from the empty string; a reused length-n buffer (assign buf[d], copy only at the leaf) is the same walk without building a new prefix string at every call.',
    ],
    mnemonic: 'Two doors at every landing; the ledger sits only at the end.',
    pitfall:
      'Copying the subsets shape and recording at every call — for n = 3 that returns the 15 nodes of the tree ("", "0", "00", "000", "001", "01", …) instead of 8, because a two-character prefix like "01" is a landing, not a binary string of length 3.',
    edgeCases: [
      'n = 0 answers one string, the empty one, since the root already sits at depth n.',
      'n = 2 answers 4 and n = 3 answers 8 — exactly 2^n, because no branch is ever pruned.',
      'The output is lexicographic only if "0" is written before "1" at every level; swapping those two lines reverses the whole list.',
      'Recursion depth is n and not 2^n, so n = 30 means a stack of 30 frames and an output of a billion rows — the stack is never the thing that breaks.',
    ],
    timeComplexity: 'O(n · 2^n) — 2^n leaves, each materializing a length-n string',
    spaceComplexity:
      'O(n · 2^n) for the output; the recursion is n deep, and the prefixes alive on the stack total O(n²) (O(n) with a reused buffer)',
  },
  {
    id: 'imp-28-combination-of-subset-strings',
    family: 'enumeration',
    title: 'Combination of Subset Strings',
    invariant:
      'Every level offers the whole charset again, so the path is an ordered word rather than a set: position carries meaning, "ab" and "ba" are two different answers, and there is no start index anywhere in the recursion.',
    steps: [
      'Loop the entire charset at every level — reuse is allowed, so no door closes behind a chosen character.',
      'Append the character, recurse at depth + 1, and pop it; the depth is exactly the length of the word so far.',
      'Record when depth == k and return immediately; a shorter path is a prefix, not an answer.',
    ],
    mnemonic: 'Whole alphabet every level; the door never closes behind you.',
    pitfall:
      'Carrying the start index over from the combinations template — recursing with dfs(i, depth + 1) instead of dfs(0, depth + 1) — makes "abc", k = 2 answer the 6 non-decreasing words aa, ab, ac, bb, bc, cc instead of the 9 that also contain ba, ca and cb.',
    edgeCases: [
      'k = 0 answers one word, the empty one, whatever the charset holds.',
      'An empty charset with k ≥ 1 answers nothing, because the loop at depth 0 has no character to try.',
      'The characters are assumed distinct: the reference does not dedupe, so "aab", k = 2 would emit 9 words with only 4 distinct ones — dedupe the charset first if repeats can occur.',
      '"ab", k = 2 answers 4 and "abc", k = 2 answers 9 — the count is s^k, so the output grows exponentially in k and one extra letter multiplies it by ((s + 1) / s)^k.',
    ],
    timeComplexity: 'O(k · s^k) — s^k leaves, each copying a length-k word',
    spaceComplexity: 'O(k · s^k) for the output, O(k) for the path and the recursion stack',
  },
  {
    id: 'imp-29-combination-sum-ii',
    family: 'pruned-sum',
    title: 'Combination Sum II',
    invariant:
      'After the sort, a live node holds a non-negative remainder and may still use exactly the indices a[start:], each at most once — so the first candidate that exceeds the remainder proves every candidate behind it does too.',
    steps: [
      'Sort the candidates first: the sort is what makes both the duplicate skip and the early break legal.',
      'At index i > start, skip a[i] when a[i] == a[i − 1] — the first copy at this level already opened every branch the twin would open.',
      'Break, not continue, when a[i] exceeds the remainder, and recurse with start = i + 1 so each index is spent at most once.',
    ],
    mnemonic: 'Sort, skip the twin, break on the first overshoot.',
    pitfall:
      'Writing the duplicate skip as "if a[i] == a[i − 1] continue" without the i > start guard — that also blocks the second 1 from being taken inside the branch that already took the first, so [1, 1, 6] vanishes and [10,1,2,7,6,1,5] with target 8 answers 3 combinations instead of 4.',
    edgeCases: [
      'Both 1s are needed: [1, 1, 6] spends the twin at two different depths, while the skip only stops the second 1 from starting its own branch at the same level.',
      'target = 0 answers one combination, the empty one; a branch that reaches remainder 0 records and returns instead of hunting for zeros.',
      'A candidate larger than the target — 10 in [1,1,2,5,6,7,10] — is dropped together with everything past it by a single sorted break.',
      '[2,5,2,1,2] with target 5 answers 2, [1, 2, 2] and [5], so a combination may reuse an equal value as long as the copies come from different indices.',
    ],
    timeComplexity:
      'O(n · 2^n) worst case for n candidates — at most 2^n index subsets, each copied in O(n) — and far below that once the sorted break fires',
    spaceComplexity: 'O(n) for the path and the recursion stack, plus the output',
  },
  {
    id: 'imp-34-generate-parentheses',
    family: 'pruned-sum',
    title: 'Generate Parentheses',
    invariant:
      'Every prefix on the path is still repairable: open ≤ n and close ≤ open hold at all times, so an invalid string is never built and no validity check is ever run — the two counters are the validator.',
    steps: [
      'Append "(" whenever open < n, with no other condition, since an unmatched opener can always be closed later.',
      'Append ")" whenever close < open — closing past the openers is the single move that makes a prefix unrepairable.',
      'Record when the path reaches length 2n (then open == close == n); path + "(" builds a new string, so returning from a branch leaves the caller\'s path unchanged.',
    ],
    mnemonic: 'Open under n, close under open; the counters are the validator.',
    pitfall:
      'Guarding the close with close < n instead of close < open — for n = 3 that generates all 20 arrangements of three "(" and three ")", including "())(()" and ")((())", and then needs a separate validity filter to get back to the 5 balanced strings.',
    edgeCases: [
      'n = 0 answers one string, the empty one, because open == close == n already holds at the root.',
      'n = 1 answers "()" alone and n = 2 answers "(())" and "()()" — the count is the Catalan number, so n = 3 gives 5 and n = 10 gives 16796.',
      'The two branches are not symmetric: at the root close < open is false, so "(" is the only legal first character.',
      'Every leaf sits at depth exactly 2n and no branch ever dies early, so the walk backtracks only out of finished strings, never out of dead ends.',
    ],
    timeComplexity:
      'O(n · C_n) where C_n is the nth Catalan number — one length-2n string per leaf',
    spaceComplexity:
      'O(n · C_n) for the output; the recursion is 2n deep, and the prefixes alive on the stack total O(n²) (O(n) with a reused buffer)',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  BACKTRACK_CHOOSE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireBacktrackChooseProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book backtracking problem is missing: ${id}`);
  return problem;
}

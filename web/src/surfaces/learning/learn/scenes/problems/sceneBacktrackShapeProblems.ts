import type { SceneProblem } from '../sceneBookTypes';

/**
 * Backtracking, the shape half: the problems where the choices are cuts in a
 * string, operators between digits, or steps on a board — never a permutation
 * of a bag of numbers.
 *
 * These records are authored here rather than adapted from the memory hub
 * because the hub generates its backtracking cards from `problemBriefs.ts`,
 * which yields templated prose ("During <Pattern>, preserve this rule…"). The
 * load-bearing sentence for every one of these is what stays true about the
 * *partial* answer — how many octets are still owed, which operand is still
 * held, which cells still wear a scar — and a template cannot say that. Ids are
 * the catalog item ids, so "Open problem" resolves without a `studioItemId`.
 */
const BACKTRACK_SHAPE_SCENE_PROBLEMS = [
  {
    id: 'imp-40-restore-ip-addresses',
    family: 'partition',
    title: 'Restore IP Addresses',
    invariant:
      'At every level the digits behind the cursor are already split into k finished octets and the digits ahead must fill exactly 4 − k more, so a partial path can still reach an answer only while the remaining length sits between 4 − k and 3 × (4 − k).',
    steps: [
      'At position i with k < 3 octets placed, cut 1, 2 or 3 digits and reject the cut on the spot when the segment exceeds 255, or starts with 0 while being longer than one digit.',
      'Recurse from the end of an accepted cut with k + 1 placed and the segment joined onto a new path string, so returning is the undo; then try the next cut length.',
      'Once k reaches 3, the rest of the string is the fourth octet: record the path plus that rest only when the rest is itself legal (1 to 3 digits, no leading zero, at most 255), so no digit is ever left over.',
    ],
    mnemonic:
      'Four boxes, three cuts each; the string must run out exactly as the fourth box fills.',
    pitfall:
      'Rejecting every segment that starts with 0 instead of only those longer than one digit — "0000" then has no legal octet anywhere, so the function returns [] where the single answer 0.0.0.0 belongs.',
    edgeCases: [
      '"0000" answers exactly one address, 0.0.0.0: each octet is the lone digit 0, which is legal, while "00" never is.',
      'Fewer than 4 or more than 12 digits can never form an address, so "1111111111111" answers [] before the first cut is tried.',
      '"25525511135" answers two addresses — 255.255.11.135 and 255.255.111.35 — because only the third dot has any room to move.',
      '"256" has three digits yet fails where "255" passes, so a length check alone is not enough — compare the value of every segment with 255 as well.',
    ],
    timeComplexity:
      'O(1) — at most 3³ dot placements over a string of at most 12 digits, each octet checked in O(1)',
    spaceComplexity:
      'O(1) — four segments on the path and a recursion four frames deep, output aside',
  },
  {
    id: 'imp-30-decode-numbers',
    family: 'partition',
    title: 'Decode Numbers',
    invariant:
      'Every decoding of digits[0..i) is some decoding of digits[0..j) followed by one dictionary key spanning j..i, so the branches taken at a position partition the answers below it — nothing is counted twice and nothing is missed.',
    steps: [
      'At position i, test each dictionary key against the prefix starting there; for the 1–26 letter map that is the one-digit key, plus the two-digit key when it lands under 27.',
      'Push a matching key onto the path, recurse from i plus that key’s length, and pop it again before trying the next key.',
      'Record the joined path when the cursor reaches the end of the string; a position where no key matches returns having recorded nothing.',
    ],
    mnemonic:
      'Every key that fits the prefix is a branch; only the end of the string is a place to write.',
    pitfall:
      'Letting a segment that starts with 0 match a key — "06" then reports one decoding and "106" reports two, when 0 opens nothing at all and the right answers are 0 and 1.',
    edgeCases: [
      '"12" answers 2 (ab and l); "226" answers 3 (bbf, bz and vf).',
      '"06" answers 0 — no key spells 0, so the very first position dead-ends before a letter is strung.',
      '"10" answers 1 (j), and "100" answers 0, because the trailing 0 can never be consumed by any key.',
      '"27" answers 1: the two-digit key is out of range, so only the one-digit keys 2 and 7 apply.',
    ],
    timeComplexity:
      'O((d + s) · 2^s): only a one-digit and a two-digit key can fit at a position, so an s-digit string has at most Fibonacci(s + 1) ≤ 2^s decodings, each call scans the d keys and each decoding costs O(s) to build; counting alone, memoized on the position, is O(s · d)',
    spaceComplexity: 'O(s · 2^s) for the emitted decodings, O(s) for the path and the recursion',
  },
  {
    id: 'imp-36-letter-combinations-of-a-phone-number',
    family: 'partition',
    title: 'Letter Combinations of a Phone Number',
    invariant:
      'The length of the path always equals the number of digits already consumed, so depth and digit index are the same number, and a path is an answer exactly when that number reaches digits.length.',
    steps: [
      'Map each digit to its keypad letters once, up front: 2 → abc through 9 → wxyz, with 7 and 9 holding four letters each.',
      'At depth i, loop the letters of digits[i] and recurse at i + 1 on path + letter, a new string, so the path of the current call never changes.',
      'Return [] at once for empty digits; otherwise record the path when i equals digits.length and return without branching further.',
    ],
    mnemonic: 'One level per digit, one branch per letter, and write only at the bottom.',
    pitfall:
      'Returning [""] for an empty digit string — the base case fires at depth 0 and reports one combination where the answer is an empty list, and every caller counting results is off by one.',
    edgeCases: [
      'digits = "" answers [] (zero combinations), not [""] — the empty word is not a word here.',
      'digits = "2" answers 3 and digits = "23" answers 9; the count is the product of the key sizes, which is 3ⁿ only when no 7 or 9 appears.',
      '"7" and "9" carry four letters, so "79" answers 16 while "23" answers 9.',
      'Inputs hold only the digits 2–9. This pad maps 0 and 1 to themselves, so "20" would give a0, b0 and c0, while a pad with empty strings there would silently return [].',
    ],
    timeComplexity: 'O(s · 4^s) — up to 4^s combinations, each of length s to copy out',
    spaceComplexity:
      'O(s · 4^s) for the answers; the recursion is s deep and its prefixes total O(s²)',
  },
  {
    id: 'imp-33-strobogrammatic-number-ii',
    family: 'partition',
    title: 'Strobogrammatic Number II',
    invariant:
      'Turning the finished string 180° maps position i onto position n − 1 − i, so the two rims are decided by one choice and every character written so far has already fixed its own mirror.',
    steps: [
      'Fill one length-n buffer from both ends: at (low, high) write one of the pairs 0…0, 1…1, 8…8, 6…9 and 9…6, then recurse on (low + 1, high − 1).',
      'Skip the 0…0 pair only when low == 0, since a leading zero is not a number of length n.',
      'When low == high, record the buffer once each with 0, 1 and 8 in the middle; when low > high, record the buffer as it is.',
    ],
    mnemonic: 'Fill pairs from both rims inward; only the outermost pair may not be 00.',
    pitfall:
      'Applying the leading-zero bar at every level instead of only the outermost one — every number with a zero pair inside it, 1001 included, disappears, so n = 4 answers 16 where 20 is right.',
    edgeCases: [
      'n = 1 answers ["0", "1", "8"]: a lone 0 is the whole number and is allowed, unlike a leading 0.',
      'n = 2 answers 4 (11, 69, 88, 96) — 00 is dropped only because that pair sits at the outermost level.',
      'Odd n needs the single-middle case (low == high), so n = 3 answers 12: four legal outer pairs times three middles.',
      'The digits 2, 3, 4, 5 and 7 belong to no pair, so no strobogrammatic number ever contains one of them.',
    ],
    timeComplexity: 'O(n · 5^(n/2)) — about 5^(n/2) strings, each assembled in O(n)',
    spaceComplexity: 'O(n · 5^(n/2)) for the held answers, O(n) recursion depth',
  },
  {
    id: 'imp-31-expression-add-operators',
    family: 'expression',
    title: 'Expression Add Operators',
    invariant:
      'Every frame carries three numbers — the position, the value of the expression so far, and the last term exactly as it was applied (signed, and already multiplied through any × run) — so a × can take that term back and re-apply it at the higher precedence without ever re-parsing the string.',
    steps: [
      'At position i take num[i..j] as the next operand for every j, breaking out of that loop as soon as the operand starts with 0 and is longer than one digit.',
      'Branch three ways: + gives (cur + n, prev = n), − gives (cur − n, prev = −n), and × gives (cur − prev + prev × n, prev = prev × n).',
      'Seed the first operand with no sign in front of it, and record the built string when the cursor reaches the end and cur equals the target.',
    ],
    mnemonic: 'Hold the last term; times takes it back before it multiplies.',
    pitfall:
      'Evaluating left to right and treating × like +: "2+3*2" then scores (2+3)×2 = 10 instead of 8, so "232" with target 8 keeps only 2*3+2 and throws the second real answer away.',
    edgeCases: [
      '"123" with target 6 answers 2 — 1+2+3 and 1×2×3 — while 1+23, 12+3 and 12×3 all miss.',
      '"105" with target 5 answers 2 (1×0+5 and 10−5): the operand 05 is barred, but a lone 0 is a fine operand.',
      '"00" with target 0 answers 3 — 0+0, 0−0 and 0×0 — because the single operand 00 is barred while each lone 0 is legal.',
      'The operand "2147483648" is already past 2^31 − 1: in 32 bits it wraps to −2147483648 and falsely matches that target, so cur, prev and the operand all have to be 64-bit.',
    ],
    timeComplexity:
      'O(n · 4^n) — three operators plus an operand split at each of the n − 1 gaps, and O(n) to build every recorded string',
    spaceComplexity: 'O(n) for the recursion and the path, output aside',
  },
  {
    id: 'imp-39-different-ways-to-add-parentheses',
    family: 'expression',
    title: 'Different Ways to Add Parentheses',
    invariant:
      'Every parenthesisation of a range has exactly one outermost operator, so naming that operator splits the range’s results into disjoint groups: one group per sign, each the left list crossed with the right list.',
    steps: [
      'Scan the range for an operator; when it holds none the range is a number, so return the one-element list holding it.',
      'For each operator in the range, recurse on the text to its left and on the text to its right.',
      'Combine every left value with every right value under that operator and append them all — never deduplicate.',
    ],
    mnemonic: 'Each sign takes its turn as the root; cross the two sides it makes.',
    pitfall:
      'Collecting into a set, or deduplicating the combined list — "2*3-4*5" reaches −10 through two different trees, so the answer holds five values and a set reports four.',
    edgeCases: [
      '"2-1-1" answers [2, 0]: rooting at the first − gives 2 − 0, rooting at the second gives 1 − 1.',
      '"2*3-4*5" answers five values (−34, −14, −10, −10 and 10); the two −10s come from different trees and both count.',
      'A bare "11" answers [11], so the base case has to read multi-digit numbers rather than single characters.',
      'The number of trees is the Catalan number of the operator count — ten operators already give 16796 values — so the output size dominates, and memoizing ranges only avoids recomputing shared sub-ranges.',
    ],
    timeComplexity:
      'O(4ⁿ / n^1.5) results in the worst case (Catalan), each pair combined in O(1); memoizing ranges solves each range once',
    spaceComplexity: 'O(Catalan) held values plus O(n²) memo entries, O(n) recursion depth',
  },
  {
    id: 'imp-38-nested-list-weight-sum',
    family: 'expression',
    title: 'Nested List Weight Sum',
    invariant:
      'A frame always knows its own depth: whatever the caller passed down, every integer the frame holds is worth value × that depth, and every list it holds is the same problem one story lower.',
    steps: [
      'Walk the list with a depth argument, starting the outermost call at depth 1.',
      'Add value × depth for each integer, and recurse into each nested list at depth + 1.',
      'Return the frame’s own total upward, so the outermost call returns the whole sum.',
    ],
    mnemonic: 'Integers pay value × depth; lists just go one story down.',
    pitfall:
      'Starting the outermost call at depth 0 — every integer is then weighted one story too light, so the top-level 2 in [[1,1],2,[1,1]] pays nothing at all and the walk returns 4 instead of 10.',
    edgeCases: [
      '[[1,1],2,[1,1]] answers 10, and [1,[4,[6]]] answers 27 — the single 6 alone contributes 18 of it.',
      'An empty nested list [[]] contributes 0, and recursing into it must not be an error.',
      'Negative integers are legal: [[-1],1] answers −2 + 1 = −1, so never assume the running sum only grows.',
      'The mirrored problem, weighting by inverse depth, needs either a first pass for the maximum depth or a level-by-level walk that re-adds the running level sum once per level — this DFS cannot be reused unchanged.',
    ],
    timeComplexity: 'O(N) over every integer and every list node in the structure',
    spaceComplexity: 'O(D) recursion depth, where D is the deepest nesting',
  },
  {
    id: 'imp-37-maximum-length-of-a-concatenated-string-with-uni',
    family: 'board-walk',
    title: 'Maximum Length of a Concatenated String with Unique Characters',
    invariant:
      'A frame is pinned by the index it has reached and the set of letters already used, so two paths meeting at the same index with the same 26 bits lit are interchangeable — and every node’s popcount is itself a legal answer, because skipping everything that remains is always allowed.',
    steps: [
      'Turn each string into a 26-bit mask up front and throw away any string whose popcount is smaller than its length.',
      'From start index idx, try each later mask i: when masks[i] & used is 0, recurse at i + 1 with used | masks[i]; a clashing mask is simply passed over.',
      'Score popcount(used) at every node visited and keep the running maximum.',
    ],
    mnemonic: 'A word is a row of switches; take it only when no switch is already on.',
    pitfall:
      'Skipping the repeated-letter check when building masks — "aa" folds into the single bit a and stays usable, so ["aa","bc"] reports 3 by popcount, or 4 by summed lengths, when the only unique-letter concatenation is "bc" at 2.',
    edgeCases: [
      '["un","iq","ue"] answers 4: un and ue share a u, so no three of them ever combine.',
      '["cha","r","act","ers"] answers 6 (chaers or acters), not the full 10 — any three of the pieces share a letter.',
      'A string with a repeated letter can never be included at all, so dropping it before the search starts is free.',
      'The empty concatenation is a valid choice scoring 0, so an array in which every string is dirty answers 0.',
    ],
    timeComplexity:
      'O(2ⁿ) subsets in the worst case, each extended in O(1) once masks are precomputed',
    spaceComplexity: 'O(n) for the masks and the recursion',
  },
  {
    id: 'imp-44-word-search',
    family: 'board-walk',
    title: 'Word Search',
    invariant:
      'Every call hands the board back exactly as it found it, so the scarred cells at any instant are precisely the live path — one cell per letter of word[0..i − 1] — and no cell can be spent twice on one path.',
    steps: [
      'At (r, c) for word[i]: succeed at once when i == len(word), before any bounds check; otherwise fail on out-of-bounds or on a cell that is not word[i].',
      'Overwrite the cell with a sentinel, recurse into the four neighbors for i + 1, then write the letter back before returning either verdict.',
      'Launch the walk from every cell of the board, stopping the sweep at the first launch that returns true.',
    ],
    mnemonic: 'Chalk the tile, branch four ways, wipe the chalk — win or lose.',
    pitfall:
      'Restoring the cell only on the successful path, or not at all — the sentinel outlives its branch, so a later launch that would have spelled the word walks into a # and the search returns false for a word the board holds: on [[A,B],[A,A]] the failed launch at (0,0) leaves # on (0,0) and (1,0), and "AAB" answers false.',
    edgeCases: [
      '"ABCCED" answers true and "ABCB" answers false on the same board: the single B is already on the path when the fourth letter asks for it.',
      'A word longer than rows × columns can never fit, which is worth rejecting before the first launch.',
      'A one-letter word on the 1 × 1 board [["A"]] answers true only because the i == len(word) test runs before the bounds test: every neighbor of the lone cell is off the board.',
      'Repeated letters mean a cell is reachable by many paths but usable once per path, which is exactly what the sentinel enforces.',
    ],
    timeComplexity:
      'O(m · n · 3^L) — every cell launches a walk that branches three ways after its first step, for a word of length L',
    spaceComplexity: 'O(L) recursion; the board is scarred in place rather than copied',
  },
  {
    id: 'imp-45-word-search-ii',
    family: 'board-walk',
    title: 'Word Search II',
    invariant:
      'The position of the DFS is a pair — one board cell and one trie node — and that node always spells exactly what the scarred cells spell, so a step is legal only when the neighbor’s letter is a real child of the node in hand.',
    steps: [
      'Build one trie from every word, storing the whole word on the node where it ends.',
      'From each cell walk with the node in hand: step only into a neighbor whose letter is a child, scar the cell, recurse, then restore it.',
      'Whenever the node carries a word, collect it and clear it so it is never reported twice, and keep walking in case a longer word hangs below.',
    ],
    mnemonic: 'One trie for all the words; no child, no step.',
    pitfall:
      'Collecting node.word without clearing it — a word two different board paths can spell lands in the answer twice: on the oaan/etae/ihkr/iflv board "at" is reached from the a at (0, 1) and again from the a at (1, 2), so ["at"] comes back as ["at", "at"].',
    edgeCases: [
      'The oaan/etae/ihkr/iflv board answers ["oath","eat"]: pea dies at the root because no p sits on the board, and rain dies after r because no a touches it.',
      'One word can end inside another ("oat" inside "oath"), so the walk must continue after a word is collected.',
      'Pruning a trie node once it has no children and no word left stops a long dictionary from re-walking dead stems.',
      'Running plain Word Search once per word rescans the board once per word; the shared trie pays for every common prefix only once.',
    ],
    timeComplexity:
      'O(m · n · 3^L) for the longest word L, plus O(total characters in the dictionary) to build the trie',
    spaceComplexity: 'O(total characters in the dictionary) for the trie, O(L) recursion',
  },
] as const satisfies readonly SceneProblem[];

const BY_ID = new Map<string, SceneProblem>(
  BACKTRACK_SHAPE_SCENE_PROBLEMS.map((problem) => [problem.id, problem]),
);

export function requireBacktrackShapeProblem(id: string): SceneProblem {
  const problem = BY_ID.get(id);
  if (!problem) throw new Error(`Scene Book backtracking shape problem is missing: ${id}`);
  return problem;
}

import { requireBacktrackChooseProblem } from '../problems/sceneBacktrackChooseProblems';
import type { SceneMotifId } from '../sceneMotifs';
import { drawn, type SceneBookEntry } from '../sceneBookTypes';

/**
 * The choosing corridor. Every problem here is one recursion with one loop, and
 * the only thing that ever changes is the rule at the fork: a fixed row, a
 * forward-only turnstile, a swap that must be swapped back, a twin door that
 * stays shut, or two counters that make a validity check unnecessary. The
 * pictures are drawn so those five rules cannot be mistaken for each other.
 */

const N_QUEENS_MOTIFS = [
  'row-by-row',
  'crossed-sightlines',
  'choice-fork',
  'undo-step',
] as const satisfies readonly SceneMotifId[];

const SUBSETS_MOTIFS = [
  'choice-fork',
  'start-index',
  'partial-path',
  'record-every-node',
] as const satisfies readonly SceneMotifId[];

const COMBINATIONS_MOTIFS = [
  'start-index',
  'prune-gate',
  'record-at-leaf',
  'partial-path',
] as const satisfies readonly SceneMotifId[];

const PERMUTATIONS_MOTIFS = [
  'swap-in-place',
  'undo-step',
  'record-at-leaf',
  'used-flags',
] as const satisfies readonly SceneMotifId[];

const STRING_PERMUTATIONS_MOTIFS = [
  'swap-in-place',
  'partial-path',
  'record-at-leaf',
  'choice-fork',
] as const satisfies readonly SceneMotifId[];

const CARTESIAN_MOTIFS = [
  'choice-fork',
  'partial-path',
  'record-at-leaf',
  'seen-set',
] as const satisfies readonly SceneMotifId[];

const BINARY_STRINGS_MOTIFS = [
  'choice-fork',
  'record-at-leaf',
  'partial-path',
  'undo-step',
] as const satisfies readonly SceneMotifId[];

const SUBSET_STRINGS_MOTIFS = [
  'choice-fork',
  'record-at-leaf',
  'partial-path',
  'undo-step',
] as const satisfies readonly SceneMotifId[];

const COMBINATION_SUM_MOTIFS = [
  'sorted-rails',
  'duplicate-skip',
  'prune-gate',
  'start-index',
] as const satisfies readonly SceneMotifId[];

const PARENTHESES_MOTIFS = [
  'balance-counter',
  'prune-gate',
  'partial-path',
  'record-at-leaf',
] as const satisfies readonly SceneMotifId[];

/** Backtracking: ten forks, ten different rules about which door may be opened. */
export const BACKTRACK_CHOOSE_SCENE_ENTRIES = [
  {
    problem: requireBacktrackChooseProblem('n-queens'),
    eyebrow: 'One lamp per floor',
    method: 'Row-fixed search · check only the queens above',
    accent: 'amber',
    requiredMotifIds: N_QUEENS_MOTIFS,
    samples: [
      {
        id: 'nq-three-clear-lines',
        title: 'Three Clear Lines',
        trigger: 'Row is fixed · only the column is a choice',
        story:
          'Rows 0 and 1 already hold queens in columns 1 and 3, so row 2 tries column 0 first and checks that one square against exactly those two queens’ column, ↘ and ↗ lines, finds all three clear, and drops its lamp there.',
        art: drawn({
          archetype: 'grid',
          caption: 'one queen per floor',
          // The 4×4 board, row-major: 1 where a queen already stands.
          values: [0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0],
          labels: ['·', 'Q', '·', '·', '·', '·', '·', 'Q', '?', '·', '·', '·', '·', '·', '·', '·'],
          columns: 4,
          marks: [1, 7],
          // Sightlines: both placed queens are tested against the candidate square.
          secondaryMarks: [1, 7],
          focus: 8,
          band: { label: 'row 2, column 0: col, ↘ and ↗ all free' },
          note: 'r − c = 2, r + c = 2',
        }),
        motifIds: [...N_QUEENS_MOTIFS, 'prune-gate'],
      },
      {
        id: 'nq-one-number-per-row',
        title: 'One Number Per Row',
        trigger: 'Read the board as one column per row',
        story:
          'The finished board is read as four numbers, [1, 3, 0, 2], whose ↘ keys −1, −2, 2 and 1 are four distinct values and whose ↗ keys 1, 4, 2 and 5 are four more, which is the entire safety proof written on one line.',
        art: drawn({
          archetype: 'rail',
          caption: 'four rows, distinct columns',
          // The answer for n = 4: the column chosen on each row.
          values: [1, 3, 0, 2],
          labels: ['c1', 'c3', 'c0', 'c2'],
          marks: [0, 1, 2, 3],
          cursors: [
            { at: 0, label: 'row 0', tone: 'write', step: 0 },
            { at: 3, label: 'row 3', tone: 'write', step: 0 },
          ],
          band: { from: 0, to: 3, label: 'no repeat in c, in r − c, or in r + c' },
          note: 'n = 6: [1,3,5,0,2,4]',
        }),
        motifIds: [...N_QUEENS_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'nq-ghost-columns',
        title: 'Ghost Columns',
        trigger: 'Failed branch? Clear all three marks',
        story:
          'The column-0 branch dies four rows down without clearing its marks, so columns 0, 2 and 3 still read held while column 1 is refused by the ↘ line r − c = −1, a diagonal owned by a queen that stands nowhere, and the search declares n = 4 impossible.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'ghost marks, no queens',
          // Top lane: what the three mark sets should read once the subtree is undone.
          values: [0, 0, 0, 0],
          labels: ['c0', 'c1', 'c2', 'c3'],
          // Bottom lane: what the un-cleared code leaves — c1 is free, its ↘ line is not.
          secondary: [1, 1, 1, 1],
          secondaryLabels: ['col held', '↘ −1 held', 'col held', 'col held'],
          marks: [1],
          secondaryMarks: [1],
          cursors: [{ at: 1, label: 'row 0 wants c1', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 3 },
          note: 'answers "no solution"',
        }),
        motifIds: [...N_QUEENS_MOTIFS, 'board-scar'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('subsets'),
    eyebrow: 'Every landing is an answer',
    method: 'Start-index recursion · record before the loop',
    accent: 'ice',
    requiredMotifIds: SUBSETS_MOTIFS,
    samples: [
      {
        id: 'subsets-three-doors',
        title: 'Three Doors',
        trigger: 'Take nums[i] · hand the child i + 1',
        story:
          'At the root of [1, 2, 3] the corridor forks three ways on 1, 2 and 3, and taking 1 hands its child only the suffix [2, 3], so the branch that starts at 2 can never turn round and offer 1 again as {2, 1}.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'three doors at the root',
          // Path length at each node of the subsets tree for [1, 2, 3].
          values: [0, 1, 2, 3, 2, 1, 2, 1],
          labels: ['{}', '1', '12', '123', '13', '2', '23', '3'],
          // Parent of each node; the root is its own parent.
          secondary: [0, 0, 1, 2, 1, 0, 5, 0],
          marks: [1, 5, 7],
          focus: 1,
          band: { label: 'the child of 1 sees only [2, 3]' },
          note: 'start = i + 1',
        }),
        motifIds: [...SUBSETS_MOTIFS, 'undo-step'],
      },
      {
        id: 'subsets-eight-landings',
        title: 'Eight Landings',
        trigger: 'Every call records, not just the leaves',
        story:
          'The tree for [1, 2, 3] has eight nodes and only four leaves, and because every call files a copy of its path, the empty path at depth 0 and the inner node {1} at depth 1 are answers exactly as the leaf {1, 2, 3} is.',
        art: drawn({
          archetype: 'layers',
          caption: 'eight landings, eight answers',
          // One node per subset, laid out by path length.
          values: [0, 1, 1, 1, 2, 2, 2, 3],
          labels: ['{}', '1', '2', '3', '12', '13', '23', '123'],
          // How many nodes sit on each depth line.
          secondary: [1, 3, 3, 1],
          secondaryLabels: ['len 0', 'len 1', 'len 2', 'len 3'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          focus: 0,
          band: { label: 'every node is recorded: 8 = 2³' },
          note: '[1,2] answers 4',
        }),
        motifIds: [...SUBSETS_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'subsets-one-slice-eight-rows',
        title: 'One Path, Eight Rows',
        trigger: 'Append a copy of path, never path',
        story:
          'Filing the live path list into all eight output cubbies leaves every cubby pointing at the same list, so once the walk pops it back to empty the ledger shows eight {} where {1}, {1,2} and {1,2,3} belong.',
        art: drawn({
          archetype: 'cubbies',
          caption: 'eight views of one list',
          // Eight output rows in record order, all the same list object (Python/Java
          // path without a copy), which the last pop leaves empty.
          values: [0, 0, 0, 0, 0, 0, 0, 0],
          labels: ['{}', '{}', '{}', '{}', '{}', '{}', '{}', '{}'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          focus: 3,
          secondary: [0],
          secondaryLabels: ['path len at the end'],
          band: { label: 'one list filed eight times' },
          note: 'after the last pop',
        }),
        motifIds: [...SUBSETS_MOTIFS, 'undo-step'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-27-combinations'),
    eyebrow: 'The path only climbs',
    method: 'Ascending path · break on the length bound',
    accent: 'amber',
    requiredMotifIds: COMBINATIONS_MOTIFS,
    samples: [
      {
        id: 'comb-turnstile-turns-up',
        title: 'Turnstile Turns Up',
        trigger: 'Chose 2? The next level starts at 3',
        story:
          'With n = 4 and k = 2 the level that picks 2 hands the level below a start of 3, so only 3 and 4 remain reachable and the pair {2, 3} is built once as 2 then 3, never a second time as 3 then 2.',
        art: drawn({
          archetype: 'sweep',
          caption: 'the turnstile only turns up',
          // The numbers 1..4; the pass moves right and never returns.
          values: [1, 2, 3, 4],
          labels: ['1', '2', '3', '4'],
          marks: [1],
          cursors: [
            { at: 1, label: 'chose 2', tone: 'write' },
            { at: 2, label: 'start = 3', tone: 'read' },
          ],
          band: { from: 2, to: 3, label: 'all the next level may see' },
          note: 'no dedupe pass needed',
        }),
        motifIds: [...COMBINATIONS_MOTIFS, 'choice-fork'],
      },
      {
        id: 'comb-six-leaves',
        title: 'Six Leaves',
        trigger: 'len(path) == k? Record and return',
        story:
          'The tree for n = 4, k = 2 grows three root branches rather than four — starting at 4 leaves nothing above it — and its six depth-2 leaves 12, 13, 14, 23, 24 and 34 are the whole answer, while the three depth-1 landings record nothing.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'record only at depth k',
          // Path length at each node; the root branch on 4 is pruned away.
          values: [0, 1, 1, 1, 2, 2, 2, 2, 2, 2],
          labels: ['{}', '1', '2', '3', '12', '13', '14', '23', '24', '34'],
          secondary: [0, 0, 0, 0, 1, 1, 1, 2, 2, 3],
          marks: [4, 5, 6, 7, 8, 9],
          focus: 9,
          cursors: [{ at: 3, label: 'i ≤ 3 at the root', tone: 'pivot', step: 0 }],
          band: { label: 'six leaves = C(4, 2)' },
          note: 'n=5,k=3 gives 10',
        }),
        motifIds: [...COMBINATIONS_MOTIFS, 'choice-fork'],
      },
      {
        id: 'comb-sixteen-ordered-pairs',
        title: 'Sixteen Ordered Pairs',
        trigger: 'Loop from 1 again? Now [2,1] exists',
        story:
          'Looping from 1 to n on every level fills the whole 4 × 4 table, so the run reports 16 rows including [1, 1] and both [2, 3] and [3, 2], where only the six cells strictly above the diagonal are combinations.',
        art: drawn({
          archetype: 'grid',
          caption: 'sixteen ordered pairs',
          // Every ordered pair (i, j) with i, j in 1..4.
          values: [11, 12, 13, 14, 21, 22, 23, 24, 31, 32, 33, 34, 41, 42, 43, 44],
          labels: [
            '11',
            '12',
            '13',
            '14',
            '21',
            '22',
            '23',
            '24',
            '31',
            '32',
            '33',
            '34',
            '41',
            '42',
            '43',
            '44',
          ],
          columns: 4,
          marks: [1, 2, 3, 6, 7, 11],
          band: { label: 'only the six above the diagonal are combinations' },
          note: 'answers 16, not 6',
        }),
        motifIds: [...COMBINATIONS_MOTIFS, 'duplicate-skip'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-41-permutations'),
    eyebrow: 'The tail is the unused pool',
    method: 'Swap into slot d · swap back on the way out',
    accent: 'ice',
    requiredMotifIds: PERMUTATIONS_MOTIFS,
    samples: [
      {
        id: 'perm-trade-places',
        title: 'Trade Places',
        trigger: 'Swap i into slot d · recurse on d + 1',
        story:
          'At depth 0 of [1, 2, 3] the candidate 2 trades places with slot 0, so the array reads [2, 1, 3] and the child is handed [1, 3] as its remainder without any coat-check tags: the two cells past the slot are precisely the values not yet spent.',
        art: drawn({
          archetype: 'rail',
          caption: 'the tail is the unused pool',
          // [1, 2, 3] after swapping index 1 into slot 0.
          values: [2, 1, 3],
          labels: ['2', '1', '3'],
          marks: [0],
          cursors: [
            { at: 0, label: 'slot 0 = 2', tone: 'write', step: 0 },
            { at: 1, label: 'i = 1 got 1', tone: 'pivot', step: 0 },
          ],
          band: { from: 1, to: 2, label: 'nums[1:] is exactly the unused set' },
          note: 'no used[] array',
        }),
        motifIds: [...PERMUTATIONS_MOTIFS, 'choice-fork'],
      },
      {
        id: 'perm-six-leaves-swap-order',
        title: 'Six Leaves, Swap Order',
        trigger: 'Depth == n? Copy the row',
        story:
          'Three root branches fix 1, 2 and 3 in slot 0, and their six leaves come out as 123, 132, 213, 231, 321 and 312 — swap order, not sorted order, which is why 321 arrives before 312 and any sorted assertion fails.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'depth 0 fixes the first slot',
          // Path depth at each node of the swap tree for [1, 2, 3].
          values: [0, 1, 1, 1, 2, 2, 2, 2, 2, 2],
          labels: ['123', '1→', '2→', '3→', '123', '132', '213', '231', '321', '312'],
          secondary: [0, 0, 0, 0, 1, 1, 2, 2, 3, 3],
          marks: [4, 5, 6, 7, 8, 9],
          focus: 3,
          band: { label: 'six leaves in swap order' },
          note: '3! = 6 leaves',
        }),
        motifIds: [...PERMUTATIONS_MOTIFS, 'partial-path'],
      },
      {
        id: 'perm-drifted-tail',
        title: 'Drifted Tail',
        trigger: 'Swap back, or the tail is not yours',
        story:
          'Without the second swap the array has drifted to [3, 2, 1] by the time the root reaches i = 2, so that branch re-emits 123 and 132 and the six printed rows hold only four distinct orderings, with 213 and 231 never built at all.',
        art: drawn({
          archetype: 'twin-lanes',
          caption: 'the slice drifted',
          // Top lane: the array the root should be holding at branch i = 2.
          values: [1, 2, 3],
          labels: ['1', '2', '3'],
          // Bottom lane: what the missing swap-back actually leaves.
          secondary: [3, 2, 1],
          secondaryLabels: ['3', '2', '1'],
          marks: [2],
          secondaryMarks: [2],
          cursors: [{ at: 2, label: 'branch i = 2', tone: 'pivot', step: 0 }],
          band: { from: 0, to: 2 },
          note: '6 rows, 4 distinct',
        }),
        motifIds: [...PERMUTATIONS_MOTIFS, 'choice-fork'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-43-permutations'),
    eyebrow: 'Bytes churn, strings freeze',
    method: 'One []byte board · copy out at low == high',
    accent: 'amber',
    requiredMotifIds: STRING_PERMUTATIONS_MOTIFS,
    samples: [
      {
        id: 'sperm-shrinking-frame',
        title: 'Shrinking Frame',
        trigger: 'low..high is all that is still free',
        story:
          'On the byte slice for "abc" the frame low = 1 to high = 2 covers b and c while a is already committed to slot 0, so the level below trades only those two bytes and the frame closes one byte per level until low meets high.',
        art: drawn({
          archetype: 'window',
          caption: 'one byte less per level',
          // The three bytes of "abc"; byte 0 is committed to this subtree.
          values: [0, 1, 2],
          labels: ['a', 'b', 'c'],
          marks: [0],
          motion: 'inward',
          cursors: [
            { at: 1, label: 'low', tone: 'left' },
            { at: 2, label: 'high', tone: 'right' },
          ],
          band: { from: 1, to: 2, label: 'low = 1, high = 2' },
          note: 'a is fixed',
        }),
        motifIds: [...STRING_PERMUTATIONS_MOTIFS, 'undo-step'],
      },
      {
        id: 'sperm-frozen-at-the-leaf',
        title: 'Frozen At The Leaf',
        trigger: 'low == high? string(b) and return',
        story:
          'Three root branches fix a, b and c in byte 0 and the six leaves at low == high freeze into abc, acb, bac, bca, cba and cab, each a fresh string, because the slice itself goes back to "abc" the moment the walk unwinds.',
        art: drawn({
          archetype: 'layers',
          caption: 'six strings at low == high',
          // Depth of each node in the swap tree for "abc".
          values: [0, 1, 1, 1, 2, 2, 2, 2, 2, 2],
          labels: ['abc', 'a__', 'b__', 'c__', 'abc', 'acb', 'bac', 'bca', 'cba', 'cab'],
          secondary: [1, 3, 6],
          secondaryLabels: ['low = 0', 'low = 1', 'low = high'],
          marks: [4, 5, 6, 7, 8, 9],
          focus: 4,
          band: { label: 'the leaf copies the board into a new string' },
          note: '3! = 6 strings',
        }),
        motifIds: [...STRING_PERMUTATIONS_MOTIFS, 'undo-step'],
      },
      {
        id: 'sperm-c-never-starts',
        title: 'C Never Starts',
        trigger: 'high is the last index, so use i <= high',
        story:
          'Written as i < high the loop stops one short at every level, so c is never swapped into byte 0 and never into byte 1 either, and "abc" comes back as the two strings abc and bac where six belong.',
        art: drawn({
          archetype: 'tally',
          caption: 'c never reaches slot 0',
          // Rows produced per first letter once the last candidate is dropped.
          values: [1, 1, 0],
          labels: ['a first', 'b first', 'c first'],
          marks: [0, 1],
          band: { from: 0, to: 2 },
          note: 'should be 2, 2, 2',
        }),
        motifIds: [...STRING_PERMUTATIONS_MOTIFS, 'prune-gate'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-42-cartesian-product-of-multiple-arrays'),
    eyebrow: 'One level per list',
    method: 'Depth = list index · key set at the leaf',
    accent: 'ice',
    requiredMotifIds: CARTESIAN_MOTIFS,
    samples: [
      {
        id: 'cart-one-level-per-list',
        title: 'One Level Per List',
        trigger: 'Depth is the list index · always d + 1',
        story:
          'For [[1,2],[3,4],[5]] the corridor has exactly three landings, one per list, and standing on landing 1 the walk must take 3 or 4 and then step to landing 2 — it cannot linger and take both, because the recursion advances on d, not on the element.',
        art: drawn({
          archetype: 'chain',
          caption: 'one level per list',
          // Elements available at each level, then the recording step.
          values: [2, 2, 1, 0],
          labels: ['list 0', 'list 1', 'list 2', 'record'],
          marks: [0],
          focus: 1,
          cursors: [{ at: 1, label: 'take 3 or 4', tone: 'pivot', step: 0 }],
          band: { label: 'depth is the list index, always +1' },
          note: 'path length = d',
        }),
        motifIds: [...CARTESIAN_MOTIFS, 'undo-step'],
      },
      {
        id: 'cart-two-by-two-by-one',
        title: 'Two By Two By One',
        trigger: 'Count the product, not the sum',
        story:
          'The four tuples 135, 145, 235 and 245 fill a two-by-two table whose rows come from [1,2] and whose columns come from [3,4], and the third list contributes no cell at all because its single 5 ends every one of them.',
        art: drawn({
          archetype: 'loom',
          caption: 'two by two by one',
          // The four tuples of [[1,2],[3,4],[5]], read as digits.
          values: [135, 145, 235, 245],
          columns: 2,
          // Column headers come from list 1; only the first `columns` are drawn.
          labels: ['3', '4', '3', '4'],
          // Row headers come from list 0.
          secondaryLabels: ['1', '2'],
          marks: [0, 1, 2, 3],
          focus: 0,
          band: { label: 'list 2 holds only 5, so every cell ends in it' },
          note: '2 × 2 × 1 = 4 tuples',
        }),
        motifIds: [...CARTESIAN_MOTIFS, 'start-index'],
      },
      {
        id: 'cart-flattened-pool',
        title: 'Flattened Pool',
        trigger: 'Advancing i, not d? The lists are gone',
        story:
          'Pouring [[1,2],[3,4],[5]] into the single pool 1, 2, 3, 4, 5 and walking a start index emits [3, 4, 5], which takes two elements from list 1 and nothing from list 0, while all four legal tuples begin with a 1 or a 2.',
        art: drawn({
          archetype: 'rail',
          caption: 'flattened into one pool',
          // Every element of every list, poured into one candidate row.
          values: [1, 2, 3, 4, 5],
          labels: ['1', '2', '3', '4', '5'],
          marks: [2, 3, 4],
          cursors: [{ at: 2, label: 'start = 2', tone: 'left', step: 1 }],
          band: { from: 2, to: 4, label: '[3,4,5] takes two from one list' },
          note: 'list 0 never sampled',
        }),
        motifIds: [...CARTESIAN_MOTIFS, 'start-index'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-32-generate-binary-strings'),
    eyebrow: 'Nothing is ever rejected',
    method: 'Perfect binary tree · record at depth n',
    accent: 'amber',
    requiredMotifIds: BINARY_STRINGS_MOTIFS,
    samples: [
      {
        id: 'binstr-two-doors-no-gate',
        title: 'Two Doors, No Gate',
        trigger: 'Recurse on path + 0, then on path + 1',
        story:
          'For n = 2 every landing opens both doors with no condition attached, so the prefix 0 fans into 00 and 01 exactly as the prefix 1 fans into 10 and 11, and the tree is perfect rather than pruned.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two doors at every landing',
          // Prefix length at each node for n = 2.
          values: [0, 1, 1, 2, 2, 2, 2],
          labels: ['·', '0', '1', '00', '01', '10', '11'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          marks: [3, 4, 5, 6],
          focus: 1,
          band: { label: 'no gate: both children are always legal' },
          note: '4 leaves for n = 2',
        }),
        motifIds: [...BINARY_STRINGS_MOTIFS, 'prune-gate'],
      },
      {
        id: 'binstr-leaves-in-counting-order',
        title: 'Leaves In Counting Order',
        trigger: 'Length n? Record the path',
        story:
          'For n = 3 the eight leaves read 000, 001, 010, 011, 100, 101, 110 and 111 in that order, which is counting order only because 0 is written before 1 at every level; swapping those two lines reverses the whole rail.',
        art: drawn({
          archetype: 'rail',
          caption: 'the leaves are the whole answer',
          // The eight length-3 strings, in the order the walk emits them.
          values: [0, 1, 2, 3, 4, 5, 6, 7],
          labels: ['000', '001', '010', '011', '100', '101', '110', '111'],
          marks: [0, 1, 2, 3, 4, 5, 6, 7],
          band: { from: 0, to: 7, label: '2³ leaves, none filtered' },
          note: 'n = 3 answers 8',
        }),
        motifIds: [...BINARY_STRINGS_MOTIFS, 'record-every-node'],
      },
      {
        id: 'binstr-fifteen-rows',
        title: 'Fifteen Rows',
        trigger: 'A prefix is a landing, not an answer',
        story:
          'Recording at every call the way subsets does turns the seven landings "", 0, 1, 00, 01, 10 and 11 into answers too, so n = 3 comes back with 15 rows and a caller expecting length-3 strings gets "01" among them.',
        art: drawn({
          archetype: 'layers',
          caption: 'seven landings are not answers',
          // Every node of the perfect tree for n = 3, laid out by depth.
          values: [0, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3],
          labels: [
            '·',
            '0',
            '1',
            '00',
            '01',
            '10',
            '11',
            '000',
            '001',
            '010',
            '011',
            '100',
            '101',
            '110',
            '111',
          ],
          secondary: [1, 2, 4, 8],
          secondaryLabels: ['d=0', 'd=1', 'd=2', 'd=3'],
          marks: [7, 8, 9, 10, 11, 12, 13, 14],
          focus: 4,
          band: { label: 'recording every landing returns 15, not 8' },
          note: '15 = 2⁴ − 1',
        }),
        motifIds: [...BINARY_STRINGS_MOTIFS, 'record-every-node'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-28-combination-of-subset-strings'),
    eyebrow: 'The door never closes',
    method: 'Full charset per level · record at depth k',
    accent: 'ice',
    requiredMotifIds: SUBSET_STRINGS_MOTIFS,
    samples: [
      {
        id: 'kstr-alphabet-repeats',
        title: 'Alphabet Repeats',
        trigger: 'No start index · loop the charset again',
        story:
          'With charset "ab" and k = 2 the landing a offers a and b again, so aa is as legal as ab and the corridor spells all four words, ba among them — the one a leaked start index would refuse once b has been picked.',
        art: drawn({
          archetype: 'trie',
          caption: 'the alphabet repeats',
          // Depth of each node in the corridor for "ab", k = 2.
          values: [0, 1, 1, 2, 2, 2, 2],
          labels: ['', 'a', 'b', 'a', 'b', 'a', 'b'],
          secondary: [0, 0, 0, 1, 1, 2, 2],
          secondaryLabels: ['', 'a', 'b', 'aa', 'ab', 'ba', 'bb'],
          marks: [3, 4, 5, 6],
          focus: 5,
          band: { label: 'both letters again on every landing' },
          note: 's^k = 4',
        }),
        motifIds: [...SUBSET_STRINGS_MOTIFS, 'start-index'],
      },
      {
        id: 'kstr-nine-words',
        title: 'Nine Words',
        trigger: 'Order matters · ab and ba both count',
        story:
          'For charset "abc" and k = 2 the answer fills a full three-by-three block, first letter down the side and second letter across, so ba sits across the diagonal from ab as its own word and the count is 9 rather than 6.',
        art: drawn({
          archetype: 'grid',
          caption: 'nine words, order matters',
          // Every length-2 word over {a, b, c}, row-major by first letter.
          values: [11, 12, 13, 21, 22, 23, 31, 32, 33],
          labels: ['aa', 'ab', 'ac', 'ba', 'bb', 'bc', 'ca', 'cb', 'cc'],
          columns: 3,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 8],
          band: { label: 'first letter down the side, second across' },
          note: '"ab", k=2 gives 4',
        }),
        motifIds: [...SUBSET_STRINGS_MOTIFS, 'record-every-node'],
      },
      {
        id: 'kstr-diagonal-locks-three',
        title: 'Diagonal Locks Three',
        trigger: 'dfs(i, …)? The lower triangle sinks',
        story:
          'Passing i instead of 0 down to the next level keeps every word non-decreasing, so ba, ca and cb sink out of the block and "abc" with k = 2 answers the 6 words aa, ab, ac, bb, bc and cc.',
        art: drawn({
          archetype: 'islands',
          caption: 'the diagonal locks three doors',
          // 1 where the leaked start index still lets the word be built.
          values: [1, 1, 1, 0, 1, 1, 0, 0, 1],
          labels: ['aa', 'ab', 'ac', 'ba', 'bb', 'bc', 'ca', 'cb', 'cc'],
          columns: 3,
          marks: [0, 1, 2, 4, 5, 8],
          band: { label: 'ba, ca and cb are never built' },
          note: 'answers 6, not 9',
        }),
        motifIds: [...SUBSET_STRINGS_MOTIFS, 'start-index'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-29-combination-sum-ii'),
    eyebrow: 'Sorted once, then trusted',
    method: 'Twin skip at the level · break on overshoot',
    accent: 'amber',
    requiredMotifIds: COMBINATION_SUM_MOTIFS,
    samples: [
      {
        id: 'csum2-twin-door-one-opened',
        title: 'Twin Door, One Opened',
        trigger: 'a[i] == a[i-1] and i > start? Skip it',
        story:
          'Sorted, [10,1,2,7,6,1,5] becomes 1, 1, 2, 5, 6, 7, 10, and at the root the second 1 opens a door identical to the first, so it is skipped, while 10 overshoots the remaining 8 and closes every door behind it at once.',
        art: drawn({
          archetype: 'rail',
          caption: 'skip the twin, break on overshoot',
          // The candidates after the sort that makes both rules legal.
          values: [1, 1, 2, 5, 6, 7, 10],
          labels: ['1', '1', '2', '5', '6', '7', '10'],
          marks: [0],
          hollowMarks: [1],
          cursors: [
            { at: 1, label: 'twin: skip', tone: 'pivot', step: 0 },
            { at: 6, label: '10 > 8: break', tone: 'right', step: 0 },
          ],
          band: { from: 0, to: 6, label: 'sorted once, then never re-sorted' },
          note: 'target 8',
        }),
        motifIds: [...COMBINATION_SUM_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'csum2-four-rows-of-eight',
        title: 'Four Rows Of Eight',
        trigger: 'Remainder hits 0? Record and return',
        story:
          'The four surviving paths read 1 + 1 + 6, 1 + 2 + 5, 1 + 7 and 2 + 6, each summing to 8 with no index spent twice, and each was recorded the instant its remainder reached zero rather than after a length test.',
        art: drawn({
          archetype: 'grid',
          caption: 'the four combinations',
          // Four rows of up to three candidates; · pads the short rows.
          values: [1, 1, 6, 1, 2, 5, 1, 7, 0, 2, 6, 0],
          labels: ['1', '1', '6', '1', '2', '5', '1', '7', '·', '2', '6', '·'],
          columns: 3,
          marks: [0, 1, 2, 3, 4, 5, 6, 7, 9, 10],
          band: { label: 'four rows, every one summing to 8' },
          note: '[2,5,2,1,2],t=5 gives 2',
        }),
        motifIds: [...COMBINATION_SUM_MOTIFS, 'record-at-leaf'],
      },
      {
        id: 'csum2-guard-that-saves-the-twin',
        title: 'The Guard That Saves',
        trigger: 'Twin skip only when i > start',
        story:
          'Dropping the i > start guard makes the twin rule fire inside the branch that already took the first 1, so the second 1 is refused at depth 1, the path 1 + 1 + 6 is never built, and target 8 answers three combinations.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'one twin closed, one twin open',
          // Root branches over the sorted candidates, plus the 1 + 1 + 6 path.
          values: [0, 1, 1, 1, 1, 1, 1, 2, 3],
          labels: ['8', '1', '1', '2', '5', '6', '7', '1', '6'],
          secondary: [0, 0, 0, 0, 0, 0, 0, 1, 7],
          marks: [1, 7, 8],
          focus: 7,
          cursors: [
            { at: 2, label: 'skipped at the level', tone: 'pivot', step: 0 },
            { at: 7, label: 'must stay open', tone: 'write', step: 0 },
          ],
          band: { label: 'i > start is what keeps this second 1 alive' },
          note: 'answers 3, not 4',
        }),
        motifIds: [...COMBINATION_SUM_MOTIFS, 'partial-path'],
      },
    ],
  },
  {
    problem: requireBacktrackChooseProblem('imp-34-generate-parentheses'),
    eyebrow: 'The counters are the check',
    method: 'open < n and close < open · no filter',
    accent: 'ice',
    requiredMotifIds: PARENTHESES_MOTIFS,
    samples: [
      {
        id: 'gparen-two-gates-no-filter',
        title: 'Two Gates, No Filter',
        trigger: 'open < n opens ( · close < open opens )',
        story:
          'For n = 2 the root has one child only, because close < open is false when both counters read 0, and from there the prefixes ( and (( and () each grow under the same two tests until (()) and ()() stand at depth 4.',
        art: drawn({
          archetype: 'binary-tree',
          caption: 'two gates, no filter',
          // Prefix length at each node of the n = 2 tree.
          values: [0, 1, 2, 2, 3, 4, 3, 4],
          labels: ['·', '(', '((', '()', '(()', '(())', '()(', '()()'],
          secondary: [0, 0, 1, 1, 2, 4, 3, 6],
          marks: [5, 7],
          focus: 3,
          cursors: [{ at: 1, label: 'only ( is legal', tone: 'pivot', step: 0 }],
          band: { label: 'no branch is ever thrown away' },
          note: 'n = 2 answers 2',
        }),
        motifIds: [...PARENTHESES_MOTIFS, 'choice-fork'],
      },
      {
        id: 'gparen-five-leaves-depth-six',
        title: 'Five Leaves, Depth Six',
        trigger: 'Length 2n? Record the path',
        story:
          'For n = 3 the five strings ((())), (()()), (())(), ()(()) and ()()() all sit at depth 6, so the walk never backs out of a dead end and every leaf it reaches is an answer it keeps.',
        art: drawn({
          archetype: 'rail',
          caption: 'five leaves, nothing discarded',
          // The five balanced strings for n = 3, in emitted order.
          values: [0, 1, 2, 3, 4],
          labels: ['((()))', '(()())', '(())()', '()(())', '()()()'],
          marks: [0, 1, 2, 3, 4],
          band: { from: 0, to: 4, label: 'C₃ = 5, every leaf at depth 6' },
          note: 'n = 10 gives 16796',
        }),
        motifIds: [...PARENTHESES_MOTIFS, 'record-every-node'],
      },
      {
        id: 'gparen-pan-tips-wrong-way',
        title: 'Pan Tips Wrong Way',
        trigger: 'close < n is the wrong gate',
        story:
          'Guarding the close with close < n lets a second ) drop after a single (, so the pan carries close 2 against open 1, the prefix ()) is unrepairable, and n = 3 hands back all 20 arrangements of three ( and three ) instead of 5.',
        art: drawn({
          archetype: 'scale',
          caption: 'the pan tips the wrong way',
          // Left pan: openers written. Right pan: closers the bad gate allowed.
          values: [1, 2],
          labels: ['open 1', 'close 2'],
          band: { label: 'close < n let the second ) through' },
          note: '20 rows, 5 valid',
        }),
        motifIds: [...PARENTHESES_MOTIFS, 'undo-step'],
      },
    ],
  },
] as const satisfies readonly SceneBookEntry[];
